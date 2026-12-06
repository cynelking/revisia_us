'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

const TABS = ['Discussion', 'Cours partagés', 'Salles en direct', 'Membres'];

function Chat({ gid, uid }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const bottom = useRef(null);
  const channel = useRef(null);

  const load = useCallback(async () => {
    const { data } = await getSupabase().rpc('group_messages_list', { gid, max_rows: 200 });
    setMessages(data || []);
  }, [gid]);

  useEffect(() => {
    load();
    const sb = getSupabase();
    const ch = sb.channel(`group:${gid}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'message' }, load)
      .subscribe();
    channel.current = ch;
    const poll = setInterval(load, 20000);
    return () => { clearInterval(poll); sb.removeChannel(ch); };
  }, [gid, load]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setError(''); setText('');
    const { error: err } = await getSupabase().from('study_messages').insert({ group_id: gid, body });
    if (err) { setError(err.message); setText(body); return; }
    await load();
    channel.current?.send({ type: 'broadcast', event: 'message', payload: {} });
  }

  return (
    <section className="surface panel">
      <div className="chat group-chat" role="log" aria-live="polite">
        {messages.length === 0 && <p className="muted">Aucun message. Lancez la discussion.</p>}
        {messages.map(m => (
          <p key={m.id} className={`bubble ${m.user_id === uid ? 'user' : 'ai'}`}>
            {m.user_id !== uid && <b className="block">{m.display_name}</b>}{m.body}
            <small className="muted block">{new Date(m.created_at).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
          </p>
        ))}
        <span ref={bottom} />
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <form className="chat-input" onSubmit={send}>
        <textarea className="input" rows={2} value={text} maxLength={2000} onChange={e => setText(e.target.value)} placeholder="Écrire au groupe…" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e); } }} />
        <button className="btn" disabled={!text.trim()}><Icon name="send" size={16} /> Envoyer</button>
      </form>
    </section>
  );
}

function Shared({ gid }) {
  const [shares, setShares] = useState([]);
  const [courses, setCourses] = useState([]);
  const [pick, setPick] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const sb = getSupabase();
    const [s, c] = await Promise.all([
      sb.from('course_shares').select('id,code,title,owner_id,created_at').eq('group_id', gid).order('created_at', { ascending: false }),
      sb.from('courses').select('id,title').order('created_at', { ascending: false })
    ]);
    setShares(s.data || []); setCourses(c.data || []);
  }, [gid]);
  useEffect(() => { load(); }, [load]);

  async function share(e) {
    e.preventDefault();
    const course = courses.find(c => c.id === pick);
    if (!course) return;
    setMessage('');
    const { error } = await getSupabase().from('course_shares').insert({ course_id: course.id, group_id: gid, title: course.title });
    if (error) { setMessage(error.message); return; }
    setPick(''); load();
  }

  return (
    <>
      <form className="surface panel" onSubmit={share}>
        <h2>Partager un de mes cours</h2>
        <div className="inline-form">
          <select className="input" value={pick} onChange={e => setPick(e.target.value)} aria-label="Cours à partager">
            <option value="">Choisir un cours…</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <button className="btn" disabled={!pick}><Icon name="share" size={16} /> Partager</button>
        </div>
        {message && <p className="notice" role="alert">{message}</p>}
      </form>
      <div className="section-head"><h2>Cours du groupe</h2></div>
      {shares.length === 0 ? <div className="surface empty-state"><p>Aucun cours partagé pour l’instant.</p></div> : (
        <div className="course-grid">
          {shares.map(s => (
            <Link key={s.id} href={`/shared/${s.code}`} className="course-card">
              <span className="course-icon"><Icon name="book" size={22} /></span>
              <strong>{s.title}<small className="muted block">Partagé le {new Date(s.created_at).toLocaleDateString('fr-FR')}</small></strong>
              <Icon name="chevR" size={18} />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function Rooms({ gid }) {
  const router = useRouter();
  const [rooms, setRooms] = useState([]);
  const [courses, setCourses] = useState([]);
  const [pick, setPick] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = getSupabase();
    const [r, c] = await Promise.all([
      sb.from('live_rooms').select('id,code,title,status,created_at').eq('group_id', gid).eq('status', 'open').order('created_at', { ascending: false }),
      sb.from('courses').select('id,title,content').order('created_at', { ascending: false })
    ]);
    setRooms(r.data || []); setCourses((c.data || []).filter(x => (x.content?.flashcards || []).length > 0));
  }, [gid]);
  useEffect(() => { load(); }, [load]);

  async function create(e) {
    e.preventDefault();
    const course = courses.find(c => c.id === pick);
    if (!course) return;
    setBusy(true); setMessage('');
    const deck = (course.content.flashcards || []).slice(0, 60).map(f => ({ front: String(f.front || '').slice(0, 400), back: String(f.back || '').slice(0, 800) }));
    const { data, error } = await getSupabase().from('live_rooms').insert({ group_id: gid, title: course.title, deck }).select('code').single();
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    router.push(`/live/${data.code}`);
  }

  return (
    <>
      <form className="surface panel" onSubmit={create}>
        <h2>Lancer une salle de révision</h2>
        <p className="muted small-note">Vous animez : les flashcards du cours défilent en même temps chez tous les participants.</p>
        <div className="inline-form">
          <select className="input" value={pick} onChange={e => setPick(e.target.value)} aria-label="Cours à réviser">
            <option value="">Choisir un cours avec flashcards…</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <button className="btn" disabled={!pick || busy}><Icon name="radio" size={16} /> Démarrer</button>
        </div>
        {message && <p className="notice" role="alert">{message}</p>}
      </form>
      <div className="section-head"><h2>Salles ouvertes</h2></div>
      {rooms.length === 0 ? <div className="surface empty-state"><p>Aucune salle ouverte.</p></div> : (
        <div className="course-grid">
          {rooms.map(r => (
            <Link key={r.id} href={`/live/${r.code}`} className="course-card">
              <span className="course-icon"><Icon name="radio" size={22} /></span>
              <strong>{r.title}<small className="muted block">Code {r.code}</small></strong>
              <span className="plan-pill live-pill">En direct</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function Members({ gid }) {
  const [members, setMembers] = useState([]);
  useEffect(() => { getSupabase().rpc('group_members_list', { gid }).then(({ data }) => setMembers(data || [])); }, [gid]);
  const ROLE = { owner: 'Admin', moderator: 'Modérateur', member: 'Membre' };
  return (
    <section className="surface panel">
      <h2>{members.length} membre{members.length > 1 ? 's' : ''}</h2>
      {members.map(m => <div className="task-row" key={m.user_id}><strong>{m.display_name}</strong><small className="muted">{ROLE[m.role] || m.role}</small></div>)}
    </section>
  );
}

export default function GroupPage() {
  const { id } = useParams();
  const router = useRouter();
  const session = useSession();
  const uid = session?.user?.id;
  const [group, setGroup] = useState(undefined);
  const [tab, setTab] = useState(TABS[0]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!uid) return;
    getSupabase().from('study_groups').select('id,name,description,owner_id,join_code').eq('id', id).maybeSingle().then(({ data }) => setGroup(data || null));
  }, [uid, id]);

  if (session === undefined || (session && group === undefined)) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour accéder à ce groupe.</p><Link className="btn" href="/">Connexion</Link></main>;
  if (!group) return <main className="shell"><Link href="/community" className="back-link">← Communauté</Link><p>Groupe introuvable ou accès refusé.</p></main>;

  const isOwner = group.owner_id === uid;
  async function copyCode() { try { await navigator.clipboard.writeText(group.join_code); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {} }
  async function leave() {
    if (!window.confirm(isOwner ? 'Supprimer ce groupe pour tous ses membres ?' : 'Quitter ce groupe ?')) return;
    const sb = getSupabase();
    if (isOwner) await sb.from('study_groups').delete().eq('id', id);
    else await sb.from('study_group_members').delete().eq('group_id', id).eq('user_id', uid);
    router.push('/community');
  }

  return (
    <main className="shell">
      <Link href="/community" className="back-link"><Icon name="chevL" size={16} /> Communauté</Link>
      <section className="page-hero group-hero">
        <div className="eyebrow">Groupe d’étude</div>
        <h1>{group.name}</h1>
        {group.description && <p>{group.description}</p>}
        <div className="code-row"><span className="muted">Code d’invitation</span><code className="code-chip">{group.join_code}</code>
          <button className="btn secondary small" onClick={copyCode}><Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? 'Copié' : 'Copier'}</button>
          <button className="btn secondary small" onClick={leave}>{isOwner ? 'Supprimer' : 'Quitter'}</button></div>
      </section>
      <nav className="tabs" aria-label="Sections du groupe">
        {TABS.map(t => <button key={t} className={`tab${tab === t ? ' active' : ''}`} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
      {tab === 'Discussion' && <Chat gid={id} uid={uid} />}
      {tab === 'Cours partagés' && <Shared gid={id} />}
      {tab === 'Salles en direct' && <Rooms gid={id} />}
      {tab === 'Membres' && <Members gid={id} />}
    </main>
  );
}
