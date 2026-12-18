// Règles du parrainage (à garder synchronisées avec supabase/v3.0-parrainage.sql).
export const REFERRAL = { rate: 25, months: 3, minPayout: 1000 };
const KEY = 'revisia_ref';

export function cleanCode(value) {
  const code = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length >= 6 && code.length <= 12 ? code : '';
}
export function storeReferral(code) {
  try { localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() })); } catch {}
}
export function storedReferral() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && Date.now() - v.at < 30 * 86400000) return cleanCode(v.code);
  } catch {}
  return '';
}
export function clearReferral() {
  try { localStorage.removeItem(KEY); } catch {}
}
export const fcfa = n => `${Number(n || 0).toLocaleString('fr-FR')} FCFA`;
