'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import Icon from '@/components/Icon';
import Logo from '@/components/Logo';

// 5 destinations, un seul vocabulaire : Accueil, Réviser, Organiser, Offres, Compte.
const MAIN = [['/', 'Accueil', 'home'], ['/review', 'Réviser', 'layers'], ['/organiser', 'Organiser', 'calendar'], ['/community', 'Communauté', 'users'], ['/pricing', 'Offres', 'sparkles']];
const ACCOUNT = ['/profile', 'Compte', 'settings'];
const PLAN = { free: 'Gratuit', premium: 'Premium', school: 'Établissement' };

// Ordinateur : barre latérale. Mobile : barre d’onglets flottante. Dans un cours, le plan du cours remplace la barre latérale.
export default function AppNav() {
  const session = useSession();
  const path = usePathname() || '/';
  const uid = session?.user?.id;
  const isCourse = /^\/course\//.test(path);
  const [admin, setAdmin] = useState(false);
  const [profile, setProfile] = useState(null);
  const [due, setDue] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [install, setInstall] = useState(null);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    if (!uid) { setAdmin(false); setProfile(null); return; }
    const sb = getSupabase();
    sb.from('profiles').select('display_name,plan').eq('id', uid).maybeSingle().then(({ data }) => setProfile(data));
    sb.from('profiles').select('is_admin').eq('id', uid).maybeSingle().then(({ data }) => setAdmin(!!data?.is_admin));
  }, [uid]);

  useEffect(() => {
    if (!uid) { setDue(0); return; }
    getSupabase().from('card_reviews').select('card_index', { count: 'exact', head: true }).lte('due', new Date().toISOString()).then(({ count }) => setDue(count || 0));
  }, [uid, path]);

  useEffect(() => { setCollapsed(localStorage.getItem('sidebar-collapsed') === '1'); }, []);
  useEffect(() => {
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    document.body.classList.toggle('has-sidebar', !!uid && !isCourse);
    return () => document.body.classList.remove('has-sidebar', 'sidebar-collapsed');
  }, [collapsed, uid, isCourse]);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (standalone || localStorage.getItem('install-dismissed')) return;
    const onPrompt = e => { e.preventDefault(); setInstall(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) setIosHint(true);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  function dismiss() { localStorage.setItem('install-dismissed', '1'); setInstall(null); setIosHint(false); }
  async function installApp() { install.prompt(); await install.userChoice; dismiss(); }
  function toggle() { const next = !collapsed; setCollapsed(next); localStorage.setItem('sidebar-collapsed', next ? '1' : '0'); }

  if (!uid) return null;
  const active = href => path === href || (href !== '/' && path.startsWith(href));
  const badge = href => (href === '/review' && due > 0 ? <i className="nav-badge">{due > 99 ? '99+' : due}</i> : null);
  const SIDE = [...MAIN, ['/parrainage', 'Parrainage', 'gift']];
  const side = admin ? [...SIDE, ['/admin', 'Administration', 'shield']] : SIDE;
  const tabs = [...MAIN, ...(admin ? [['/admin', 'Admin', 'shield']] : []), ACCOUNT];
  const name = profile?.display_name || session.user.user_metadata?.full_name || (session.user.email || '').split('@')[0];
  const plan = profile?.plan || 'free';

  return (
    <>
      {!isCourse && (
        <aside className="app-sidebar" aria-label="Navigation latérale">
          <Link href="/" className="side-brand" aria-label="RévisIA, accueil"><Logo height={34} className="logo-expanded" /><Logo variant="mark" height={34} className="logo-compact" /></Link>
          <nav className="side-nav">
            {side.map(([href, label, icon]) => (
              <Link key={href} href={href} title={label} className={`side-item${active(href) ? ' active' : ''}`}>
                <span className="side-icon"><Icon name={icon} size={20} />{badge(href)}</span><span className="side-label">{label}</span>
              </Link>
            ))}
          </nav>
          <div className="side-bottom">
            {plan === 'free' && (
              <Link href="/pricing" className="side-upsell"><b>Passer à Premium</b><small>Toutes les fonctionnalités · 1 000 FCFA / mois</small></Link>
            )}
            <Link href={ACCOUNT[0]} title={ACCOUNT[1]} className={`side-item${active(ACCOUNT[0]) ? ' active' : ''}`}>
              <span className="side-icon"><Icon name={ACCOUNT[2]} size={20} /></span><span className="side-label">{ACCOUNT[1]}</span>
            </Link>
            <div className="side-user">
              <Link href={ACCOUNT[0]} className="side-avatar" aria-label="Mon compte">{(name[0] || 'R').toUpperCase()}</Link>
              <div className="side-who"><b>{name}</b><small>{PLAN[plan] || 'Gratuit'}</small></div>
              <button type="button" className="side-out" onClick={() => getSupabase().auth.signOut()} aria-label="Se déconnecter" title="Se déconnecter"><Icon name="logout" size={18} /></button>
            </div>
            <button type="button" className="side-collapse" onClick={toggle} aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}><Icon name={collapsed ? 'chevR' : 'chevL'} size={18} /></button>
          </div>
        </aside>
      )}

      {(install || iosHint) && (
        <div className="install-bar" role="status">
          <span>{install ? 'Installe RévisIA comme une application.' : 'Pour installer : Partager, puis « Sur l’écran d’accueil ».'}</span>
          {install && <button className="btn small" onClick={installApp}>Installer</button>}
          <button className="btn secondary small" onClick={dismiss} aria-label="Fermer"><Icon name="x" size={16} /></button>
        </div>
      )}

      <nav className="app-nav" aria-label="Navigation principale">
        {tabs.map(([href, label, icon]) => (
          <Link key={href} href={href} onClick={() => navigator.vibrate?.(8)} className={active(href) ? 'active' : ''}>
            <span><Icon name={icon} size={22} />{badge(href)}</span>{label}
          </Link>
        ))}
      </nav>
    </>
  );
}
