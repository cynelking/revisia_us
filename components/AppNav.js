'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { useDesktop } from '@/lib/useDesktop';
import { PLANS, planOf } from '@/lib/plans';
import Icon from '@/components/Icon';

// Cinq destinations, une seule navigation rendue à la fois :
// barre latérale sur ordinateur (hors cours, où le plan du cours la remplace), barre d’onglets sur mobile.
const DESTINATIONS = [
  ['/', 'Accueil', 'home'],
  ['/review', 'Réviser', 'review'],
  ['/organize', 'Organiser', 'organize'],
  ['/pricing', 'Offres', 'offers'],
  ['/profile', 'Compte', 'account']
];

export default function AppNav() {
  const session = useSession();
  const desktop = useDesktop();
  const path = usePathname() || '/';
  const uid = session?.user?.id;
  const inCourse = path.startsWith('/course/');
  const [profile, setProfile] = useState(null);
  const [due, setDue] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [install, setInstall] = useState(null);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    if (!uid) { setProfile(null); return; }
    getSupabase().from('profiles').select('display_name,plan,subscription_status,subscription_ends_at,is_admin').eq('id', uid).maybeSingle().then(({ data }) => setProfile(data));
  }, [uid]);

  useEffect(() => {
    if (!uid) { setDue(0); return; }
    getSupabase().from('card_reviews').select('card_index', { count: 'exact', head: true }).lte('due', new Date().toISOString()).then(({ count }) => setDue(count || 0));
  }, [uid, path]);

  useEffect(() => { setCollapsed(localStorage.getItem('sidebar-collapsed') === '1'); }, []);

  useEffect(() => {
    const body = document.body.classList;
    body.toggle('has-sidebar', !!uid && desktop && !inCourse);
    body.toggle('sidebar-collapsed', collapsed);
    body.toggle('has-tabbar', !!uid && !desktop);
    return () => body.remove('has-sidebar', 'sidebar-collapsed', 'has-tabbar');
  }, [uid, desktop, inCourse, collapsed]);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (standalone || localStorage.getItem('install-dismissed')) return undefined;
    const onPrompt = event => { event.preventDefault(); setInstall(event); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) setIosHint(true);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  function dismiss() { localStorage.setItem('install-dismissed', '1'); setInstall(null); setIosHint(false); }
  async function installApp() { install.prompt(); await install.userChoice; dismiss(); }
  function toggle() { const next = !collapsed; setCollapsed(next); localStorage.setItem('sidebar-collapsed', next ? '1' : '0'); }

  if (!uid) return null;
  const items = profile?.is_admin ? [...DESTINATIONS, ['/admin', 'Admin', 'admin']] : DESTINATIONS;
  const active = href => (href === '/' ? path === '/' || inCourse : path === href || path.startsWith(`${href}/`));
  const badge = href => (href === '/review' && due > 0 ? <i className="nav-badge">{due > 99 ? '99+' : due}</i> : null);
  const name = profile?.display_name || session.user.user_metadata?.full_name || (session.user.email || '').split('@')[0];

  return (
    <>
      {desktop && !inCourse && (
        <aside className="app-sidebar" aria-label="Navigation">
          <Link href="/" className="side-brand"><span className="brand-mark">R</span><b>RévisIA</b></Link>
          <nav className="side-nav">
            {items.map(([href, label, icon]) => (
              <Link key={href} href={href} title={label} className={`side-item${active(href) ? ' active' : ''}`}>
                <span className="side-icon"><Icon name={icon} />{badge(href)}</span><span className="side-label">{label}</span>
              </Link>
            ))}
          </nav>
          <div className="side-bottom">
            <div className="side-user">
              <Link href="/profile" className="side-avatar" aria-label="Mon compte">{(name[0] || 'R').toUpperCase()}</Link>
              <div className="side-who"><b>{name}</b><small>{PLANS[planOf(profile)]}</small></div>
              <button type="button" className="side-btn side-out" onClick={() => getSupabase().auth.signOut()} aria-label="Se déconnecter" title="Se déconnecter"><Icon name="logout" size={18} /></button>
            </div>
            <button type="button" className="side-btn side-collapse" onClick={toggle} aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}><Icon name={collapsed ? 'expand' : 'collapse'} size={18} /></button>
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

      {!desktop && (
        <nav className="tabbar" aria-label="Navigation">
          {items.map(([href, label, icon]) => (
            <Link key={href} href={href} onClick={() => navigator.vibrate?.(8)} className={active(href) ? 'active' : ''}>
              <span className="tab-icon"><Icon name={icon} size={22} />{badge(href)}</span>{label}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
