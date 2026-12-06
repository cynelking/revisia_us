// Règles d'accès communes (serveur et navigateur) : une seule définition du plan actif et des quotas.
export const FREE_IMPORTS_PER_MONTH = 2;
export const isPaid = plan => plan === 'premium' || plan === 'school';
export function activePlan(profile) {
  const valid = profile?.subscription_status === 'active' && (!profile?.subscription_ends_at || new Date(profile.subscription_ends_at) > new Date());
  return valid ? profile?.plan || 'free' : 'free';
}
