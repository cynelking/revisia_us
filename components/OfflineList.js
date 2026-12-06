'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { listOffline } from '@/lib/offline';

// Cours téléchargés pour une lecture sans connexion.
export default function OfflineList() {
  const [items, setItems] = useState([]);
  useEffect(() => { listOffline().then(setItems).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <>
      <div className="section-head"><div><h2>Disponibles hors ligne</h2><p>Ces cours restent lisibles sans connexion.</p></div></div>
      <div className="course-grid">
        {items.map(c => (
          <Link key={c.id} href={`/course/${c.id}`} className="course-card">
            <span className="course-icon"><Icon name="download" size={22} /></span>
            <strong>{c.title}</strong>
          </Link>
        ))}
      </div>
    </>
  );
}
