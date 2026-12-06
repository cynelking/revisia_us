'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

// Salle de révision en direct : l'hôte pilote les cartes, tous les participants les voient en même temps.
// L'état est enregistré en base (pour les retardataires) et diffusé via Supabase Realtime (broadcast + presence).
export default function LiveRoomPage() {
  const { code } = useParams();
  const session = useSession();
  const uid = session?.user?.id;
  const name = session?.user?.user_metadata?.full_name || (session?.user?.email || '').split('@')[0] || 'Apprenant';

  const [room, setRoom] = useState(undefined);
  const [state, setState] = useState({ index: 0, revealed: false, status: 'open' });
  const [people, setPeople] = useState([]);
  const [votes, setVotes] = useState({});
  const [copied, setCopied] = useState(false);
  const [online, setOnline] = useState(false);
  const channel = useRef(null);
  const isHost = Boolean(room && uid && room.host_id === uid);

  const fetchRoom = useCallback(async () => {
    const { data } = await getSupabase().rpc('room_by_code', { room_code: code });
    const r = data?.[0] || null;
    setRoom(prev => (prev && r ? prev : r));
    if (r) setState({ index: r.card_index, revealed: r.revealed, status: r.status });
    return r;
  }, [code]);

  useEffect(() => { if (uid) fetchRoom(); }, [uid, fetchRoom]);

  useEffect(() => {
    if (!room || !uid) return undefined;
    const sb = getSupabase();
    const ch = sb.channel(`room:${room.code}`, { config: { broadcast: { self: true }, presence: { key: uid } } });
    ch.on('broadcast', { event: 'state' }, ({ payload }) => setState(s => ({ ...s, ...payload })));
    ch.on('broadcast', { event: 'vote' }, ({ payload }) => setVotes(v => ({ ...v, [payload.index]: { ...(v[payload.index] || {}), [payload.uid]: { name: payload.name, know: payload.know } } })));
    ch.on('presence', { event: 'sync' }, () => {
      const present = ch.presenceState();
      setPeople(Object.entries(present).map(([key, metas]) => ({ uid: key, name: metas[0]?.name || 'Apprenant', host: Boolean(metas[0]?.host) })));
    });
    ch.subscribe(async status => {
      setOnline(status === 'SUBSCRIBED');
      if (status === 'SUBSCRIBED') await ch.track({ name, host: room.host_id === uid });
    });
    channel.current = ch;
    // Filet de sécurité : resynchronisation périodique si un message est manqué.
    const poll = isHost ? null : setInterval(fetchRoom, 10000);
    return () => { if (poll) clearInterval(poll); sb.removeChannel(ch); channel.current = null; };
  }, [room?.code, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  async function drive(patch) {
    if (!isHost) return;
    const next = { ...state, ...patch };
    setState(next);
    await getSupabase().from('live_rooms').update({ card_index: next.index, revealed: next.revealed, status: next.status }).eq('id', room.id);
    channel.current?.send({ type: 'broadcast', event: 'state', payload: next });
  }

  function vote(know) {
    channel.current?.send({ type: 'broadcast', event: 'vote', payload: { index: state.index, uid, name, know } });
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(`${window.location.origin}/live/${room.code}`); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {}
  }

  const card = room?.deck?.[state.index];
  const cardVotes = votes[state.index] || {};
  const tally = useMemo(() => {
    const list = Object.values(cardVotes);
    return { know: list.filter(v => v.know).length, review: list.filter(v => !v.know).length };
  }, [cardVotes]);
  const mine = cardVotes[uid];

  if (session === undefined || (session && room === undefined)) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><p>Connectez-vous pour rejoindre cette salle.</p><Link className="btn" href="/">Connexion</Link></main>;
  if (!room) return <main className="shell"><Link href="/community" className="back-link"><Icon name="chevL" size={16} /> Communauté</Link><p>Salle introuvable. Vérifiez le code.</p></main>;

  const total = room.deck.length;
  const ended = state.status === 'ended';

  return (
    <main className="shell live-shell">
      <Link href={room ? '/community' : '/'} className="back-link"><Icon name="chevL" size={16} /> Communauté</Link>
      <header className="live-head">
        <div>
          <div className="eyebrow">{isHost ? 'Vous animez cette salle' : `Animée par ${room.host_name}`}</div>
          <h1>{room.title}</h1>
        </div>
        <div className="live-meta">
          <span className={`plan-pill live-pill${online ? '' : ' off'}`}>{online ? 'En direct' : 'Connexion…'}</span>
          <button className="btn secondary small" onClick={copyLink}><Icon name={copied ? 'check' : 'link'} size={16} /> {copied ? 'Lien copié' : `Code ${room.code}`}</button>
        </div>
      </header>

      <div className="live-layout">
        <section>
          {ended ? (
            <div className="surface panel empty-state"><span className="upload-icon"><Icon name="check" size={24} /></span><h2>Séance terminée</h2><p className="muted">{total} cartes revues avec {people.length || 1} participant{people.length > 1 ? 's' : ''}.</p><Link className="btn" href="/community">Retour</Link></div>
          ) : (
            <>
              <div className="surface flashcard live-card" aria-live="polite">
                <span className="flash-label">Carte {state.index + 1} / {total} · {state.revealed ? 'Réponse' : 'Question'}</span>
                {state.revealed ? card?.back : card?.front}
              </div>
              {state.revealed && (
                <div className="surface panel live-vote">
                  <div className="live-tally"><span><b>{tally.know}</b> savaient</span><span><b>{tally.review}</b> à revoir</span></div>
                  <div className="form-actions row">
                    <button className={`btn${mine?.know === true ? '' : ' secondary'}`} onClick={() => vote(true)}><Icon name="check" size={16} /> Je savais</button>
                    <button className={`btn${mine?.know === false ? '' : ' secondary'}`} onClick={() => vote(false)}>À revoir</button>
                  </div>
                </div>
              )}
              {isHost ? (
                <div className="flash-actions live-controls">
                  <button className="btn secondary" disabled={state.index === 0} onClick={() => drive({ index: state.index - 1, revealed: false })}><Icon name="chevL" size={16} /> Précédente</button>
                  <button className="btn" onClick={() => drive({ revealed: !state.revealed })}>{state.revealed ? 'Masquer' : 'Révéler la réponse'}</button>
                  {state.index < total - 1
                    ? <button className="btn secondary" onClick={() => drive({ index: state.index + 1, revealed: false })}>Suivante <Icon name="chevR" size={16} /></button>
                    : <button className="btn secondary" onClick={() => drive({ status: 'ended' })}>Terminer</button>}
                </div>
              ) : <p className="muted live-hint">L’animateur contrôle l’affichage des cartes.</p>}
            </>
          )}
        </section>

        <aside className="surface panel live-people">
          <h2>{people.length} présent{people.length > 1 ? 's' : ''}</h2>
          {people.map(p => <div className="task-row" key={p.uid}><span className="avatar-sm">{(p.name[0] || 'A').toUpperCase()}</span><strong>{p.name}</strong>{p.host && <small className="muted">Animateur</small>}</div>)}
          {isHost && !ended && <button className="btn secondary small full" onClick={() => drive({ status: 'ended' })}>Clore la salle</button>}
        </aside>
      </div>
    </main>
  );
}
