import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { authFrom } from '@/lib/supabase';
import { gemini, geminiUploadFile } from '@/lib/gemini';
import { activePlan as resolvePlan, FREE_IMPORTS_PER_MONTH } from '@/lib/access';

export const runtime = 'nodejs';
export const maxDuration = 300;

const COURSE_PROMPT = `Tu es un professeur qui explique un cours en entier à un étudiant. Tu reçois un support de cours et tu réponds avec un JSON valide, sans Markdown autour :
{"title": "Titre court du cours", "summary": "Le cours expliqué en entier, au format Markdown"}

Le champ "summary" n'est PAS un résumé : c'est une explication complète du document. Règles :
- Ne simplifie pas et ne raccourcis pas : traite TOUS les contenus du document, dans l'ordre, sans en sauter aucun (chapitres, parties, définitions, théorèmes, formules, lois, dates, noms, exemples, schémas, tableaux, exercices résolus). Si le document en contient, reprends chaque chiffre, formule et terme technique exactement.
- Découpe en parties avec des titres Markdown (## Titre de la partie), qui suivent le plan du document. Une partie par grande notion ou section.
- Dans chaque partie, explique : ce que dit le document, le sens de chaque notion (définition claire, mots techniques expliqués), le raisonnement ou la démonstration étape par étape, le pourquoi, puis un exemple ou un cas d'application tiré du document (ou, s'il n'y en a pas, un exemple court clairement signalé « Exemple ajouté pour comprendre »).
- Utilise des listes (- ) pour les énumérations et **gras** pour les termes clés. Écris les formules en texte lisible.
- Garde le niveau de détail du document : un passage détaillé reste détaillé. Mieux vaut trop expliquer que trop peu.
- N'invente aucun fait absent du document. Si une partie est illisible ou incomplète, signale-le explicitement dans la partie concernée.
- Rédige dans la langue dominante du cours.`;

const EXERCISES_PROMPT = `Tu es un assistant pédagogique rigoureux. Analyse uniquement le contenu du cours transmis et réponds avec un JSON valide, sans Markdown autour.
Structure obligatoire :
{
 "qa": [{"q":"Question","a":"Réponse"}],
 "flashcards": [{"front":"Recto","back":"Verso"}],
 "questions": [{"type":"mcq|tf|short","q":"Question","options":["option 1","option 2","option 3","option 4"],"answer":"Réponse exacte","explanation":"Explication pédagogique"}]
}
Produis 10 à 15 questions-réponses, 10 à 20 flashcards et 15 à 25 questions variées (QCM, vrai/faux, réponse courte). Les questions doivent couvrir l'ensemble du cours, pas seulement le début. Les QCM ont exactement quatre options. Pour vrai/faux, la réponse est exactement "Vrai" ou "Faux". N'invente pas de faits absents du document. Rédige dans la langue dominante du cours.`;

function xmlText(xml) {
  return xml
    .replace(/<a:br\s*\/>/g, '\n')
    .replace(/<\/a:p>/g, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n');
}

async function extractPptx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  names.sort((a, b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
  if (!names.length) throw new Error('Aucune diapositive lisible trouvée dans ce PowerPoint.');
  const parts = await Promise.all(names.map(async (name, index) => {
    const xml = await zip.file(name).async('string');
    return `Diapositive ${index + 1}\n${xmlText(xml)}`;
  }));
  return parts.join('\n\n');
}

export async function POST(request) {
  try {
    const { sb, user } = await authFrom(request);
    if (!user) return NextResponse.json({ error: 'Votre session a expiré. Reconnectez-vous.' }, { status: 401 });

    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Aucun fichier reçu.' }, { status: 400 });
    }

    const maxBytes = (Number(process.env.MAX_UPLOAD_MB) || 45) * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
      return NextResponse.json({ error: `Le fichier doit peser entre 1 octet et ${Math.round(maxBytes / 1024 / 1024)} Mo.` }, { status: 413 });
    }

    // Cache d'import : même fichier déjà analysé = même cours, sans quota ni appel IA.
    const buffer = Buffer.from(await file.arrayBuffer());
    const sourceHash = createHash('sha256').update(buffer).digest('hex');
    const { data: existing } = await sb.from('courses').select('id').eq('source_hash', sourceHash).limit(1).maybeSingle();
    if (existing) return NextResponse.json({ id: existing.id, cached: true }, { status: 200 });
    const since = new Date();
    since.setDate(1);
    since.setHours(0, 0, 0, 0);
    const { count, error: countError } = await sb.from('courses')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', since.toISOString());
    if (countError) throw countError;
    const { data: profile } = await sb.from('profiles').select('plan,subscription_status,subscription_ends_at').eq('id', user.id).maybeSingle();
    const activePlan = resolvePlan(profile);
    const freeLimit = FREE_IMPORTS_PER_MONTH;
    const monthlyLimit = activePlan === 'premium' || activePlan === 'school' ? Number.MAX_SAFE_INTEGER : freeLimit;
    if ((count || 0) >= monthlyLimit) {
      return NextResponse.json({ error: activePlan === 'free'
        ? `Votre quota Gratuit de ${freeLimit} imports par mois est atteint. Passez à Premium ou achetez des fonctionnalités à l’unité.`
        : `Votre quota mensuel de ${monthlyLimit} imports est atteint.` }, { status: 402 });
    }

    const filename = String(file.name || 'document').toLowerCase();
    const mime = String(file.type || '');
    let content;

    if (filename.endsWith('.pdf') && mime === 'application/pdf') {
      // Au-delà de ~15 Mo, l'API Files évite d'envoyer un énorme corps base64 dans la requête.
      content = buffer.length > 15 * 1024 * 1024
        ? [await geminiUploadFile(buffer, 'application/pdf', file.name)]
        : [{ inline_data: { mime_type: 'application/pdf', data: buffer.toString('base64') } }];
    } else if (filename.endsWith('.docx')) {
      const result = await mammoth.extractRawText({ buffer });
      if (!result.value.trim()) throw new Error('Aucun texte exploitable dans ce document Word.');
      content = [{ text: result.value.slice(0, 180000) }];
    } else if (filename.endsWith('.pptx')) {
      const text = await extractPptx(buffer);
      if (!text.trim()) throw new Error('Aucun texte exploitable dans ce PowerPoint.');
      content = [{ text: text.slice(0, 180000) }];
    } else if (['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mime)) {
      content = [{ inline_data: { mime_type: mime, data: buffer.toString('base64') } }];
    } else {
      return NextResponse.json({ error: 'Format non pris en charge. Formats acceptés : PDF, DOCX, PPTX, JPG, PNG, GIF et WEBP.' }, { status: 415 });
    }

    // Deux appels en parallèle : le cours expliqué en entier (long) et les outils de révision.
    const courseParts = [...content, { text: 'Explique ce support de cours en entier, partie par partie, sans rien omettre.' }];
    const exerciseParts = [...content, { text: 'Génère les questions-réponses, flashcards et questions de ce support de cours.' }];
    const [course, exercises] = await Promise.all([
      gemini(courseParts, COURSE_PROMPT, 60000, { timeoutMs: 280000, attemptMs: 120000 }),
      gemini(exerciseParts, EXERCISES_PROMPT, 12000, { timeoutMs: 280000, attemptMs: 90000 })
    ]);
    const generated = { ...exercises, title: course.title, summary: String(course.summary || ''), summary_mode: 'detailed' };
    if (!generated.summary.trim() || !Array.isArray(generated.questions) || !generated.questions.length) {
      throw new Error('Le contenu généré est incomplet. Réessayez avec un document plus lisible.');
    }

    const safeTitle = String(generated.title || file.name).slice(0, 180);
    const { data, error } = await sb.from('courses')
      .insert({ user_id: user.id, title: safeTitle, content: generated, source_hash: sourceHash })
      .select('id')
      .single();
    if (error) throw error;

    return NextResponse.json({ id: data.id }, { status: 201 });
  } catch (error) {
    console.error('[generate]', error);
    return NextResponse.json({ error: error.message || 'Une erreur est survenue pendant l’analyse.' }, { status: 500 });
  }
}
