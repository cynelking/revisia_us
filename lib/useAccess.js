'use client';

import { useEffect, useState } from 'react';
import { getSupabase } from './supabase';
import { useSession } from './useSession';
import { loadAccess } from './plans';

// Offre et droits de la personne connectée (même logique que côté serveur : lib/plans.js).
export function useAccess() {
  const session = useSession();
  const uid = session?.user?.id;
  const [access, setAccess] = useState({ plan: 'free', features: [], ready: false });
  useEffect(() => {
    if (session === undefined) return undefined;
    if (!uid) { setAccess({ plan: 'free', features: [], ready: true }); return undefined; }
    let alive = true;
    loadAccess(getSupabase(), uid).then(next => { if (alive) setAccess({ ...next, ready: true }); });
    return () => { alive = false; };
  }, [uid, session]);
  return access;
}
