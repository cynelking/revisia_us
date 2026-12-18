'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { fcfa } from '@/lib/referral';

const STATUS = { requested: 'À payer', paid: 'Payé', rejected: 'Refusé' };
const day = d => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');

export default function AdminReferralPage() {
  const session = useSession();
  const uid = session?.user?.id;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const { data: result, error: rpcError } = await getSupabase().rpc('admin_referral_payouts');
    if (rpcError) setError(/forbidden/.test(rpcError.message) ? 'Accès réservé aux administrateurs.' : rpcError.message);
    else { setError(''); setData(result); }
  }, []);
  useEffect(() => { if (uid) load(); }, [uid, load]);

  async function decide(id, status) {
    let note = null;
    if (status === 'rejected') { note = window.prompt('Motif du refus (visible par le parrain) :') || null; }
    else if (!window.confirm('Confirmez-vous avoir envoyé le paiement ?')) return;
    const { error: rpcError } = await getSupabase().rpc('admin_set_referral_payout', { p_id: id, p_status: status, p_note: note });
    setMessage(rpcError ? rpcError.message : 'Mise à jour enregistrée.');
    load();
  }

  if (session === undefined) return <div className="loading">Chargement…</div>;
  if (!session) return <main className="shell"><PageHeader title="Parrainage" /><Link href="/" className="btn">Se connecter</Link></main>;

  const s = data?.stats || {};
  return (
    <main className="shell">
      <PageHeader title="Parrainage — retraits" subtitle="Demandes de retrait des parrains." actions={<Link href="/admin" className="btn secondary small">Retour à l’administration</Link>} />
      {error && <p className="notice" role="alert">{error}</p>}
      {message && <p className="notice success" role="status">{message}</p>}
      {data && (
        <>
          <section className="referral-stats">
            <div className="metric"><span>Filleuls</span><strong>{s.referrals}</strong></div>
            <div className="metric"><span>Filleuls payants</span><strong>{s.paying}</strong></div>
            <div className="metric"><span>Commissions générées</span><strong>{fcfa(s.commissions)}</strong></div>
            <div className="metric highlight"><span>À payer</span><strong>{fcfa(s.to_pay)}</strong></div>
          </section>
          <section className="surface panel">
            <div className="table-wrap"><table className="referral-table">
              <thead><tr><th>Date</th><th>Parrain</th><th>Montant</th><th>Mobile money</th><th>Statut</th><th /></tr></thead>
              <tbody>
                {data.payouts.length === 0 && <tr><td colSpan={6} className="muted">Aucune demande pour l’instant.</td></tr>}
                {data.payouts.map(p => (
                  <tr key={p.id}>
                    <td>{day(p.created_at)}</td>
                    <td>{p.display_name || '—'}<br /><small className="muted">{p.email}</small></td>
                    <td><b>{fcfa(p.amount)}</b></td>
                    <td>{p.operator}<br /><small>{p.phone}</small></td>
                    <td><span className={`pill ${p.status}`}>{STATUS[p.status]}</span>{p.note && <><br /><small className="muted">{p.note}</small></>}</td>
                    <td>{p.status === 'requested' && <div className="row-actions"><button className="btn small" onClick={() => decide(p.id, 'paid')}>Marquer payé</button><button className="btn secondary small" onClick={() => decide(p.id, 'rejected')}>Refuser</button></div>}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </section>
        </>
      )}
    </main>
  );
}
