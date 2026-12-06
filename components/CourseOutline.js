'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { splitSections } from '@/lib/sections';

const ICONS = { 'Résumé': '▤', 'Questions-réponses': '?', Flashcards: '❖', 'Professeur IA': '✦', Quiz: '◎', Test: '⏱' };

// Plan du cours (colonne de gauche sur ordinateur) : parties du résumé avec validation, puis les autres outils.
export default function CourseOutline({ courseId, title, summary, tabs, tab, onTab }) {
  const sections = splitSections(summary || '');
  const [done, setDone] = useState([]);
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);

  useEffect(() => {
    document.body.classList.add('has-outline');
    return () => document.body.classList.remove('has-outline');
  }, []);
  useEffect(() => {
    const read = () => { try { setDone(JSON.parse(localStorage.getItem(`lesson:${courseId}`) || '[]')); } catch { setDone([]); } };
    read();
    window.addEventListener('lesson-progress', read);
    return () => window.removeEventListener('lesson-progress', read);
  }, [courseId]);

  const go = i => { onTab('Résumé'); setTimeout(() => document.getElementById(`section-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); };
  const shown = all ? sections : sections.slice(0, 5);
  const validated = done.filter(i => i < sections.length).length;
  const pct = sections.length ? Math.round((validated / sections.length) * 100) : 0;

  return (
    <aside className="course-outline" aria-label="Plan du cours">
      <Link href="/" className="outline-home"><span aria-hidden="true">⌂</span> Accueil</Link>
      <h2 className="outline-title">{title}</h2>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Parties validées"><i style={{ width: `${pct}%` }} /></div>
      <small className="muted">{validated}/{sections.length} parties validées</small>

      <button type="button" className={`outline-group${tab === 'Résumé' ? ' active' : ''}`} onClick={() => { onTab('Résumé'); setOpen(o => !o); }}>
        <span aria-hidden="true">▤</span><div><b>Résumé</b><small>{sections.length} partie{sections.length > 1 ? 's' : ''}</small></div><span className="chev" aria-hidden="true">{open ? '⌃' : '⌄'}</span>
      </button>
      {open && (
        <div className="outline-steps">
          {shown.map((s, i) => (
            <button type="button" key={i} className={`outline-step${done.includes(i) ? ' done' : ''}`} onClick={() => go(i)}>
              <span className="step-no">{i + 1}</span><span className="step-title">{s.title}</span>{done.includes(i) && <span className="step-check" aria-label="validée">✓</span>}
            </button>
          ))}
          {sections.length > 5 && <button type="button" className="outline-more" onClick={() => setAll(a => !a)}>{all ? 'Réduire' : `Voir les ${sections.length} parties`}</button>}
        </div>
      )}
      {tabs.filter(t => t !== 'Résumé').map(t => (
        <button type="button" key={t} className={`outline-group${tab === t ? ' active' : ''}`} onClick={() => onTab(t)}>
          <span aria-hidden="true">{ICONS[t] || '•'}</span><div><b>{t}</b></div>
        </button>
      ))}
      <Link href="/review" className="btn secondary outline-foot">Voir ma progression</Link>
    </aside>
  );
}
