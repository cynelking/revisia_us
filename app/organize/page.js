'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import Icon from '@/components/Icon';
import PageHeader from '@/components/PageHeader';

const SECTIONS = [['notes', 'Notes', 'note'], ['tasks', 'Devoirs', 'task'], ['schedule', 'Planning', 'clock'], ['timer', 'Minuteur', 'timer']];
const PRESETS = [[25, 'Travail'], [50, 'Long'], [5, 'Pause']];
const fmt = value => new Date(value).toLocaleString('fr-FR');

// Organiser : notes, devoirs, planning et minuteur. La progression est dans « Réviser ».
export default function OrganizePage() {
  const session = useSession();
  const uid = session?.user?.id;
  const [section, setSection] = useState('notes');
  const [notes, setNotes] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [due, setDue] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [duration, setDuration] = useState(30);
  const [message, setMessage] = useState('');
  const [seconds, setSeconds] = useState(1500);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!uid) return;
    const sb = getSupabase();
    Promise.all([
      sb.from('study_notes').select('*').order('updated_at', { ascending: false }),
      sb.from('study_tasks').select('*').order('created_at', { ascending: false }),
      sb.from('study_schedules').select('*').order('starts_at', { ascending: true })
    ]).then(([n, t, s]) => { setNotes(n.data || []); setTasks(t.data || []); setSchedules(s.data || []); });
  }, [uid]);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setSeconds(v => { if (v <= 1) { setRunning(false); return 0; } return v - 1; }), 1000);
    return () => clearInterval(id);
  }, [running]);

  if (session === undefined) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour organiser vos révisions.</p><Link className="btn" href="/">Connexion</Link></main>;

  const reset = () => { setTitle(''); setBody(''); setDue(''); setStartsAt(''); };
  const fail = error => { setMessage(error.message); return true; };

  async function addNote(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const { data, error } = await getSupabase().from('study_notes').insert({ title: title.trim(), body }).select().single();
    if (error && fail(error)) return;
    setNotes([data, ...notes]); reset(); setMessage('Note enregistrée.');
  }
  async function addTask(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const { data, error } = await getSupabase().from('study_tasks').insert({ title: title.trim(), due_at: due || null }).select().single();
    if (error && fail(error)) return;
    setTasks([data, ...tasks]); reset(); setMessage('Devoir ajouté.');
  }
  async function addSchedule(e) {
    e.preventDefault();
    if (!title.trim() || !startsAt) return;
    const { data, error } = await getSupabase().from('study_schedules').insert({ title: title.trim(), starts_at: new Date(startsAt).toISOString(), duration_minutes: Number(duration) }).select().single();
    if (error && fail(error)) return;
    setSchedules([...schedules, data].sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))); reset(); setMessage('Séance planifiée.');
  }
  async function toggleTask(task) {
    const { error } = await getSupabase().from('study_tasks').update({ completed: !task.completed }).eq('id', task.id);
    if (error && fail(error)) return;
    setTasks(tasks.map(t => (t.id === task.id ? { ...t, completed: !t.completed } : t)));
  }
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <main className="shell">
      <PageHeader title="Organiser" subtitle="Notes, devoirs, planning et minuteur." />
      <div className="segments" role="tablist" aria-label="Sections">
        {SECTIONS.map(([id, label, icon]) => (
          <button key={id} type="button" role="tab" aria-selected={section === id} className={section === id ? 'active' : ''} onClick={() => { setSection(id); setMessage(''); reset(); }}>
            <Icon name={icon} size={16} />{label}
          </button>
        ))}
      </div>
      {message && <p className="notice success" role="status">{message}</p>}

      {section === 'notes' && <>
        <form className="surface panel" onSubmit={addNote}>
          <h2>Nouvelle note</h2>
          <input className="input" placeholder="Titre" value={title} onChange={e => setTitle(e.target.value)} required />
          <textarea className="input textarea" placeholder="Écrivez vos notes de cours…" value={body} onChange={e => setBody(e.target.value)} rows={5} />
          <button className="btn">Enregistrer</button>
        </form>
        <div className="note-grid">
          {notes.map(n => <article className="surface panel" key={n.id}><h3>{n.title}</h3><p>{n.body}</p><small className="muted">Modifié le {new Date(n.updated_at).toLocaleDateString('fr-FR')}</small></article>)}
        </div>
      </>}

      {section === 'tasks' && <>
        <form className="surface panel" onSubmit={addTask}>
          <h2>Nouveau devoir</h2>
          <input className="input" placeholder="Ex. : réviser les fonctions" value={title} onChange={e => setTitle(e.target.value)} required />
          <label className="field">Échéance<input className="input" type="datetime-local" value={due} onChange={e => setDue(e.target.value)} /></label>
          <button className="btn">Ajouter</button>
        </form>
        <article className="surface panel">
          <h2>Ma liste</h2>
          {tasks.map(t => (
            <label className="task-row" key={t.id}>
              <input type="checkbox" checked={t.completed} onChange={() => toggleTask(t)} />
              <span className={t.completed ? 'done' : ''}>{t.title}</span>
              {t.due_at && <small className="muted">{fmt(t.due_at)}</small>}
            </label>
          ))}
          {!tasks.length && <p className="muted">Aucun devoir.</p>}
        </article>
      </>}

      {section === 'schedule' && <>
        <form className="surface panel" onSubmit={addSchedule}>
          <h2>Planifier une séance</h2>
          <input className="input" placeholder="Matière ou sujet" value={title} onChange={e => setTitle(e.target.value)} required />
          <label className="field">Date et heure<input className="input" type="datetime-local" value={startsAt} onChange={e => setStartsAt(e.target.value)} required /></label>
          <label className="field">Durée (minutes)<input className="input" type="number" min="5" max="600" value={duration} onChange={e => setDuration(e.target.value)} /></label>
          <button className="btn">Enregistrer</button>
        </form>
        <article className="surface panel">
          <h2>Mon planning</h2>
          {schedules.map(s => <div className="task-row" key={s.id}><strong>{s.title}</strong><small className="muted">{fmt(s.starts_at)} · {s.duration_minutes} min</small></div>)}
          {!schedules.length && <p className="muted">Aucune séance planifiée.</p>}
        </article>
      </>}

      {section === 'timer' && (
        <article className="surface panel">
          <h2>Minuteur</h2>
          <div className="timer">{clock}</div>
          <div className="presets">
            {PRESETS.map(([minutes, label]) => <button key={minutes} type="button" className="chip" onClick={() => { setRunning(false); setSeconds(minutes * 60); }}>{label} · {minutes} min</button>)}
          </div>
          <div className="form-actions row">
            <button className="btn" onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Démarrer'}</button>
            <button className="btn secondary" onClick={() => { setRunning(false); setSeconds(1500); }}>Réinitialiser</button>
          </div>
        </article>
      )}
    </main>
  );
}
