import { NextResponse } from 'next/server';
import { authFrom } from '@/lib/supabase';
import { allows, loadAccess, LOCKED } from '@/lib/plans';

export async function GET(request, { params }) {
  const { sb, user } = await authFrom(request);
  if (!user) return NextResponse.json({ error: 'Session invalide.' }, { status: 401 });
  if (!allows(await loadAccess(sb, user.id), 'export')) return NextResponse.json({ error: LOCKED.export }, { status: 402 });
  const { id } = await params;
  const { data: course, error } = await sb.from('courses').select('id,title,content,created_at').eq('id', id).eq('user_id', user.id).single();
  if (error || !course) return NextResponse.json({ error: 'Cours introuvable.' }, { status: 404 });
  return new Response(JSON.stringify(course, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="revisia-cours-${id}.json"` } });
}
