import { NextResponse } from 'next/server';
import { authFrom } from '@/lib/supabase';
import { gemini } from '@/lib/gemini';
import { splitSections } from '@/lib/sections';

export const runtime = 'nodejs';
export const maxDuration = 120;

const PROMPT = `Tu es un professeur. Le cours est découpé en parties numérotées. Pour CHAQUE partie, écris exactement 2 questions de compréhension, dans la langue du cours : une question à choix multiple (type "mcq", 4 options, "answer" = texte exact d’une option), puis une question ouverte courte (type "open", "answer" = réponse modèle en 1 ou 2 phrases). Chaque question a une "explanation" d’une phrase. Réponds UNIQUEMENT par un JSON : {"sections":[{"checks":[{"type":"mcq","q":"","options":["","","",""],"answer":"","explanation":""},{"type":"open","q":"","answer":"","explanation":""}]}]} avec exactement autant d’entrées que de parties, dans le même ordre.`;

const clean = v => String(v ?? '').trim().slice(0, 600);
function normalize(list) {
  return (Array.isArray(list) ? list : []).slice(0, 3).map(c => {
    const options = Array.isArray(c?.options) ? c.options.map(clean).filter(Boolean).slice(0, 6) : [];
    const answer = clean(c?.answer);
    const mcq = c?.type === 'mcq' && options.length >= 2 && options.includes(answer);
    return { type: mcq ? 'mcq' : 'open', q: clean(c?.q), ...(mcq ? { options } : {}), answer, explanation: clean(c?.explanation) };
  }).filter(c => c.q && c.answer);
}

// Génère (une seule fois) les mini-questionnaires de chaque partie du cours expliqué, puis les enregistre dans le cours.
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const { sb, user } = await authFrom(request);
    if (!user) return NextResponse.json({ error: 'Session invalide.' }, { status: 401 });
    const { data: course } = await sb.from('courses').select('content').eq('id', id).eq('user_id', user.id).maybeSingle();
    if (!course) return NextResponse.json({ error: 'Cours introuvable.' }, { status: 404 });
    const content = course.content || {};
    const sections = splitSections(content.summary || '');
    if (!sections.length) return NextResponse.json({ section_checks: [] });
    if (Array.isArray(content.section_checks) && content.section_checks.length === sections.length) {
      return NextResponse.json({ section_checks: content.section_checks });
    }
    const text = sections.map((s, i) => `### PARTIE ${i + 1} : ${s.title}\n${s.body}`).join('\n\n').slice(0, 80000);
    const out = await gemini([{ text }], PROMPT, 20000, { timeoutMs: 110000, attemptMs: 60000 });
    const checks = sections.map((_, i) => normalize(out?.sections?.[i]?.checks));
    const { error } = await sb.from('courses').update({ content: { ...content, section_checks: checks } }).eq('id', id).eq('user_id', user.id);
    if (error) throw error;
    return NextResponse.json({ section_checks: checks });
  } catch (error) {
    console.error('[checks]', error);
    return NextResponse.json({ error: error.message || 'Impossible de générer les mini-questionnaires.' }, { status: 500 });
  }
}
