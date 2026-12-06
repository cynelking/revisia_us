'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { FEATURES } from '@/lib/features';
import { PLANS, PRICES, LIMITS } from '@/lib/plans';
import { useSession } from '@/lib/useSession';
import { useAccess } from '@/lib/useAccess';
import PageHeader from '@/components/PageHeader';

const CATEGORIES = ['Toutes', ...new Set(FEATURES.map(item => item.category))];

const OFFERS = [
  { id: 'free', price: 'Gratuit', intro: 'Pour découvrir RévisIA.', items: [`${LIMITS.imports.free} imports de cours par mois`, 'Résumé par parties et mini-questionnaires', 'Questions-réponses et flashcards', 'Révision espacée', 'Notes, devoirs, planning et minuteur'] },
  { id: 'premium', price: `${PRICES.premium.toLocaleString('fr-FR')} FCFA`, per: '/ 30 jours', intro: 'Tout RévisIA, pour réviser sans limite d’outils.', featured: true, items: [`Jusqu’à ${LIMITS.imports.premium} imports par mois`, 'Quiz et tests', 'Professeur IA et résolution d’exercice', 'Export des cours'] },
  { id: 'school', price: `${PRICES.school.toLocaleString('fr-FR')} FCFA`, per: '/ 30 jours', intro: 'Pour écoles, centres et organismes.', items: ['Tout Premium', 'Outils de classe (en développement)', 'Suivi collectif des apprenants (en développement)'] }
];

// Offres : trois formules et le détail des fonctionnalités (ancienne page « Fonctionnalités », fusionnée).
export default function PricingPage() {
  const session = useSession();
  const { plan } = useAccess();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const visible = useMemo(() => FEATURES.filter(f => (category === 'Toutes' || f.category === category) && `${f.name} ${f.description}`.toLowerCase().includes(search.toLowerCase())), [category, search]);

  async function checkout(target) {
    if (!session?.access_token) { setMessage('Connectez-vous avant de payer.'); return; }
    setBusy(target); setMessage('Création de la session de paiement…');
    try {
      const response = await fetch('/api/payments/create', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ kind: 'subscription', plan: target }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Paiement indisponible.');
      window.location.assign(data.checkoutUrl);
    } catch (error) { setMessage(error.message); setBusy(''); }
  }

  return (
    <main className="shell">
      <PageHeader title="Offres" subtitle="Choisissez votre niveau d’accès. Aucun achat à l’unité." />
      <div className="pricing-grid">
        {OFFERS.map(offer => (
          <article key={offer.id} className={`pricing-card surface${offer.featured ? ' featured' : ''}`}>
            <span className="eyebrow">{PLANS[offer.id]}</span>
            <h2>{offer.price} {offer.per && <small>{offer.per}</small>}</h2>
            <p className="muted">{offer.intro}</p>
            <ul>{offer.items.map(item => <li key={item}>{item}</li>)}</ul>
            {offer.id === 'free'
              ? <span className="plan-tag">{plan === 'free' ? 'Votre formule' : 'Incluse'}</span>
              : <button className="btn full" disabled={busy === offer.id || plan === offer.id} onClick={() => checkout(offer.id)}>{plan === offer.id ? 'Votre formule' : busy === offer.id ? 'Préparation…' : `Payer ${offer.price}`}</button>}
          </article>
        ))}
      </div>
      {message && <p className="notice" role="status">{message}</p>}
      <p className="muted small-note">Paiement traité par AlphaPay (Mobile Money). Les droits sont activés après confirmation du paiement.</p>

      <h2 className="section-title">Détail des fonctionnalités</h2>
      <div className="feature-tools">
        <input className="input" placeholder="Rechercher une fonctionnalité…" value={search} onChange={e => setSearch(e.target.value)} />
        <select className="input" value={category} onChange={e => setCategory(e.target.value)} aria-label="Catégorie">{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
      </div>
      <div className="surface panel feature-list">
        {visible.map(f => (
          <div className="feature-row" key={f.id}>
            <div><strong>{f.name}</strong><small className="muted">{f.category} · {f.description}</small></div>
            <span className={`plan-tag ${f.plan}`}>{PLANS[f.plan]}</span>
            <span className={f.available ? 'status ok' : 'status soon'}>{f.available ? 'Disponible' : 'En développement'}</span>
          </div>
        ))}
        {!visible.length && <p className="muted">Aucune fonctionnalité trouvée.</p>}
      </div>
      <p className="muted small-note">« Disponible » : présente dans cette version. « En développement » : planifiée, même si votre formule la prévoit.</p>
      {!session && <Link className="btn" href="/">Connexion</Link>}
    </main>
  );
}
