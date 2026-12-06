'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { useAccess } from '@/lib/useAccess';
import { useDesktop } from '@/lib/useDesktop';
import { allows, LOCKED } from '@/lib/plans';
import CourseOutline from '@/components/CourseOutline';
import LessonSummary from '@/components/LessonSummary';
import Flashcards from '@/components/Flashcards';
import Practice from '@/components/Practice';
import PageHeader from '@/components/PageHeader';
import Locked from '@/components/Locked';

const TABS = ['Résumé', 'Questions-réponses', 'Flashcards', 'Quiz', 'Test'];

export default function CoursePage() {
  const { id } = useParams();
  const session = useSession();
  const access = useAccess();
  const desktop = useDesktop();
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('Résumé');
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (TABS.includes(wanted)) setTab(wanted);
  }, []);

  useEffect(() => {
    if (session === undefined) return undefined;
    if (!session) { setLoading(false); setError('Connectez-vous pour consulter ce cours.'); return undefined; }
    let active = true;
    const cacheKey = `revisia:course:${session.user.id}:${id}`;
    try { const cached = localStorage.getItem(cacheKey); if (cached) setCourse(JSON.parse(cached)); } catch { localStorage.removeItem(cacheKey); }

    getSupabase().from('courses').select('*').eq('id', id).single()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError(navigator.onLine ? 'Cours introuvable ou accès non autorisé.' : 'Ce cours n’est pas disponible hors connexion.');
        else if (data) {
          setCourse(data); setError('');
          localStorage.setItem(cacheKey, JSON.stringify(data));
          localStorage.setItem(`revisia:last:${session.user.id}`, JSON.stringify({ id: data.id, title: data.title }));
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, session]);

  async function exportCourse() {
    setMessage('');
    const response = await fetch(`/api/courses/${id}/export`, { headers: { authorization: `Bearer ${session.access_token}` } });
    if (!response.ok) { const payload = await response.json().catch(() => ({})); setMessage(payload.error || 'Export impossible.'); return; }
    const url = URL.createObjectURL(await response.blob());
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `revisia-cours-${id}.json`; anchor.click();
    URL.revokeObjectURL(url);
  }

  if (loading && !course) return <div className="loading">Chargement du cours…</div>;
  if (!course) return <main className="shell"><div className="notice">{error || 'Cours indisponible.'}</div><Link href="/" className="btn secondary">Retour à l’accueil</Link></main>;

  const content = course.content || {};
  const canExport = allows(access, 'export');
  const practiceAllowed = allows(access, tab === 'Test' ? 'test' : 'quiz');
  const actions = access.ready && (canExport
    ? <button className="btn secondary small" onClick={exportCourse}>Exporter</button>
    : <Link href="/pricing" className="btn small">Passer à Premium</Link>);

  return (
    <main className={`shell${desktop ? ' with-outline' : ''}`}>
      {desktop && <CourseOutline courseId={id} title={course.title} summary={content.summary} tabs={TABS} tab={tab} onTab={setTab} />}
      <PageHeader title={course.title} subtitle="Résumé, questions et révision de ce cours." actions={actions} />
      {message && <p className="notice" role="status">{message}</p>}
      {!desktop && (
        <nav className="tabs" aria-label="Contenus du cours">
          {TABS.map(item => <button key={item} className={`tab${tab === item ? ' active' : ''}`} onClick={() => setTab(item)}>{item}</button>)}
        </nav>
      )}

      {tab === 'Résumé' && <LessonSummary courseId={id} content={content} token={session?.access_token} />}
      {tab === 'Questions-réponses' && (
        Array.isArray(content.qa) && content.qa.length
          ? content.qa.map((item, index) => <details key={index} className="surface qa-item"><summary>{item.q}</summary><p>{item.a}</p></details>)
          : <div className="surface empty">Aucune question-réponse pour ce cours.</div>
      )}
      {tab === 'Flashcards' && <Flashcards cards={content.flashcards || []} />}
      {(tab === 'Quiz' || tab === 'Test') && (
        practiceAllowed
          ? <Practice key={`${tab}-${attempt}`} course={course} mode={tab === 'Quiz' ? 'quiz' : 'test'} token={session?.access_token} onRestart={() => setAttempt(v => v + 1)} />
          : access.ready && <Locked message={LOCKED[tab === 'Test' ? 'test' : 'quiz']} />
      )}
    </main>
  );
}
