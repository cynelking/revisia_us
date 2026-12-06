'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { useAccess } from '@/lib/useAccess';
import { isPaid } from '@/lib/plans';
import Brand from '@/components/Brand';
import Icon from '@/components/Icon';
import PageHeader from '@/components/PageHeader';

const EXTENSIONS = ['pdf', 'docx', 'pptx', 'jpg', 'jpeg', 'png', 'webp', 'gif'];

function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('login');

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      const client = getSupabase();
      const result = mode === 'signup'
        ? await client.auth.signUp({ email: email.trim(), password })
        : await client.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (mode === 'signup' && !result.data.session) setMessage('Compte créé. Consultez votre boîte mail pour confirmer votre adresse.');
    } catch (error) {
      setMessage(error.message || 'Connexion impossible. Vérifiez vos identifiants.');
    } finally { setBusy(false); }
  }

  return (
    <div className="auth-wrap">
      <section className="surface auth-card">
        <Brand />
        <h1>{mode === 'login' ? 'Bon retour.' : 'Créer votre compte.'}</h1>
        <p className="muted">Importez vos cours et transformez-les en outils de révision.</p>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Adresse e-mail</label>
            <input className="input" id="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="password">Mot de passe</label>
            <input className="input" id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={e => setPassword(e.target.value)} required />
            <small className="muted">8 caractères minimum.</small>
          </div>
          {message && <p className={message.startsWith('Compte créé') ? 'notice success' : 'notice'} role="status">{message}</p>}
          <div className="form-actions">
            <button className="btn full" disabled={busy}>{busy ? 'Veuillez patienter…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>
            <button type="button" className="btn secondary full" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMessage(''); }}>
              {mode === 'login' ? 'Créer un compte' : 'J’ai déjà un compte'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

// Accueil : reprendre là où j’en étais, importer un cours, retrouver mes cours.
export default function Home() {
  const session = useSession();
  const access = useAccess();
  const router = useRouter();
  const inputRef = useRef(null);
  const uid = session?.user?.id;
  const [courses, setCourses] = useState([]);
  const [last, setLast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!uid) return undefined;
    let active = true;
    const cacheKey = `revisia:courses:${uid}`;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
      if (Array.isArray(cached) && active) setCourses(cached);
      setLast(JSON.parse(localStorage.getItem(`revisia:last:${uid}`) || 'null'));
    } catch { localStorage.removeItem(cacheKey); }

    getSupabase().from('courses').select('id,title,created_at').order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) { setError(queryError.message); return; }
        setCourses(data || []);
        localStorage.setItem(cacheKey, JSON.stringify(data || []));
      });
    return () => { active = false; };
  }, [uid]);

  async function upload(file) {
    if (!file) return;
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!EXTENSIONS.includes(extension)) { setError('Format non pris en charge. Utilisez un PDF, DOCX, PPTX ou une image JPG, PNG, WEBP, GIF.'); return; }
    if (file.size > 4 * 1024 * 1024) { setError('Le fichier dépasse la limite de 4 Mo.'); return; }

    setBusy(true); setError('');
    setNotice('Analyse du cours en cours. Cela peut prendre une minute.');
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/generate', { method: 'POST', headers: { authorization: `Bearer ${session.access_token}` }, body: form });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'La génération a échoué.');
      setNotice(payload.cached ? 'Ce cours existe déjà. Ouverture…' : 'Votre cours est prêt. Ouverture…');
      router.push(`/course/${payload.id}`);
    } catch (uploadError) {
      setError(uploadError.message || 'Échec de l’analyse. Vérifiez votre connexion.');
      setNotice('');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  if (session === undefined) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><Auth /></main>;

  const hour = new Date().getHours();
  const name = (session.user.email || '').split('@')[0];
  const resume = last && courses.some(c => c.id === last.id) ? last : null;

  return (
    <main className="shell">
      <PageHeader
        title={`${hour < 18 ? 'Bonjour' : 'Bonsoir'}, ${name}`}
        subtitle="Reprends là où tu en étais ou importe un nouveau cours."
        actions={access.ready && !isPaid(access.plan) && <Link href="/pricing" className="btn small">Passer à Premium</Link>}
      />

      {resume && (
        <Link href={`/course/${resume.id}`} className="surface resume">
          <span className="course-icon"><Icon name="course" /></span>
          <div><small className="eyebrow">Reprendre</small><strong>{resume.title}</strong></div>
          <Icon name="send" size={18} />
        </Link>
      )}

      <section className="surface upload-panel">
        <label
          className={`drop${dragging ? ' dragging' : ''}`}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files?.[0]); }}
        >
          <span className="upload-icon">{busy ? <span className="spinner" /> : <Icon name="upload" size={24} />}</span>
          <strong>{busy ? 'Analyse de votre cours…' : 'Importer un cours'}</strong>
          <small>Glissez-déposez un fichier ou cliquez pour parcourir.</small>
          <small>PDF, Word, PowerPoint ou image · 4 Mo maximum</small>
          <input ref={inputRef} className="file-input" type="file" accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png,.webp,.gif" disabled={busy} onChange={e => upload(e.target.files?.[0])} />
        </label>
        <p className="muted small-note">Les cours sont analysés par Gemini (palier gratuit) : Google peut utiliser les contenus envoyés pour améliorer ses produits. N’importez aucun cours confidentiel ni donnée personnelle sensible.</p>
        {notice && <p className="notice success" role="status">{notice}</p>}
        {error && <p className="notice" role="alert">{error}</p>}
      </section>

      <h2 className="section-title">Mes cours <span className="muted">{courses.length}</span></h2>
      {courses.length ? (
        <div className="course-grid">
          {courses.map(course => (
            <Link key={course.id} href={`/course/${course.id}`} className="course-card">
              <span className="course-icon"><Icon name="course" /></span>
              <strong>{course.title}</strong>
              <small>Ajouté le {new Date(course.created_at).toLocaleDateString('fr-FR')}</small>
            </Link>
          ))}
        </div>
      ) : (
        <div className="surface empty">
          <h3>Aucun cours pour l’instant</h3>
          <p>Importez votre premier cours pour générer résumé, questions et flashcards.</p>
        </div>
      )}
    </main>
  );
}
