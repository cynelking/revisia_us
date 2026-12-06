'use client';

import { useState } from 'react';
import Icon from '@/components/Icon';

// Conversation avec le professeur IA. Avec courseId, le serveur ajoute le contexte du cours.
export default function Tutor({ courseId, token }) {
  const [question, setQuestion] = useState('');
  const [thread, setThread] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);

  async function ask() {
    const text = question.trim();
    if (text.length < 3 || busy) return;
    setBusy(true); setError(''); setQuestion('');
    setThread(t => [...t, { role: 'user', text }]);
    try {
      const res = await fetch('/api/tutor', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ question: text, courseId }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Le professeur IA est indisponible.');
      setThread(t => [...t, { role: 'ai', text: json.answer }]);
    } catch (e) { setError(e.message); }
    setBusy(false);
  }

  function listen() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { setError('La saisie vocale n’est pas disponible sur ce navigateur.'); return; }
    const rec = new Recognition();
    rec.lang = 'fr-FR';
    rec.onresult = e => setQuestion(q => (q ? `${q} ` : '') + e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  }

  return (
    <section className="tutor">
      <p className="muted">{courseId ? 'Je réponds à partir de ce cours.' : 'Pose une question sur n’importe quelle notion.'}</p>
      <div className="chat">
        {thread.map((m, i) => <p key={i} className={`bubble ${m.role}`}>{m.text}</p>)}
        {busy && <p className="bubble ai muted">Réflexion en cours…</p>}
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="chat-input">
        <textarea className="input" rows={2} value={question} placeholder="Ex. : explique cette notion avec un exemple" onChange={e => setQuestion(e.target.value)} />
        <button type="button" className={`btn secondary icon-btn${listening ? ' on' : ''}`} onClick={listen} aria-label="Dicter la question"><Icon name="mic" size={18} /></button>
        <button type="button" className="btn icon-btn" onClick={ask} disabled={busy || question.trim().length < 3} aria-label="Envoyer"><Icon name="send" size={18} /></button>
      </div>
    </section>
  );
}
