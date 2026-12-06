'use client';

import { useEffect, useState } from 'react';
import { splitSections } from '@/lib/sections';
import Icon from '@/components/Icon';

const inline = t => String(t).split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part));

function Body({ text }) {
  const blocks = [];
  let list = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { list = null; continue; }
    if (/^[-*•]\s+/.test(line)) {
      if (!list) { list = []; blocks.push({ ul: list }); }
      list.push(line.replace(/^[-*•]\s+/, ''));
    } else { list = null; blocks.push({ p: line }); }
  }
  return blocks.map((b, i) => (b.ul ? <ul key={i}>{b.ul.map((x, k) => <li key={k}>{inline(x)}</li>)}</ul> : <p key={i}>{inline(b.p)}</p>));
}

function Check({ item, index, onDone }) {
  const [picked, setPicked] = useState(null);
  const [shown, setShown] = useState(false);
  const mcq = item.type === 'mcq' && Array.isArray(item.options);
  const revealed = mcq ? picked !== null : shown;
  const right = picked === item.answer;
  useEffect(() => { if (revealed) onDone?.(); }, [revealed]);
  return (
    <div className="check">
      <p className="check-q">{index + 1}. {item.q}</p>
      {mcq
        ? item.options.map(o => (
            <button key={o} type="button" disabled={picked !== null} onClick={() => setPicked(o)}
              className={`check-option${picked !== null ? (o === item.answer ? ' ok' : o === picked ? ' ko' : '') : ''}`}>{o}</button>
          ))
        : !shown && <button type="button" className="btn secondary small" onClick={() => setShown(true)}>Voir la réponse</button>}
      {revealed && (
        <div className={`check-answer${mcq && !right ? ' wrong' : ''}`} role="status">
          {mcq ? <strong><Icon name={right ? 'success' : 'error'} size={16} /> {right ? 'Bonne réponse. ' : `La bonne réponse : ${item.answer}. `}</strong> : <strong>Réponse : {item.answer} </strong>}
          {item.explanation}
        </div>
      )}
    </div>
  );
}

// Résumé découpé en parties, chacune suivie d’un petit questionnaire (QCM + question ouverte) avec réponses.
export default function LessonSummary({ courseId, content, token }) {
  const sections = splitSections(content.summary || '');
  const stored = Array.isArray(content.section_checks) && content.section_checks.length === sections.length ? content.section_checks : null;
  const [checks, setChecks] = useState(stored);
  const [error, setError] = useState('');
  const [answered, setAnswered] = useState({});

  useEffect(() => {
    if (checks || !token || !sections.length) return;
    let off = false;
    fetch(`/api/courses/${courseId}/checks`, { method: 'POST', headers: { authorization: `Bearer ${token}` } })
      .then(r => r.json().then(j => ({ ok: r.ok, j })))
      .then(({ ok, j }) => { if (!off) (ok ? setChecks(j.section_checks) : setError(j.error || 'Mini-questionnaires indisponibles.')); })
      .catch(() => { if (!off) setError('Mini-questionnaires indisponibles (connexion ?).'); });
    return () => { off = true; };
  }, [checks, token, courseId]);

  // Une partie est « validée » quand toutes ses questions ont été traitées ; le plan du cours en est informé.
  useEffect(() => {
    if (!checks) return;
    try {
      const key = `lesson:${courseId}`;
      const done = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
      Object.entries(answered).forEach(([si, ks]) => { if (ks.length && ks.length >= (checks[si] || []).length) done.add(Number(si)); });
      localStorage.setItem(key, JSON.stringify([...done]));
      window.dispatchEvent(new Event('lesson-progress'));
    } catch {}
  }, [answered, checks, courseId]);

  if (!sections.length) return <div className="surface panel"><p className="muted">Aucun résumé disponible pour ce cours.</p></div>;
  return (
    <div className="lesson">
      {sections.map((s, i) => {
        const items = checks ? checks[i] || [] : [];
        return (
          <article className="lesson-section" id={`section-${i}`} key={i}>
            <header><span className="section-index">{i + 1}</span><h3>{s.title}</h3></header>
            <div className="lesson-body"><Body text={s.body} /></div>
            {(!checks || items.length > 0) && (
              <aside className="check-pod" aria-label={`Questionnaire de la partie ${i + 1}`}>
                <div className="check-head"><Icon name="quiz" size={18} /><b>Vérifie ta compréhension</b></div>
                {checks
                  ? items.map((c, k) => <Check key={k} item={c} index={k} onDone={() => setAnswered(p => ({ ...p, [i]: [...new Set([...(p[i] || []), k])] }))} />)
                  : error ? <p className="muted">{error}</p> : <div className="skeleton-lines" aria-busy="true"><i /><i /><i /></div>}
              </aside>
            )}
          </article>
        );
      })}
    </div>
  );
}
