 'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import Logo from '@/components/Logo';
import OfflineList from '@/components/OfflineList';
import { useRouter } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { clearReferral, storedReferral } from '@/lib/referral';

const MAX_UPLOAD_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB) || 45;

function Brand() {
  return <div className="brand"><Logo height={44} /></div>;
}

function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('login');
  const [invite, setInvite] = useState('');
  useEffect(() => { setInvite(storedReferral()); }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const client = getSupabase();
      const result = mode === 'signup'
        ? await client.auth.signUp({ email: email.trim(), password, options: { data: invite ? { referral_code: invite } : {} } })
        : await client.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (mode === 'signup') clearReferral();
      if (mode === 'signup' && !result.data.session) {
        setMessage('Compte créé. Consultez votre boîte mail pour confirmer votre adresse.');
      }
    } catch (error) {
      setMessage(error.message || 'Impossible de vous connecter. Vérifiez vos identifiants.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <section className="surface auth-card">
        <Brand />
        <h1>{mode === 'login' ? <>Bon <mark className="hl">retour</mark>.</> : <>Créer votre <mark className="hl">compte</mark>.</>}</h1>
        <p>Centralisez vos cours et transformez-les en outils de révision personnalisés.</p>
        {mode === 'signup' && invite && <p className="notice success" role="status">Invitation d’un ami appliquée (code {invite}).</p>}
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

export default function Home() {
  const session = useSession();
  const router = useRouter();
  const inputRef = useRef(null);
  const [courses, setCourses] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!session?.user?.id) return;
    let active = true;
    const cacheKey = `revisia:courses:${session.user.id}`;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
      if (Array.isArray(cached) && active) setCourses(cached);
    } catch { localStorage.removeItem(cacheKey); }

    getSupabase().from('courses').select('id,title,created_at').order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) { setError(queryError.message); return; }
        const safeData = data || [];
        setCourses(safeData);
        localStorage.setItem(cacheKey, JSON.stringify(safeData));
      });
    return () => { active = false; };
  }, [session?.user?.id]);

  async function upload(file) {
    if (!file) return;
    const allowed = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'pptx', 'jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extension) || (!allowed.includes(file.type) && !file.type.startsWith('image/'))) {
      setError('Format non pris en charge. Utilisez un fichier PDF, DOCX, PPTX ou une image JPG, PNG, WEBP.');
      return;
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setError(`Le fichier dépasse la limite de ${MAX_UPLOAD_MB} Mo.`);
      return;
    }

    setBusy(true);
    setError('');
    setNotice('Analyse du document en cours. Cela peut prendre une minute.');
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { authorization: `Bearer ${session.access_token}` },
        body: form
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'La génération a échoué.');
      setNotice('Votre espace de révision est prêt. Ouverture…');
      router.push(`/course/${payload.id}`);
    } catch (uploadError) {
      setError(uploadError.message || 'Échec de l’analyse. Vérifiez votre connexion.');
      setNotice('');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function signOut() {
    await getSupabase().auth.signOut();
    localStorage.removeItem(`revisia:courses:${session.user.id}`);
  }

  if (session === undefined) return <div className="loading">Chargement de votre espace…</div>;
  if (!session) return <main className="shell"><Auth /></main>;

  return (
    <main className="shell">
      <section className="greeting">
        <span className="greeting-avatar" aria-hidden="true">{(session.user.email || 'R')[0].toUpperCase()}</span>
        <div>
          <h1><mark className="hl">{new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir'}</mark>, {(session.user.email || '').split('@')[0]}</h1>
          <p className="muted">Reprends où tu t’étais arrêté ou importe un nouveau cours.</p>
        </div>
      </section>

      {courses[0] && (
        <section className="surface resume-card">
          <span className="course-icon"><Icon name="book" size={22} /></span>
          <div><small className="muted">Reprendre</small><strong>{courses[0].title}</strong></div>
          <Link className="btn small" href={`/course/${courses[0].id}`}>Continuer</Link>
        </section>
      )}
      <section className="surface upload-panel">
        <label
          className={`drop${dragging ? ' dragging' : ''}`}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files?.[0]); }}
        >
          <span className="upload-icon">{busy ? <span className="spinner" style={{ borderColor: '#1f63e666', borderTopColor: '#1f63e6' }} /> : <Icon name="upload" size={22} />}</span>
          <strong>{busy ? 'Analyse de votre document…' : 'Ajoutez un support de cours'}</strong>
          <small>Glissez-déposez un fichier ici ou cliquez pour parcourir votre appareil.</small>
          <small>PDF, Word, PowerPoint ou image · {MAX_UPLOAD_MB} Mo maximum</small>
          <input ref={inputRef} className="file-input" type="file" accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png,.webp,.gif" disabled={busy} onChange={e => upload(e.target.files?.[0])} />
        </label>
        <p className="notice" role="note">Confidentialité : RévisIA utilise le palier gratuit de Gemini. Selon les conditions Google du palier gratuit, les contenus envoyés peuvent être utilisés pour améliorer les produits Google. N’importez aucun document confidentiel ou contenant des données personnelles sensibles.</p>
        {notice && <p className="notice success" role="status">{notice}</p>}
        {error && <p className="notice" role="alert">{error}</p>}
      </section>

      <div className="section-head">
        <div><h2>Mes cours</h2><p>Retrouvez vos supports et vos espaces de révision.</p></div>
      </div>

      {courses.length ? (
        <div className="course-grid">
          {courses.map(course => (
            <Link key={course.id} href={`/course/${course.id}`} className="course-card">
              <span className="course-icon"><Icon name="book" size={22} /></span>
              <strong>{course.title}</strong>
              <small>Ajouté le {new Date(course.created_at).toLocaleDateString('fr-FR')}</small>
            </Link>
          ))}
        </div>
      ) : (
        <div className="surface empty">
          <div className="upload-icon">✦</div>
          <h3>Votre bibliothèque est prête</h3>
          <p>Importez votre premier cours pour créer automatiquement vos supports de révision.</p>
        </div>
      )}
      <OfflineList />
    </main>
  );
}
