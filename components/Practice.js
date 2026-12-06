'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import Icon from '@/components/Icon';

const shuffle = items => [...items].sort(() => Math.random() - 0.5);

// Quiz = entraînement avec correction immédiate. Test = examen chronométré, correction à la fin.
// « QCM » désigne seulement un type de question (mcq), à côté de vrai/faux et réponse courte.
export default function Practice({ course, mode, token, onRestart }) {
  const questions = useMemo(() => {
    const source = Array.isArray(course.content?.questions) ? course.content.questions : [];
    return shuffle(source).slice(0, mode === 'test' ? 20 : 10);
  }, [course, mode]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState({});
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(questions.length * 60);
  const finishStarted = useRef(false);
  const finishRef = useRef(null);
  const label = mode === 'test' ? 'Test' : 'Quiz';

  async function grade(question, answer) {
    if (question.type !== 'short') {
      const correct = String(answer).trim().toLocaleLowerCase() === String(question.answer).trim().toLocaleLowerCase();
      return { score: correct ? 1 : 0, feedback: question.explanation || (correct ? 'Bonne réponse.' : `Réponse attendue : ${question.answer}`) };
    }
    const response = await fetch('/api/grade', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token || ''}` },
      body: JSON.stringify({ question: question.q, reference: question.answer, answer })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'La correction automatique est indisponible.');
    return { score: payload.score ?? 0, feedback: `${payload.feedback || ''} Réponse attendue : ${question.answer}` };
  }

  async function finish(existing = results) {
    if (finishStarted.current || done) return;
    finishStarted.current = true;
    setBusy(true); setError('');
    try {
      const final = { ...existing };
      for (let i = 0; i < questions.length; i += 1) if (!final[i]) final[i] = await grade(questions[i], answers[i] || '');
      setResults(final);
      const total = Object.values(final).reduce((sum, r) => sum + Number(r.score || 0), 0);
      const { error: saveError } = await getSupabase().from('attempts').insert({ course_id: course.id, mode, score: total, total: questions.length });
      if (saveError) throw saveError;
      setDone(true);
    } catch (e) {
      setError(e.message || `Impossible de terminer le ${label.toLowerCase()}.`);
      finishStarted.current = false;
    } finally { setBusy(false); }
  }
  finishRef.current = finish;

  const running = secondsLeft > 0;
  useEffect(() => {
    if (mode !== 'test' || done || !running) return undefined;
    const timer = window.setInterval(() => setSecondsLeft(s => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [mode, done, running]);
  useEffect(() => {
    if (mode === 'test' && secondsLeft === 0 && !done && !finishStarted.current) finishRef.current?.();
  }, [secondsLeft, mode, done]);

  if (!questions.length) return <div className="surface empty">Aucune question n’a été générée pour ce cours.</div>;

  if (done) {
    const score = Object.values(results).reduce((sum, r) => sum + Number(r.score || 0), 0);
    return (
      <section>
        <div className="surface panel">
          <span className="eyebrow">Résultat du {label.toLowerCase()}</span>
          <div className="score">{score} / {questions.length}</div>
          <p className="muted">{Math.round((score / questions.length) * 100)} % de bonnes réponses</p>
          <button className="btn" onClick={onRestart}>Recommencer</button>
        </div>
        {questions.map((q, i) => {
          const s = results[i]?.score;
          return (
            <details key={`${i}-${q.q}`} className="surface qa-item">
              <summary><Icon name={s === 1 ? 'success' : s ? 'idea' : 'error'} size={16} /> {q.q}</summary>
              <p>{results[i]?.feedback}</p>
            </details>
          );
        })}
      </section>
    );
  }

  const question = questions[index];
  const locked = mode === 'quiz' && Boolean(results[index]);
  const options = question.type === 'tf' ? ['Vrai', 'Faux'] : (question.options || []);
  const last = index === questions.length - 1;

  async function validateCurrent() {
    setBusy(true); setError('');
    try {
      const result = await grade(question, answers[index] || '');
      const next = { ...results, [index]: result };
      setResults(next);
      if (last) await finish(next);
    } catch (e) { setError(e.message || 'La correction a échoué.'); } finally { setBusy(false); }
  }

  return (
    <section className="surface panel">
      <div className="practice-top">
        <span>{label} · Question {index + 1}/{questions.length}</span>
        {mode === 'test' && <strong className="practice-timer"><Icon name="timer" size={16} />{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</strong>}
      </div>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={index + 1}><i style={{ width: `${((index + 1) / questions.length) * 100}%` }} /></div>
      <h2 className="question">{question.q}</h2>
      {question.type === 'short' ? (
        <textarea className="input" rows={4} placeholder="Écris ta réponse…" value={answers[index] || ''} disabled={locked || busy}
          onChange={e => setAnswers(a => ({ ...a, [index]: e.target.value }))} />
      ) : options.map(option => (
        <button key={option} disabled={locked || busy} onClick={() => setAnswers(a => ({ ...a, [index]: option }))}
          className={`option${answers[index] === option ? ' selected' : ''}${locked && option === question.answer ? ' correct' : ''}${locked && answers[index] === option && option !== question.answer ? ' wrong' : ''}`}>
          {option}
        </button>
      ))}
      {locked && <p className="notice success">{results[index].feedback}</p>}
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="practice-actions">
        {mode === 'test' ? <button className="btn secondary" disabled={index === 0 || busy} onClick={() => setIndex(i => i - 1)}>Précédente</button> : <span />}
        {mode === 'quiz' && !locked ? (
          <button className="btn" disabled={busy || !String(answers[index] || '').trim()} onClick={validateCurrent}>{busy ? 'Correction…' : 'Valider'}</button>
        ) : (
          <button className="btn" disabled={busy} onClick={() => (last ? finish() : setIndex(i => i + 1))}>{busy ? 'Traitement…' : last ? `Terminer le ${label.toLowerCase()}` : 'Suivante'}</button>
        )}
      </div>
    </section>
  );
}
