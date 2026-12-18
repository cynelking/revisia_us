'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import Logo from '@/components/Logo';

const PLANS = { free: 'Gratuit', premium: 'Premium', school: 'Établissement' };
const STATUS = { open: 'Ouvert', in_progress: 'En cours', closed: 'Clos' };
const STATS = [
  ['users', 'Utilisateurs'], ['premium', 'Premium'], ['school', 'Établissements'], ['courses', 'Cours importés'],
  ['attempts', 'Quiz et tests'], ['ai_30d', 'Appels IA (30 j)'], ['open_tickets', 'Tickets ouverts'], ['revenue_xof', 'Revenus (XOF)']
];
const fmt = d => new Date(d).toLocaleDateString('fr-FR');

export default function AdminPage() {
  const session = useSession();
  const uid = session?.user?.id;
  const [allowed, setAllowed] = useState(null);
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState({});
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [announcementKind, setAnnouncementKind] = useState('info');
  const [publishing, setPublishing] = useState(false);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async (q = '') => {
    const sb = getSupabase();
    const s = await sb.rpc('admin_stats');
    if (s.error) { setAllowed(false); return; }
    setAllowed(true);
    setStats(s.data || {});
    const [u, t, a] = await Promise.all([sb.rpc('admin_users', { p_search: q, p_limit: 100 }), sb.rpc('admin_tickets'), sb.rpc('admin_announcements')]);
    if (u.error || t.error || a.error) setMsg((u.error || t.error || a.error).message);
    setUsers(u.data || []);
    setTickets(t.data || []);
    setAnnouncements(a.data || []);
  }, []);

  useEffect(() => { if (uid) load(); }, [uid, load]);

  async function changePlan(id, plan) {
    const { error } = await getSupabase().rpc('admin_set_plan', { p_user: id, p_plan: plan, p_days: 30 });
    if (error) return setMsg(error.message);
    setUsers(users.map(u => (u.id === id ? { ...u, plan } : u)));
    setMsg(plan === 'free' ? 'Utilisateur repassé en Gratuit.' : 'Offre activée pour 30 jours.');
  }

  async function publishAnnouncement(event) {
    event.preventDefault();
    setPublishing(true);
    const { error } = await getSupabase().rpc('admin_publish_announcement', { p_title: announcementTitle.trim(), p_message: announcementMessage.trim(), p_kind: announcementKind });
    setPublishing(false);
    if (error) return setMsg(error.message);
    setAnnouncementTitle(''); setAnnouncementMessage(''); setMsg('Annonce publiée : elle est maintenant visible par tous les utilisateurs connectés.');
    load(search.trim());
  }

  async function toggleAnnouncement(id, active) {
    const { error } = await getSupabase().rpc('admin_toggle_announcement', { p_id: id, p_active: active });
    if (error) return setMsg(error.message);
    setAnnouncements(old => old.map(item => item.id === id ? { ...item, is_active: active } : item));
    setMsg(active ? 'Annonce réactivée.' : 'Annonce masquée pour les utilisateurs.');
  }

  async function changeTicket(id, status) {
    const { error } = await getSupabase().rpc('admin_set_ticket', { p_id: id, p_status: status });
    if (error) return setMsg(error.message);
    setTickets(tickets.map(t => (t.id === id ? { ...t, status } : t)));
  }

  if (session === undefined || (session && allowed === null)) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour continuer.</p><Link className="btn" href="/">Connexion</Link></main>;
  if (!allowed) {
    return (
      <main className="shell">
        <section className="surface panel">
          <h2>Accès réservé</h2>
          <p className="muted">Ce compte n’est pas administrateur, ou le fichier supabase/admin.sql n’a pas encore été exécuté.</p>
          <Link className="btn" href="/">Retour</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/" className="brand" aria-label="RévisIA, accueil"><Logo height={36} /></Link>
        <div className="top-actions"><span className="plan-pill">Administration</span></div>
      </header>
      <h1>Administration</h1>
      <nav className="tabs" aria-label="Sections d’administration">
        {[['overview', 'Aperçu'], ['users', 'Utilisateurs'], ['tickets', `Tickets (${stats.open_tickets || 0})`], ['announcements', 'Annonces']].map(([id, label]) => (
          <button key={id} className={`tab${tab === id ? ' active' : ''}`} onClick={() => { setTab(id); setMsg(''); }}>{label}</button>
        ))}
      </nav>
      <p><Link href="/admin/parrainage" className="btn secondary small">Parrainage : gérer les retraits</Link></p>
      {msg && <p className="notice success" role="status">{msg}</p>}

      {tab === 'overview' && (
        <div className="metric-grid">
          {STATS.map(([key, label]) => (
            <article className="surface metric" key={key}><span>{label}</span><strong>{Number(stats[key] || 0).toLocaleString('fr-FR')}</strong></article>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <section className="surface panel">
          <form className="admin-search" onSubmit={e => { e.preventDefault(); load(search.trim()); }}>
            <input className="input" type="search" placeholder="Rechercher par e-mail ou nom" value={search} onChange={e => setSearch(e.target.value)} />
            <button className="btn">Chercher</button>
          </form>
          {users.map(u => (
            <div className="admin-row" key={u.id}>
              <div>
                <strong>{u.display_name || u.email}</strong>
                <small className="muted">{u.email} · {u.course_count} cours · inscrit le {fmt(u.created_at)}{u.is_admin ? ' · admin' : ''}</small>
              </div>
              <select className="input" value={u.plan || 'free'} onChange={e => changePlan(u.id, e.target.value)} aria-label={`Offre de ${u.email}`}>
                {Object.entries(PLANS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          ))}
          {!users.length && <p className="muted">Aucun utilisateur trouvé.</p>}
        </section>
      )}

      {tab === 'announcements' && (
        <section className="admin-announcements">
          <form className="surface panel announcement-form" onSubmit={publishAnnouncement}>
            <div><span className="eyebrow">Communication globale</span><h2>Envoyer une annonce</h2><p className="muted">Le message sera affiché dans l’espace de tous les utilisateurs connectés.</p></div>
            <label className="field"><span>Titre de l’annonce</span><input className="input" maxLength={120} required minLength={3} value={announcementTitle} onChange={e => setAnnouncementTitle(e.target.value)} placeholder="Ex. Nouvelle fonctionnalité disponible" /></label>
            <label className="field"><span>Message</span><textarea className="input textarea" rows={4} maxLength={2000} required minLength={3} value={announcementMessage} onChange={e => setAnnouncementMessage(e.target.value)} placeholder="Rédigez votre message pour les utilisateurs…" /></label>
            <label className="field"><span>Type d’annonce</span><select className="input" value={announcementKind} onChange={e => setAnnouncementKind(e.target.value)}><option value="info">Information</option><option value="success">Bonne nouvelle</option><option value="warning">Avertissement</option><option value="urgent">Important</option></select></label>
            <button className="btn" disabled={publishing}>{publishing ? 'Publication…' : 'Publier pour tous les utilisateurs'}</button>
          </form>
          <section className="surface panel"><div className="section-head"><div><h2>Annonces publiées</h2><p>Gérez les annonces visibles dans l’application.</p></div></div>
            {announcements.map(a => <article className="admin-row announcement-admin-row" key={a.id}><div><strong>{a.title}</strong><small className="muted">{fmt(a.created_at)} · {a.kind} · {a.is_active ? 'Visible' : 'Masquée'}</small><p>{a.message}</p></div><button className={`btn small ${a.is_active ? 'secondary' : ''}`} onClick={() => toggleAnnouncement(a.id, !a.is_active)}>{a.is_active ? 'Masquer' : 'Réactiver'}</button></article>)}
            {!announcements.length && <p className="muted">Aucune annonce pour le moment.</p>}
          </section>
        </section>
      )}

      {tab === 'tickets' && (
        <section className="surface panel">
          {tickets.map(t => (
            <div className="admin-row" key={t.id}>
              <div>
                <strong>{t.subject}</strong>
                <small className="muted">{t.email} · {fmt(t.created_at)}</small>
                <p>{t.message}</p>
              </div>
              <select className="input" value={t.status} onChange={e => changeTicket(t.id, e.target.value)} aria-label="Statut du ticket">
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          ))}
          {!tickets.length && <p className="muted">Aucun ticket.</p>}
        </section>
      )}
    </main>
  );
}
