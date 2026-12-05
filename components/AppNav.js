'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

const ITEMS = [['/', 'Cours', '▤'], ['/review', 'Réviser', '◈'], ['/workspace', 'Espace', '▦'], ['/profile', 'Profil', '◉']];

// Barre d’onglets façon application mobile (visible sous 850 px) + invitation à installer la PWA.
export default function AppNav() {
  const session = useSession();
  const path = usePathname() || '/';
  const uid = session?.user?.id;
  const [admin, setAdmin] = useState(false);
  const [install, setInstall] = useState(null);
  const [iosHint, setIosHint] = useState(false);
  const [due, setDue] = useState(0);

  useEffect(() => {
    if (!uid) { setAdmin(false); return; }
    getSupabase().from('profiles').select('is_admin').eq('id', uid).maybeSingle().then(({ data }) => setAdmin(!!data?.is_admin));
  }, [uid]);

  useEffect(() => {
    if (!uid) { setDue(0); return; }
    getSupabase().from('card_reviews').select('card_index', { count: 'exact', head: true }).lte('due', new Date().toISOString()).then(({ count }) => setDue(count || 0));
  }, [uid, path]);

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

  if (!uid) return null;
  const items = admin ? [...ITEMS, ['/admin', 'Admin', '⚙']] : ITEMS;
  return (
    <>
      {(install || iosHint) && (
        <div className="install-bar" role="status">
          <span>{install ? 'Installe RévisIA comme une application.' : 'Pour installer : Partager, puis « Sur l’écran d’accueil ».'}</span>
          {install && <button className="btn small" onClick={installApp}>Installer</button>}
          <button className="btn secondary small" onClick={dismiss} aria-label="Fermer">✕</button>
        </div>
      )}
      <nav className="app-nav" aria-label="Navigation principale">
        {items.map(([href, label, icon]) => (
          <Link key={href} href={href} onClick={() => navigator.vibrate?.(8)} className={path === href || (href !== '/' && path.startsWith(href)) ? 'active' : ''}>
            <span aria-hidden="true">{icon}{href === '/review' && due > 0 && <i className="nav-badge">{due > 99 ? '99+' : due}</i>}</span>{label}
          </Link>
        ))}
      </nav>
    </>
  );
}
