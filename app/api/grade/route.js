import { NextResponse } from 'next/server';
import { authFrom } from '@/lib/supabase';
import { gemini } from '@/lib/gemini';
import { allows, loadAccess, LOCKED } from '@/lib/plans';

const SYSTEM_PROMPT = `Tu évalues une réponse d'étudiant par rapport à une réponse de référence. Réponds uniquement avec un JSON valide : {"score":0,"feedback":"Explication concise dans la langue de la question"}. Le score doit être 0, 0.5 ou 1. Sois souple sur la formulation, mais exigeant sur l'exactitude du fond.`;

export async function POST(request) {
  try {
    const { sb, user } = await authFrom(request);
    if (!user) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 });
    if (!allows(await loadAccess(sb, user.id), 'quiz')) return NextResponse.json({ error: LOCKED.quiz }, { status: 402 });

    const body = await request.json();
    const question = String(body.question || '').slice(0, 3000);
    const reference = String(body.reference || '').slice(0, 3000);
    const answer = String(body.answer || '').slice(0, 3000);
    if (!question || !reference) return NextResponse.json({ error: 'Question et réponse de référence obligatoires.' }, { status: 400 });

    const result = await gemini([{ text: JSON.stringify({ question, reference, answer }) }], SYSTEM_PROMPT, 500);
    const score = [0, 0.5, 1].includes(Number(result.score)) ? Number(result.score) : 0;
    return NextResponse.json({ score, feedback: String(result.feedback || 'Réponse évaluée.') });
  } catch (error) {
    console.error('[grade]', error);
    return NextResponse.json({ error: error.message || 'Correction indisponible.' }, { status: 500 });
  }
}
