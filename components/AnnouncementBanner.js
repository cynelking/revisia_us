'use client';

import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

export default function AnnouncementBanner() {
  const session = useSession();
  const [items, setItems] = useState([]);
  const [dismissed, setDismissed] = useState([]);

  useEffect(() => {
    if (!session?.user?.id) { setItems([]); return; }
    let active = true;
    getSupabase().from('announcements').select('id,title,message,kind,created_at').eq('is_active', true).order('created_at', { ascending: false }).limit(3)
      .then(({ data }) => { if (active) setItems(data || []); });
    return () => { active = false; };
  }, [session?.user?.id]);

  if (!session || !items.length) return null;
  return (
    <aside className="announcement-stack" aria-label="Annonces de RévisIA">
      {items.filter(item => !dismissed.includes(item.id)).map(item => (
        <section className={`announcement-banner announcement-${item.kind}`} key={item.id} role="status">
          <span className="announcement-symbol" aria-hidden="true">{item.kind === 'urgent' || item.kind === 'warning' ? '!' : '✦'}</span>
          <div><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleDateString('fr-FR')}</small></div>
          <button type="button" className="announcement-close" aria-label="Masquer cette annonce" onClick={() => setDismissed(old => [...old, item.id])}>×</button>
        </section>
      ))}
    </aside>
  );
}
