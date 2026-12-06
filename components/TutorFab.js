'use client';

import { useEffect, useState } from 'react';
import CourseTutor from '@/components/CourseTutor';

// Bouton flottant en bas à gauche : le professeur IA reste à portée pendant la lecture du cours.
export default function TutorFab({ courseId, token }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button type="button" className="btn tutor-fab" onClick={() => setOpen(true)} aria-label="Ouvrir le professeur IA">✦ Demander au prof IA</button>
      {open && (
        <div className="sheet-backdrop" onClick={e => e.target === e.currentTarget && setOpen(false)}>
          <div className="sheet" role="dialog" aria-label="Professeur IA">
            <div className="sheet-head"><b>Professeur IA</b><button type="button" className="btn secondary small" onClick={() => setOpen(false)}>Fermer</button></div>
            <CourseTutor courseId={courseId} token={token} />
          </div>
        </div>
      )}
    </>
  );
}
