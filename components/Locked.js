import Link from 'next/link';
import Icon from '@/components/Icon';

// Panneau affiché à la place d’une fonction réservée à Premium.
export default function Locked({ message }) {
  return (
    <section className="surface panel locked">
      <span className="locked-icon"><Icon name="lock" size={22} /></span>
      <h2>Réservé à Premium</h2>
      <p className="muted">{message}</p>
      <Link className="btn" href="/pricing">Voir les offres</Link>
    </section>
  );
}
