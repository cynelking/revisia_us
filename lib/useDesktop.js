'use client';

import { useEffect, useState } from 'react';

// Vrai à partir de 851 px : une seule navigation est rendue à la fois (barre latérale ou onglets), jamais les deux.
export function useDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 851px)');
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return desktop;
}
