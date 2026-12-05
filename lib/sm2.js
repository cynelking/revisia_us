// Répétition espacée (SM-2). Qualité : 1 = À revoir, 3 = Difficile, 4 = Bien, 5 = Facile.
export function nextReview(state, quality) {
  let ease = state?.ease ?? 2.5, reps = state?.repetitions ?? 0, days = state?.interval_days ?? 0;
  if (quality < 3) { reps = 0; days = 1; }
  else { reps += 1; days = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(days * ease); }
  ease = Math.max(1.3, ease + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  return { ease, repetitions: reps, interval_days: days, due: new Date(Date.now() + days * 864e5).toISOString() };
}
