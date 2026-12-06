'use client';

import { useState } from 'react';
import Icon from '@/components/Icon';

// Professeur IA lié à un cours : la question part avec l’identifiant du cours, le serveur ajoute le contexte.
export default function CourseTutor({ courseId, token }) {
  const [question, setQuestion] = useState('');
  const [thread, setThread] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);

  async function ask() {
    const q = question.trim();
    if (q.length < 3 || busy) return;
    setBusy(true); setError(''); setQuestion('');
    setThread(t => [...t, { role: 'user', text: q }]);
    try {
      const res = await fetch('/api/tutor', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ question: q, courseId }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Le professeur IA est indisponible.');
      setThread(t => [...t, { role: 'ai', text: json.answer }]);
    } catch (e) { setError(e.message); }
    setBusy(false);
  }

  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setError('La saisie vocale n’est pas disponible sur ce navigateur.'); return; }
    const rec = new SR();
    rec.lang = 'fr-FR';
    rec.onresult = e => setQuestion(q => (q ? `${q} ` : '') + e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  }

  return (
    <section className="surface panel tutor">
      <p className="muted">{courseId ? 'Pose une question : le professeur répond à partir de ce cours.' : 'Pose une question à ton professeur IA.'}</p>
      <div className="chat">
        {thread.map((m, i) => <p key={i} className={`bubble ${m.role}`}>{m.text}</p>)}
        {busy && <p className="bubble ai muted">Réflexion en cours…</p>}
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="chat-input">
        <textarea className="input" rows={2} value={question} placeholder="Ex. : explique cette notion avec un exemple" onChange={e => setQuestion(e.target.value)} />
        <button type="button" className={`btn secondary mic${listening ? ' on' : ''}`} onClick={listen} aria-label="Dicter la question"><Icon name="mic" size={18} /></button>
        <button className="btn" onClick={ask} disabled={busy || question.trim().length < 3}><Icon name="send" size={16} /> Envoyer</button>
      </div>
    </section>
  );
}
