'use client';

import { useState } from 'react';
import Icon from '@/components/Icon';
import { speak, stopSpeaking, canSpeak } from '@/lib/speech';

const LEVELS = [['college', 'Collège (BEPC)'], ['lycee', 'Lycée (BAC)'], ['superieur', 'Supérieur (BTS, licence)']];
const KINDS = [['dissertation', 'Dissertation'], ['commentaire', 'Commentaire de texte'], ['redaction', 'Rédaction / expression écrite'], ['argumentation', 'Texte argumentatif']];

// Correction de rédaction par l'IA : note /20, points forts, axes de progrès et corrections ciblées.
export default function EssayCorrector({ token, allowed }) {
  const [text, setText] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('lycee');
  const [kind, setKind] = useState('redaction');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setResult(null);
    try {
      const res = await fetch('/api/essay', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ text, subject, level, kind }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Correction indisponible.');
      setResult(json);
    } catch (err) { setError(err.message); }
    setBusy(false);
  }
  function listen() {
    if (reading) { stopSpeaking(); setReading(false); return; }
    setReading(speak(`${result.summary} Points à améliorer : ${(result.improvements || []).join('. ')}`, { onEnd: () => setReading(false) }));
  }

  return (
    <>
      <form className="surface panel" onSubmit={submit}>
        <h2>Correction de rédaction</h2>
        {!allowed && <p className="notice">Réservé au Professeur IA : activez-le pour 200 FCFA ou passez à Premium.</p>}
        <div className="profile-form-grid">
          <div className="field"><label htmlFor="e-level">Niveau</label><select id="e-level" className="input" value={level} onChange={e => setLevel(e.target.value)}>{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="e-kind">Type de texte</label><select id="e-kind" className="input" value={kind} onChange={e => setKind(e.target.value)}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="e-subject">Sujet (facultatif)</label><input id="e-subject" className="input" value={subject} maxLength={400} onChange={e => setSubject(e.target.value)} placeholder="Ex. La place de l’école dans la société" /></div>
        </div>
        <div className="field"><label htmlFor="e-text">Votre texte</label><textarea id="e-text" className="input textarea" rows={10} maxLength={8000} value={text} onChange={e => setText(e.target.value)} placeholder="Collez ou écrivez votre rédaction ici (80 caractères minimum)…" required /><small className="muted">{text.length} / 8000 caractères</small></div>
        <button className="btn" disabled={busy || text.trim().length < 80}><Icon name="pen" size={16} /> {busy ? 'Correction en cours…' : 'Corriger ma rédaction'}</button>
      </form>
      {error && <p className="notice" role="alert">{error}</p>}
      {result && (
        <section className="surface panel essay-result">
          <div className="essay-score"><strong>{result.score}</strong><span>/ 20</span></div>
          <p>{result.summary}</p>
          {canSpeak() && <button className="btn secondary small" onClick={listen}><Icon name={reading ? 'stop' : 'volume'} size={16} /> {reading ? 'Arrêter' : 'Écouter le bilan'}</button>}
          {result.strengths?.length > 0 && <><h3>Points forts</h3><ul>{result.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
          {result.improvements?.length > 0 && <><h3>À améliorer</h3><ul>{result.improvements.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
          {result.corrections?.length > 0 && <><h3>Corrections ciblées</h3>{result.corrections.map((c, i) => (
            <div className="check-answer wrong" key={i}><s>{c.original}</s> → <b>{c.fixed}</b><small className="muted block">{c.why}</small></div>
          ))}</>}
        </section>
      )}
    </>
  );
}
