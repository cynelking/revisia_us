'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { BADGES, CHALLENGES, levelOf, xpOf } from '@/lib/progress';

const TABS = [['groups', 'Groupes', 'users'], ['progress', 'Progrès', 'flame'], ['ranking', 'Classement', 'trophy']];

function Groups({ uid }) {
  const [groups, setGroups] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await getSupabase().from('study_groups').select('id,name,description,owner_id,created_at').order('created_at', { ascending: false });
    setGroups(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function create(e) {
    e.preventDefault();
    if (name.trim().length < 2) return;
    setBusy(true); setMessage('');
    const { error } = await getSupabase().from('study_groups').insert({ name: name.trim(), description: description.trim(), owner_id: uid });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setName(''); setDescription(''); load();
  }
  async function join(e) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true); setMessage('');
    const { error } = await getSupabase().rpc('join_group', { code });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setCode(''); load();
  }

  return (
    <>
      {message && <p className="notice" role="alert">{message}</p>}
      <div className="split-forms">
        <form className="surface panel" onSubmit={create}>
          <h2>Créer un groupe</h2>
          <div className="field"><label htmlFor="g-name">Nom du groupe</label><input id="g-name" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Ex. Terminale D — Maths" maxLength={120} required /></div>
          <div className="field"><label htmlFor="g-desc">Description</label><input id="g-desc" className="input" value={description} onChange={e => setDescription(e.target.value)} placeholder="Objectif du groupe (facultatif)" maxLength={240} /></div>
          <button className="btn" disabled={busy}><Icon name="plus" size={16} /> Créer le groupe</button>
        </form>
        <form className="surface panel" onSubmit={join}>
          <h2>Rejoindre un groupe</h2>
          <div className="field"><label htmlFor="g-code">Code du groupe</label><input id="g-code" className="input code-input" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="A1B2C3D4" maxLength={12} required /></div>
          <p className="muted small-note">Demandez le code à un membre du groupe.</p>
          <button className="btn secondary" disabled={busy}>Rejoindre</button>
        </form>
      </div>
      <div className="section-head"><h2>Mes groupes</h2></div>
      {groups === null ? <p className="muted">Chargement…</p> : groups.length === 0 ? (
        <div className="surface empty-state"><span className="upload-icon"><Icon name="users" size={24} /></span><p>Aucun groupe pour l’instant. Créez-en un ou rejoignez celui d’un ami.</p></div>
      ) : (
        <div className="course-grid">
          {groups.map(g => (
            <Link key={g.id} href={`/groups/${g.id}`} className="course-card">
              <span className="course-icon"><Icon name="users" size={22} /></span>
              <strong>{g.name}{g.description && <small className="muted block">{g.description}</small>}</strong>
              {g.owner_id === uid && <span className="plan-pill">Admin</span>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function Progress({ stats }) {
  if (!stats) return <p className="muted">Chargement…</p>;
  const xp = xpOf(stats);
  const lv = levelOf(xp);
  return (
    <>
      <section className="surface panel level-card">
        <div className="level-badge" aria-hidden="true">{lv.level}</div>
        <div className="level-body">
          <strong>Niveau {lv.level} · {lv.name}</strong>
          <span className="muted">{xp} XP · encore {Math.max(0, lv.next - xp)} XP pour le niveau {lv.level + 1}</span>
          <div className="progress"><i style={{ width: `${lv.pct}%` }} /></div>
        </div>
      </section>
      <div className="metric-grid">
        <div className="surface metric"><span>Série en cours</span><strong>{stats.streak} j</strong></div>
        <div className="surface metric"><span>Meilleure série</span><strong>{stats.best_streak} j</strong></div>
        <div className="surface metric"><span>Cartes révisées</span><strong>{stats.reviews_total}</strong></div>
        <div className="surface metric"><span>Quiz terminés</span><strong>{stats.attempts_total}</strong></div>
      </div>
      <section className="surface panel">
        <h2>Défis de la semaine</h2>
        {CHALLENGES.map(c => {
          const v = Math.min(c.value(stats), c.goal);
          return (
            <div className="prog-row" key={c.id}>
              <div><strong>{c.label}</strong><small className="muted">+{c.xp} XP bonus</small></div>
              <div className="bar"><i style={{ width: `${(v / c.goal) * 100}%` }} /></div>
              <b>{v}/{c.goal}</b>
            </div>
          );
        })}
      </section>
      <section className="surface panel">
        <h2>Badges</h2>
        <div className="badge-grid">
          {BADGES.map(b => {
            const ok = b.test(stats);
            return (
              <div key={b.id} className={`badge${ok ? '' : ' locked'}`} title={b.desc}>
                <span className="badge-icon"><Icon name={b.icon} size={22} /></span>
                <strong>{b.label}</strong><small className="muted">{b.desc}</small>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Ranking({ uid }) {
  const [board, setBoard] = useState(null);
  const [friends, setFriends] = useState([]);
  const [myCode, setMyCode] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [ok, setOk] = useState(false);

  const load = useCallback(async () => {
    const sb = getSupabase();
    const [b, f, p] = await Promise.all([sb.rpc('leaderboard'), sb.rpc('friends_list'), sb.from('profiles').select('friend_code').eq('id', uid).maybeSingle()]);
    setBoard(b.data || []); setFriends(f.data || []); setMyCode(p.data?.friend_code || '');
  }, [uid]);
  useEffect(() => { load(); }, [load]);

  async function add(e) {
    e.preventDefault();
    setMessage(''); setOk(false);
    const { data, error } = await getSupabase().rpc('friend_request', { code });
    if (error) { setMessage(error.message); return; }
    setOk(true); setMessage(data === 'accepted' ? 'Vous êtes maintenant amis.' : data === 'pending' ? 'Demande envoyée. Elle doit être acceptée.' : 'Demande déjà en cours.');
    setCode(''); load();
  }
  async function respond(id, accept) { await getSupabase().rpc('friend_respond', { request_id: id, accept }); load(); }
  async function copy() { try { await navigator.clipboard.writeText(myCode); setOk(true); setMessage('Code copié.'); } catch { setMessage(myCode); } }

  const incoming = friends.filter(f => f.status === 'pending' && f.incoming);
  const outgoing = friends.filter(f => f.status === 'pending' && !f.incoming);
  return (
    <>
      <div className="split-forms">
        <section className="surface panel">
          <h2>Mon code ami</h2>
          <p className="muted small-note">Partagez-le pour comparer vos progrès. Rien n’est visible sans acceptation.</p>
          <div className="code-row"><code className="code-chip">{myCode || '…'}</code><button className="btn secondary small" onClick={copy} disabled={!myCode}><Icon name="copy" size={16} /> Copier</button></div>
        </section>
        <form className="surface panel" onSubmit={add}>
          <h2>Ajouter un ami</h2>
          <div className="field"><label htmlFor="f-code">Code ami</label><input id="f-code" className="input code-input" value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={12} required /></div>
          <button className="btn">Envoyer la demande</button>
        </form>
      </div>
      {message && <p className={ok ? 'notice success' : 'notice'} role="status">{message}</p>}
      {incoming.length > 0 && (
        <section className="surface panel">
          <h2>Demandes reçues</h2>
          {incoming.map(f => (
            <div className="task-row" key={f.id}><strong>{f.display_name}</strong>
              <span className="row-actions"><button className="btn small" onClick={() => respond(f.id, true)}>Accepter</button><button className="btn secondary small" onClick={() => respond(f.id, false)}>Refuser</button></span>
            </div>
          ))}
        </section>
      )}
      <section className="surface panel">
        <h2>Classement entre amis</h2>
        {board === null ? <p className="muted">Chargement…</p> : board.map((r, i) => (
          <div className={`rank-row${r.is_me ? ' me' : ''}`} key={r.user_id}>
            <span className="rank-no">{i + 1}</span>
            <span className="rank-name">{r.display_name}{r.is_me && ' (vous)'}<small className="muted block">Niveau {levelOf(r.xp).level} · série {r.streak} j</small></span>
            <b>{r.xp} XP</b>
          </div>
        ))}
        {board && board.length === 1 && <p className="muted small-note">Ajoutez des amis pour lancer la compétition.</p>}
        {outgoing.length > 0 && <p className="muted small-note">En attente : {outgoing.map(f => f.display_name).join(', ')}</p>}
      </section>
    </>
  );
}

export default function CommunityPage() {
  const session = useSession();
  const [tab, setTab] = useState('groups');
  const [stats, setStats] = useState(null);
  const uid = session?.user?.id;

  useEffect(() => {
    if (!uid) return;
    getSupabase().rpc('my_stats').then(({ data }) => setStats(data || { reviews_total: 0, attempts_total: 0, reviews_week: 0, attempts_week: 0, days_week: 0, courses: 0, streak: 0, best_streak: 0 }));
  }, [uid]);

  if (session === undefined) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour accéder à la communauté.</p><Link className="btn" href="/">Connexion</Link></main>;

  return (
    <main className="shell">
      <header className="workspace-heading">
        <div className="eyebrow">Communauté</div>
        <h1>Réviser <mark className="hl">ensemble</mark></h1>
        <p className="muted">Groupes d’étude, cours partagés, salles en direct, séries et classement entre amis.</p>
      </header>
      <nav className="tabs" aria-label="Sections de la communauté">
        {TABS.map(([id, label, icon]) => <button key={id} className={`tab${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}><Icon name={icon} size={16} /> {label}</button>)}
      </nav>
      {tab === 'groups' && <Groups uid={uid} />}
      {tab === 'progress' && <Progress stats={stats} />}
      {tab === 'ranking' && <Ranking uid={uid} />}
    </main>
  );
}
