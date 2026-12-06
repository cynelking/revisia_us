'use client';

import { useState } from 'react';
import Icon from '@/components/Icon';

export default function Flashcards({ cards = [] }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  if (!cards.length) return <div className="surface empty">Aucune flashcard pour ce cours.</div>;
  const card = cards[index];
  const move = direction => { setFlipped(false); setIndex(current => (current + direction + cards.length) % cards.length); };
  return (
    <section>
      <div className="surface flashcard" role="button" tabIndex={0} aria-label="Retourner la carte"
        onClick={() => setFlipped(v => !v)}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setFlipped(v => !v); }}>
        <span className="flash-label">{flipped ? 'Réponse' : 'Question'}</span>
        <strong>{flipped ? card.back : card.front}</strong>
      </div>
      <div className="flash-actions">
        <button className="btn secondary" onClick={() => move(-1)}>Précédente</button>
        <span>{index + 1} / {cards.length}</span>
        <button className="btn" onClick={() => move(1)}>Suivante</button>
      </div>
      <p className="muted center">Touche la carte pour voir la réponse.</p>
    </section>
  );
}
