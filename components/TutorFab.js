'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from '@/lib/useSession';
import { useAccess } from '@/lib/useAccess';
import { allows } from '@/lib/plans';
import Tutor from '@/components/Tutor';
import ExerciseSolver from '@/components/ExerciseSolver';
import Icon from '@/components/Icon';

// Le seul professeur IA : bouton flottant présent sur toutes les pages.
// Dans un cours il répond à partir du cours ; ailleurs, en général. Deux modes : question libre ou aide à un exercice.
export default function TutorFab() {
  const session = useSession();
  const access = useAccess();
  const path = usePathname() || '';
  const courseId = path.match(/^\/course\/([^/]+)/)?.[1] || null;
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false); // le panneau reste monté après la première ouverture : la conversation est conservée
  const [mode, setMode] = useState('question');

  useEffect(() => {
    const onKey = event => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!session) return null;
  const token = session.access_token;
  const locked = access.ready && !allows(access, mode === 'exercise' ? 'exercise' : 'tutor');

  return (
    <>
      <button type="button" className="btn tutor-fab" onClick={() => { setMounted(true); setOpen(true); }} aria-label="Ouvrir le professeur IA">
        <Icon name="tutor" size={18} />Professeur IA
      </button>
      {mounted && (
        <div className="sheet-backdrop" hidden={!open} onClick={event => event.target === event.currentTarget && setOpen(false)}>
          <div className="sheet" role="dialog" aria-label="Professeur IA">
            <div className="sheet-head">
              <b>Professeur IA</b>
              <button type="button" className="btn secondary small" onClick={() => setOpen(false)} aria-label="Fermer"><Icon name="x" size={16} /></button>
            </div>
            <div className="segments" role="tablist" aria-label="Mode">
              <button type="button" role="tab" aria-selected={mode === 'question'} className={mode === 'question' ? 'active' : ''} onClick={() => setMode('question')}>Question</button>
              <button type="button" role="tab" aria-selected={mode === 'exercise'} className={mode === 'exercise' ? 'active' : ''} onClick={() => setMode('exercise')}>Exercice</button>
            </div>
            {locked ? (
              <div className="locked-inline">
                <p>{mode === 'exercise' ? 'La résolution d’exercice est réservée à Premium.' : 'Le professeur IA est réservé à Premium.'}</p>
                <Link className="btn small" href="/pricing" onClick={() => setOpen(false)}>Voir les offres</Link>
              </div>
            ) : (
              <>
                <div hidden={mode !== 'question'}><Tutor key={courseId || 'general'} courseId={courseId} token={token} /></div>
                <div hidden={mode !== 'exercise'}><ExerciseSolver courseId={courseId} token={token} /></div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
