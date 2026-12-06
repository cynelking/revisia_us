// Source unique des offres, des droits et des quotas. Utilisée par les pages et par toutes les routes API.

export const PLANS = { free: 'Gratuit', premium: 'Premium', school: 'Établissement' };
export const PRICES = { premium: 1000, school: 3500 };

const int = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);
export const LIMITS = {
  imports: { free: int(process.env.FREE_MONTHLY_LIMIT, 2), premium: int(process.env.PREMIUM_MONTHLY_LIMIT, 100) },
  ai: int(process.env.PREMIUM_AI_MONTHLY_LIMIT, 100)
};

// Droits réservés aux offres payantes. Les anciens achats à l’unité (QCM, professeur IA) restent honorés.
const LEGACY_FEATURE = { quiz: 31, test: 31, tutor: 1, exercise: 12 };
export const LOCKED = {
  quiz: 'Le quiz est réservé à Premium.',
  test: 'Le test est réservé à Premium.',
  tutor: 'Le professeur IA est réservé à Premium.',
  exercise: 'La résolution d’exercice est réservée à Premium.',
  export: 'L’export est réservé à Premium.'
};

export const isPaid = plan => plan === 'premium' || plan === 'school';

export function planOf(profile) {
  const valid = profile?.subscription_status === 'active' && (!profile.subscription_ends_at || new Date(profile.subscription_ends_at) > new Date());
  return valid && PLANS[profile?.plan] ? profile.plan : 'free';
}

export function allows(access, feature) {
  return isPaid(access?.plan) || (LEGACY_FEATURE[feature] != null && (access?.features || []).includes(LEGACY_FEATURE[feature]));
}

export async function loadAccess(sb, userId) {
  const [profile, entitlements] = await Promise.all([
    sb.from('profiles').select('plan,subscription_status,subscription_ends_at').eq('id', userId).maybeSingle(),
    sb.from('feature_entitlements').select('feature_id').eq('user_id', userId).eq('active', true)
  ]);
  return { plan: planOf(profile.data), features: (entitlements.data || []).map(row => row.feature_id) };
}

const monthStart = () => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.toISOString(); };

export async function importQuota(sb, userId, plan) {
  const limit = isPaid(plan) ? LIMITS.imports.premium : LIMITS.imports.free;
  const { count, error } = await sb.from('courses').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', monthStart());
  if (error) throw error;
  if ((count || 0) < limit) return { ok: true, limit };
  return { ok: false, limit, message: isPaid(plan) ? `Quota mensuel de ${limit} imports atteint.` : `Quota Gratuit de ${limit} imports par mois atteint. Passez à Premium.` };
}

export async function aiQuota(sb, userId) {
  const { count, error } = await sb.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', monthStart());
  if (error) throw new Error('Table de suivi IA indisponible. Exécutez supabase/schema.sql.');
  return (count || 0) < LIMITS.ai ? { ok: true } : { ok: false, message: `Quota IA mensuel atteint (${LIMITS.ai}).` };
}

export async function logAi(sb, userId, feature, inputChars, outputChars) {
  const { error } = await sb.from('ai_usage').insert({ user_id: userId, feature, model: process.env.GEMINI_MODEL || null, input_chars: inputChars, output_chars: outputChars });
  if (error) throw new Error('Consommation IA non enregistrée. Vérifiez le schéma Supabase.');
}
