'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/lib/useSession';
import PageHeader from '@/components/PageHeader';

const TITLES = { checking: 'Vérification du paiement', pending: 'Vérification du paiement', paid: 'Paiement confirmé', failed: 'Paiement non abouti', error: 'Vérification impossible' };
const TEXTS = {
  paid: 'Votre offre est activée.',
  failed: 'La transaction a échoué. Vous pouvez recommencer depuis les offres.',
  error: 'Impossible de vérifier ce paiement. Réessayez dans un instant.',
  pending: 'Nous attendons la confirmation sécurisée d’AlphaPay.',
  checking: 'Nous attendons la confirmation sécurisée d’AlphaPay.'
};

export default function PaymentReturnPage() {
  const session = useSession();
  const [orderId, setOrderId] = useState(null);
  const [state, setState] = useState('checking');
  const [order, setOrder] = useState(null);

  useEffect(() => { setOrderId(new URLSearchParams(window.location.search).get('order')); }, []);

  useEffect(() => {
    if (!session?.access_token || !orderId) return undefined;
    let active = true;
    const check = async () => {
      try {
        const res = await fetch(`/api/payments/status?order=${encodeURIComponent(orderId)}`, { headers: { authorization: `Bearer ${session.access_token}` } });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error);
        if (!active) return;
        setOrder(payload.order);
        setState(['paid', 'failed'].includes(payload.order.status) ? payload.order.status : 'pending');
      } catch { if (active) setState('error'); }
    };
    check();
    const timer = window.setInterval(check, 4000);
    return () => { active = false; window.clearInterval(timer); };
  }, [session?.access_token, orderId]);

  return (
    <main className="shell">
      <PageHeader title={TITLES[state]} subtitle={TEXTS[state]} />
      {order && <p className="muted">Commande {order.id} · {order.amount} FCFA · {order.status}</p>}
      <div className="form-actions row">
        <Link className="btn" href="/">Accueil</Link>
        <Link className="btn secondary" href="/pricing">Retour aux offres</Link>
      </div>
    </main>
  );
}
