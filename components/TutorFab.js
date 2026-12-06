'use client';

import { useEffect, useState } from 'react';
import CourseTutor from '@/components/CourseTutor';
import Icon from '@/components/Icon';

// Professeur IA unique : même bouton partout, il s'appuie sur le cours quand on est dans un cours.
export default function TutorFab({ courseId, token }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button type="button" className="btn tutor-fab" onClick={() => setOpen(true)} aria-label="Ouvrir le professeur IA"><Icon name="sparkles" size={18} /> Demander au prof IA</button>
      {open && (
        <div className="sheet-backdrop" onClick={e => e.target === e.currentTarget && setOpen(false)}>
          <div className="sheet" role="dialog" aria-label="Professeur IA">
            <div className="sheet-head"><b>Professeur IA</b><button type="button" className="btn secondary small" onClick={() => setOpen(false)}>Fermer</button></div>
            <CourseTutor key={courseId || 'general'} courseId={courseId} token={token} />
          </div>
        </div>
      )}
    </>
  );
}
