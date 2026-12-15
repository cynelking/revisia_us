'use client';

import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';

const PHASES = [
  ['Lecture active du cours expliqué', 'book'],
  ['Flashcards et répétition espacée', 'cards'],
  ['Quiz et correction des erreurs', 'quiz']
];

// Plan de révision automatique : répartit des séances jusqu'à l'examen et les enregistre dans le planning.
export default function RevisionPlanner({ onSaved }) {
  const [courses, setCourses] = useState([]);
  const [picked, setPicked] = useState([]);
  const [examDate, setExamDate] = useState('');
  const [hour, setHour] = useState('18:00');
  const [minutes, setMinutes] = useState(45);
  const [rest, setRest] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { getSupabase().from('courses').select('id,title').order('created_at', { ascending: false }).then(({ data }) => setCourses(data || [])); }, []);

  const sessions = useMemo(() => {
    if (!examDate || !picked.length) return [];
    const titles = courses.filter(c => picked.includes(c.id)).map(c => c.title);
    const end = new Date(`${examDate}T00:00:00`);
    const days = [];
    for (let d = new Date(Date.now() + 864e5); d < end && days.length < 60; d = new Date(d.getTime() + 864e5)) {
      if (rest && d.getDay() === 0 && end - d > 7 * 864e5) continue; // dimanche libre, sauf dernière semaine
      days.push(new Date(d));
    }
    const [h, m] = hour.split(':').map(Number);
    return days.map((day, i) => {
      const left = days.length - i;
      const mock = left <= 2;
      const [label] = mock ? ['Examen blanc chronométré'] : PHASES[i % PHASES.length];
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      return { title: `${titles[i % titles.length]} — ${label}`, starts_at: at.toISOString(), duration_minutes: mock ? Math.max(minutes, 60) : Number(minutes) };
    });
  }, [examDate, picked, courses, hour, minutes, rest]);

  async function save() {
    setBusy(true); setMessage('');
    const { error } = await getSupabase().from('study_schedules').insert(sessions);
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setMessage(`${sessions.length} séances ajoutées à votre planning.`);
    onSaved?.();
  }
  const toggle = id => setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);
  const today = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);

  return (
    <>
      <section className="surface panel">
        <h2>Plan de révision automatique</h2>
        <p className="muted">Choisissez vos cours et la date de l’examen : RévisIA répartit les séances, alterne lecture, flashcards et quiz, puis termine par deux examens blancs.</p>
        <div className="field"><label>Cours à préparer</label>
          {courses.length === 0 && <p className="muted small-note">Importez d’abord un cours.</p>}
          {courses.map(c => <label className="task-row" key={c.id}><input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} /><span>{c.title}</span></label>)}
        </div>
        <div className="profile-form-grid">
          <div className="field"><label htmlFor="p-date">Date de l’examen</label><input id="p-date" className="input" type="date" min={today} value={examDate} onChange={e => setExamDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="p-hour">Heure de séance</label><input id="p-hour" className="input" type="time" value={hour} onChange={e => setHour(e.target.value)} /></div>
          <div className="field"><label htmlFor="p-min">Durée (minutes)</label><input id="p-min" className="input" type="number" min="15" max="240" step="5" value={minutes} onChange={e => setMinutes(e.target.value)} /></div>
          <label className="task-row"><input type="checkbox" checked={rest} onChange={e => setRest(e.target.checked)} /><span>Dimanche libre (sauf la dernière semaine)</span></label>
        </div>
      </section>
      {message && <p className={message.includes('ajoutées') ? 'notice success' : 'notice'} role="status">{message}</p>}
      {sessions.length > 0 && (
        <section className="surface panel">
          <div className="section-head"><h2>{sessions.length} séances prévues</h2><button className="btn" onClick={save} disabled={busy}><Icon name="calendar" size={16} /> Ajouter au planning</button></div>
          {sessions.slice(0, 14).map((s, i) => <div className="task-row" key={i}><strong>{s.title}</strong><small className="muted">{new Date(s.starts_at).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · {s.duration_minutes} min</small></div>)}
          {sessions.length > 14 && <p className="muted small-note">… et {sessions.length - 14} autres séances.</p>}
        </section>
      )}
      {examDate && picked.length > 0 && sessions.length === 0 && <p className="notice">L’examen est trop proche pour planifier des séances. Choisissez une date au moins 3 jours plus tard.</p>}
    </>
  );
}
