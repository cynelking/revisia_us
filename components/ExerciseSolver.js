'use client';

import { useRef, useState } from 'react';
import Icon from '@/components/Icon';

// Réduit la photo (1600 px max) avant l’envoi : plus rapide, et sous la limite du serveur.
function toJpeg(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve({ mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.85).split(',')[1] });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible.')); };
    img.src = url;
  });
}

// Aide à la résolution d’un exercice. « Guidé » : un indice à la fois. « Complet » : toute la résolution.
export default function ExerciseSolver({ courseId, token }) {
  const fileRef = useRef(null);
  const [statement, setStatement] = useState('');
  const [attempt, setAttempt] = useState('');
  const [image, setImage] = useState(null);
  const [guided, setGuided] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [solution, setSolution] = useState(null);
  const [shown, setShown] = useState(0);
  const [detailed, setDetailed] = useState({});
  const [showAnswer, setShowAnswer] = useState(false);

  async function pick(file) {
    if (!file) return;
    setError('');
    try { setImage({ ...(await toJpeg(file)), name: file.name }); } catch (e) { setError(e.message); }
    if (fileRef.current) fileRef.current.value = '';
  }

  async function solve() {
    if (busy || (statement.trim().length < 3 && !image)) return;
    setBusy(true); setError(''); setSolution(null);
    try {
      const res = await fetch('/api/exercise', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ statement, attempt, courseId, image: image ? { mime: image.mime, data: image.data } : null })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Résolution indisponible.');
      setSolution(json.solution);
      setShown(guided ? 1 : json.solution.steps.length);
      setDetailed({});
      setShowAnswer(!guided);
    } catch (e) { setError(e.message); }
    setBusy(false);
  }

  const steps = solution?.steps || [];
  return (
    <section className="exercise">
      <p className="muted">Écris ou photographie l’exercice. Je t’aide à le résoudre, pas à pas.</p>
      <textarea className="input" rows={4} value={statement} placeholder="Énoncé de l’exercice" onChange={e => setStatement(e.target.value)} />
      <div className="exercise-tools">
        <input ref={fileRef} className="file-input" type="file" accept="image/*" onChange={e => pick(e.target.files?.[0])} />
        <button type="button" className="btn secondary small" onClick={() => fileRef.current?.click()}><Icon name="image" size={16} />{image ? 'Changer la photo' : 'Ajouter une photo'}</button>
        {image && <button type="button" className="chip" onClick={() => setImage(null)}>{image.name}<Icon name="x" size={14} /></button>}
      </div>
      <textarea className="input" rows={2} value={attempt} placeholder="Ma tentative (facultatif) : je corrige où ça coince" onChange={e => setAttempt(e.target.value)} />
      <div className="exercise-mode" role="radiogroup" aria-label="Type d’aide">
        <label className={guided ? 'active' : ''}><input type="radio" checked={guided} onChange={() => setGuided(true)} />Guidé<small>Un indice à la fois</small></label>
        <label className={!guided ? 'active' : ''}><input type="radio" checked={!guided} onChange={() => setGuided(false)} />Solution complète<small>Toutes les étapes</small></label>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button type="button" className="btn full" onClick={solve} disabled={busy || (statement.trim().length < 3 && !image)}>{busy ? 'Résolution en cours…' : 'Résoudre avec moi'}</button>

      {solution && (
        <div className="solution">
          {solution.understanding && <p><b>Ce qui est demandé.</b> {solution.understanding}</p>}
          {solution.method && <p><b>Méthode.</b> {solution.method}</p>}
          {solution.feedback && <p className="notice success"><b>Ta tentative.</b> {solution.feedback}</p>}
          <ol className="solution-steps">
            {steps.slice(0, shown).map((step, i) => (
              <li key={i}>
                <b>{step.title}</b>
                {guided && !detailed[i] ? (
                  <>
                    <p>{step.hint || 'Réfléchis à cette étape avant de voir le détail.'}</p>
                    <button type="button" className="btn secondary small" onClick={() => setDetailed(d => ({ ...d, [i]: true }))}>Voir le détail</button>
                  </>
                ) : <p>{step.detail}</p>}
              </li>
            ))}
          </ol>
          {guided && shown < steps.length && <button type="button" className="btn small" onClick={() => setShown(n => n + 1)}>Étape suivante</button>}
          {guided && shown >= steps.length && !showAnswer && <button type="button" className="btn small" onClick={() => setShowAnswer(true)}>Voir la réponse finale</button>}
          {showAnswer && (
            <div className="solution-answer">
              <b>Réponse</b>
              <p>{solution.answer}</p>
              {solution.pitfalls?.length > 0 && <><b>À éviter</b><ul>{solution.pitfalls.map((p, i) => <li key={i}>{p}</li>)}</ul></>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
