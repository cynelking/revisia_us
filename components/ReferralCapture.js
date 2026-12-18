'use client';

import { useEffect } from 'react';
import { cleanCode, storeReferral } from '@/lib/referral';

// Mémorise le code d'un lien d'invitation (?ref=CODE) pendant 30 jours, jusqu'à l'inscription.
export default function ReferralCapture() {
  useEffect(() => {
    const code = cleanCode(new URLSearchParams(window.location.search).get('ref'));
    if (code) storeReferral(code);
  }, []);
  return null;
}
