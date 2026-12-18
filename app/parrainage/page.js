'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Icon from '@/components/Icon';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { REFERRAL, fcfa } from '@/lib/referral';

const OPERATORS = ['T-Money', 'Flooz', 'MTN MoMo', 'Orange Money', 'Moov Money', 'Wave', 'Autre'];
const COMMISSION = { available: 'Disponible', requested: 'Retrait demandé', paid: 'Versé' };
const PAYOUT = { requested: 'En cours', paid: 'Payé', rejected: 'Refusé' };
const day = d => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');

export default function ReferralPage() {
  const session = useSession();
  const uid = session?.user?.id;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [operator, setOperator] = useState(OPERATORS[0]);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const { data: overview, error: rpcError } = await getSupabase().rpc('referral_overview');
    if (rpcError) {
      setError(/referral_overview/.test(rpcError.message) ? 'Le parrainage n’est pas encore activé : exécutez supabase/v3.0-parrainage.sql dans Supabase.' : rpcError.message);
    } else { setError(''); setData(overview); }
  }, []);
  useEffect(() => { if (uid) load(); }, [uid, load]);

  if (session === undefined) return <div className="loading">Chargement…</div>;
  if (!session) {
    return (
      <main className="shell">
        <PageHeader title="Parrainage" subtitle="Connectez-vous pour obtenir votre lien d’invitation." />
        <Link href="/" className="btn">Se connecter</Link>
      </main>
    );
  }

  const link = typeof window !== 'undefined' && data?.code ? `${window.location.origin}/?ref=${data.code}` : '';
  const text = `Rejoins-moi sur RévisIA : transforme tes cours en fiches, quiz et révisions grâce à l’IA. Inscris-toi avec mon lien : ${link}`;

  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: 'RévisIA', text, url: link }); return; } catch { return; } }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
  async function requestPayout(event) {
    event.preventDefault();
    setBusy(true); setMessage('');
    const { error: rpcError } = await getSupabase().rpc('request_referral_payout', { p_operator: operator, p_phone: phone.trim() });
    setBusy(false);
    if (rpcError) { setMessage(rpcError.message); return; }
    setMessage('Demande envoyée. Elle sera traitée par l’équipe RévisIA.');
    setPhone('');
    load();
  }

  return (
    <main className="shell referral-page">
      <PageHeader title="Parrainage" subtitle={`Invitez vos amis et gagnez ${REFERRAL.rate} % de leurs paiements pendant ${REFERRAL.months} mois.`} />
      {error && <p className="notice" role="alert">{error}</p>}
      {!data && !error && <div className="loading">Chargement…</div>}
      {data && (
        <>
          <section className="referral-hero">
            <div>
              <span className="referral-kicker"><Icon name="gift" size={16} /> Votre lien personnel</span>
              <h2>{REFERRAL.rate} % de chaque paiement de vos filleuls, pendant {REFERRAL.months} mois.</h2>
              <div className="referral-link">
                <code>{link || '…'}</code>
                <button type="button" className="btn small" onClick={copy}><Icon name="copy" size={16} /> {copied ? 'Copié' : 'Copier'}</button>
              </div>
              <div className="referral-actions">
                <button type="button" className="btn secondary small" onClick={share}><Icon name="share" size={16} /> Partager</button>
                <span>Code : <b className="referral-code">{data.code}</b></span>
              </div>
            </div>
          </section>

          <section className="referral-stats" aria-label="Vos statistiques">
            <div className="metric"><span>Filleuls inscrits</span><strong>{data.invited}</strong></div>
            <div className="metric"><span>Filleuls payants</span><strong>{data.paying}</strong></div>
            <div className="metric"><span>Gains totaux</span><strong>{fcfa(data.earned)}</strong></div>
            <div className="metric highlight"><span>Solde disponible</span><strong>{fcfa(data.available)}</strong></div>
          </section>

          <section className="surface panel referral-steps">
            <div className="eyebrow">Comment ça marche</div>
            <ol>
              <li><b>1. Partagez</b><span>Envoyez votre lien à vos amis, camarades ou collègues.</span></li>
              <li><b>2. Ils s’inscrivent</b><span>Leur compte est rattaché à vous automatiquement.</span></li>
              <li><b>3. Vous gagnez</b><span>{REFERRAL.rate} % de chaque paiement qu’ils font pendant {REFERRAL.months} mois, à partir de leur premier paiement.</span></li>
            </ol>
          </section>

          <section className="surface panel">
            <div className="eyebrow">Retirer mes gains</div>
            <p className="muted">Retrait par mobile money dès {fcfa(REFERRAL.minPayout)} de solde disponible. {data.requested > 0 && <>Déjà demandé : <b>{fcfa(data.requested)}</b>. </>}Déjà versé : <b>{fcfa(data.paid)}</b>.</p>
            <form className="referral-form" onSubmit={requestPayout}>
              <div className="field"><label htmlFor="op">Opérateur</label>
                <select id="op" className="input" value={operator} onChange={e => setOperator(e.target.value)}>{OPERATORS.map(o => <option key={o}>{o}</option>)}</select></div>
              <div className="field"><label htmlFor="ph">Numéro de réception</label>
                <input id="ph" className="input" inputMode="tel" placeholder="Ex. 90 00 00 00" value={phone} onChange={e => setPhone(e.target.value)} required /></div>
              <button className="btn" disabled={busy || data.available < REFERRAL.minPayout}>{busy ? 'Envoi…' : `Retirer ${fcfa(data.available)}`}</button>
            </form>
            {data.available < REFERRAL.minPayout && <small className="muted">Il vous manque {fcfa(REFERRAL.minPayout - data.available)} pour pouvoir retirer.</small>}
            {message && <p className="notice" role="status">{message}</p>}
            {data.payouts.length > 0 && (
              <div className="table-wrap"><table className="referral-table">
                <thead><tr><th>Date</th><th>Montant</th><th>Opérateur</th><th>Statut</th></tr></thead>
                <tbody>{data.payouts.map((p, i) => <tr key={i}><td>{day(p.created_at)}</td><td>{fcfa(p.amount)}</td><td>{p.operator}</td><td><span className={`pill ${p.status}`}>{PAYOUT[p.status]}</span></td></tr>)}</tbody>
              </table></div>
            )}
          </section>

          <section className="surface panel">
            <div className="eyebrow">Mes filleuls</div>
            {data.referrals.length === 0 ? <p className="muted">Aucun filleul pour l’instant. Partagez votre lien pour commencer.</p> : (
              <div className="table-wrap"><table className="referral-table">
                <thead><tr><th>Filleul</th><th>Inscrit le</th><th>1er paiement</th><th>Commissions jusqu’au</th><th>Gains</th></tr></thead>
                <tbody>{data.referrals.map((r, i) => <tr key={i}><td>{r.name}</td><td>{day(r.created_at)}</td><td>{day(r.first_paid_at)}</td><td>{day(r.expires_at)}</td><td>{fcfa(r.earned)}</td></tr>)}</tbody>
              </table></div>
            )}
          </section>

          {data.commissions.length > 0 && (
            <section className="surface panel">
              <div className="eyebrow">Historique des commissions</div>
              <div className="table-wrap"><table className="referral-table">
                <thead><tr><th>Date</th><th>Filleul</th><th>Paiement</th><th>Commission</th><th>Statut</th></tr></thead>
                <tbody>{data.commissions.map((c, i) => <tr key={i}><td>{day(c.created_at)}</td><td>{c.name}</td><td>{fcfa(c.base_amount)}</td><td><b>{fcfa(c.amount)}</b></td><td><span className={`pill ${c.status}`}>{COMMISSION[c.status]}</span></td></tr>)}</tbody>
              </table></div>
            </section>
          )}

          <p className="muted referral-rules">
            Conditions : la commission est de {REFERRAL.rate} % du montant effectivement payé par le filleul (abonnements et options), pendant {REFERRAL.months} mois à compter de son premier paiement. Les paiements échoués ou annulés ne donnent pas de commission. Le parrainage de soi-même ou de faux comptes est interdit et peut entraîner la suspension du compte et l’annulation des gains.
          </p>
        </>
      )}
    </main>
  );
}
