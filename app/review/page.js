'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { useAccess } from '@/lib/useAccess';
import { allows } from '@/lib/plans';
import { nextReview } from '@/lib/sm2';
import Icon from '@/components/Icon';
import PageHeader from '@/components/PageHeader';

const GOAL = 15;
const RATINGS = [['À revoir', 1, 'again'], ['Difficile', 3, 'hard'], ['Bien', 4, 'good'], ['Facile', 5, 'easy']];
const dayKey = d => new Date(d).toLocaleDateString('fr-CA'); // AAAA-MM-JJ, heure locale

function streakOf(days) {
  let n = 0;
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}

// Réviser : cartes à revoir, quiz et tests, progression. C’est l’unique endroit où la progression est affichée.
export default function ReviewPage() {
  const session = useSession();
  const access = useAccess();
  const uid = session?.user?.id;
  const [data, setData] = useState(null);
  const [queue, setQueue] = useState([]);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const sb = getSupabase();
    const since = new Date(Date.now() - 90 * 864e5).toISOString();
    const [c, r, a, l] = await Promise.all([
      sb.from('courses').select('id,title,content').order('created_at', { ascending: false }),
      sb.from('card_reviews').select('*'),
      sb.from('attempts').select('course_id,score,total,created_at').order('created_at', { ascending: false }).limit(300),
      sb.from('review_log').select('reviewed_at').gte('reviewed_at', since)
    ]);
    if (r.error || l.error) {
      setError('Exécutez d’abord supabase/v2.1.sql dans Supabase (SQL Editor).');
      setData({ courses: [], attempts: [], streak: 0, today: 0, activeToday: false, dueCount: 0, freshCount: 0 });
      return;
    }
    const reviews = new Map((r.data || []).map(x => [`${x.course_id}:${x.card_index}`, x]));
    const now = Date.now(), due = [], fresh = [];
    for (const course of c.data || []) {
      (course.content?.flashcards || []).forEach((card, index) => {
        const state = reviews.get(`${course.id}:${index}`);
        const item = { course_id: course.id, title: course.title, index, card, state };
        if (!state) fresh.push(item); else if (new Date(state.due).getTime() <= now) due.push(item);
      });
    }
    due.sort((x, y) => new Date(x.state.due) - new Date(y.state.due));
    setQueue([...due.slice(0, 40), ...fresh.slice(0, 10)]);
    const logs = (l.data || []).map(x => x.reviewed_at);
    const days = new Set([...logs, ...(a.data || []).map(x => x.created_at)].map(dayKey));
    const today = dayKey(new Date());
    setData({ courses: c.data || [], attempts: a.data || [], streak: streakOf(days), activeToday: days.has(today), today: logs.filter(x => dayKey(x) === today).length, dueCount: due.length, freshCount: fresh.length });
  }, []);

  useEffect(() => { if (uid) load(); }, [uid, load]);

  const rows = useMemo(() => {
    if (!data) return [];
    const by = {};
    for (const x of data.attempts) if (x.total) (by[x.course_id] ||= []).push(Math.round((x.score / x.total) * 100));
    return data.courses.map(c => {
      const scores = by[c.id] || [];
      return { id: c.id, title: c.title, n: scores.length, last: scores[0], avg: scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : 0 };
    });
  }, [data]);

  async function rate(quality) {
    const item = queue[0];
    const upd = nextReview(item.state, quality);
    setFlipped(false);
    setDone(n => n + 1);
    navigator.vibrate?.(10);
    setQueue(list => (quality < 3 ? [...list.slice(1), { ...item, state: { ...(item.state || {}), ...upd } }] : list.slice(1)));
    const sb = getSupabase();
    const [a, b] = await Promise.all([
      sb.from('card_reviews').upsert({ user_id: uid, course_id: item.course_id, card_index: item.index, ease: upd.ease, interval_days: upd.interval_days, repetitions: upd.repetitions, due: upd.due, last_reviewed: new Date().toISOString() }, { onConflict: 'user_id,course_id,card_index' }),
      sb.from('review_log').insert({ user_id: uid, course_id: item.course_id, card_index: item.index, rating: quality })
    ]);
    if (a.error || b.error) setError(`Sauvegarde impossible : ${(a.error || b.error).message}`);
  }

  if (session === undefined || (uid && !data)) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour réviser.</p><Link className="btn" href="/">Connexion</Link></main>;

  const cur = queue[0];
  const reviewedToday = data.today + done;
  const streak = data.streak + (!data.activeToday && done > 0 ? 1 : 0);
  const canQuiz = allows(access, 'quiz');
  const canTest = allows(access, 'test');
  return (
    <main className="shell">
      <PageHeader title="Réviser" subtitle="Chaque carte revient juste avant que tu risques de l’oublier." />
      {error && <p className="notice" role="alert">{error}</p>}

      <div className="metric-grid">
        <article className="surface metric"><span>Série</span><strong className="with-icon"><Icon name="flame" size={22} />{streak} j</strong></article>
        <article className="surface metric"><span>Aujourd’hui</span><strong>{reviewedToday}/{GOAL}</strong></article>
        <article className="surface metric"><span>À revoir</span><strong>{data.dueCount}</strong></article>
        <article className="surface metric"><span>Nouvelles</span><strong>{data.freshCount}</strong></article>
      </div>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={GOAL} aria-valuenow={Math.min(GOAL, reviewedToday)} aria-label="Objectif du jour"><i style={{ width: `${Math.min(100, (reviewedToday / GOAL) * 100)}%` }} /></div>

      {cur ? (
        <section className="review-card">
          <small className="muted">{cur.title} · {queue.length} carte{queue.length > 1 ? 's' : ''} dans la session</small>
          <div className="surface flashcard" role="button" tabIndex={0} onClick={() => setFlipped(f => !f)} onKeyDown={e => (e.key === ' ' || e.key === 'Enter') && setFlipped(f => !f)}>
            <span className="flash-label">{flipped ? 'Réponse' : 'Question'}</span>
            <strong>{flipped ? cur.card.back : cur.card.front}</strong>
          </div>
          {flipped
            ? <div className="rating-row">{RATINGS.map(([label, q, cls]) => <button key={q} className={`btn rate ${cls}`} onClick={() => rate(q)}>{label}</button>)}</div>
            : <button className="btn full" onClick={() => setFlipped(true)}>Afficher la réponse</button>}
        </section>
      ) : (
        <section className="surface panel empty-state">
          <h2>Tout est à jour</h2>
          <p className="muted">{data.courses.length ? 'Reviens demain : tes prochaines cartes seront prêtes au bon moment.' : 'Importe un cours pour générer tes premières cartes.'}</p>
          <Link className="btn" href="/">Mes cours</Link>
        </section>
      )}

      <h2 className="section-title">Quiz, tests et progression</h2>
      <section className="surface panel">
        {rows.map(r => (
          <div className="prog-row" key={r.id}>
            <div><strong>{r.title}</strong><small className="muted">{r.n ? `${r.n} essai${r.n > 1 ? 's' : ''} · dernier score ${r.last} %` : 'Aucun essai'}</small></div>
            <div className="bar"><i style={{ width: `${r.avg}%` }} /></div>
            <b>{r.n ? `${r.avg} %` : '—'}</b>
            <div className="prog-actions">
              {canQuiz ? <Link className="btn secondary small" href={`/course/${r.id}?tab=Quiz`}>Quiz</Link> : null}
              {canTest ? <Link className="btn secondary small" href={`/course/${r.id}?tab=Test`}>Test</Link> : null}
            </div>
          </div>
        ))}
        {!rows.length && <p className="muted">Importez un cours pour commencer.</p>}
        {access.ready && !canQuiz && rows.length > 0 && <p className="notice">Quiz et tests sont réservés à Premium. <Link href="/pricing" className="link">Voir les offres</Link></p>}
      </section>
    </main>
  );
}
