// Progression : XP, niveaux, badges et défis hebdomadaires calculés à partir des statistiques serveur (my_stats / leaderboard).
export const xpOf = s => (s?.reviews_total || 0) * 5 + (s?.attempts_total || 0) * 20 + (s?.courses || 0) * 10;

const LEVEL_NAMES = ['Débutant', 'Curieux', 'Assidu', 'Studieux', 'Brillant', 'Expert', 'Maître'];
export function levelOf(xp) {
  const level = Math.floor(Math.sqrt(xp / 60)) + 1;
  const base = 60 * (level - 1) ** 2;
  const next = 60 * level ** 2;
  return { level, name: LEVEL_NAMES[Math.min(level - 1, LEVEL_NAMES.length - 1)], base, next, pct: Math.min(100, Math.round(((xp - base) / (next - base)) * 100)) };
}

export const BADGES = [
  { id: 'first', icon: 'book', label: 'Premier cours', desc: 'Importer un cours.', test: s => s.courses >= 1 },
  { id: 'cards100', icon: 'cards', label: '100 cartes', desc: 'Réviser 100 cartes.', test: s => s.reviews_total >= 100 },
  { id: 'cards500', icon: 'cards', label: '500 cartes', desc: 'Réviser 500 cartes.', test: s => s.reviews_total >= 500 },
  { id: 'quiz10', icon: 'quiz', label: 'Quiz x10', desc: 'Terminer 10 quiz ou examens.', test: s => s.attempts_total >= 10 },
  { id: 'streak3', icon: 'flame', label: 'Série de 3 jours', desc: '3 jours d’affilée.', test: s => s.best_streak >= 3 },
  { id: 'streak7', icon: 'flame', label: 'Série de 7 jours', desc: '7 jours d’affilée.', test: s => s.best_streak >= 7 },
  { id: 'streak30', icon: 'flame', label: 'Série de 30 jours', desc: '30 jours d’affilée.', test: s => s.best_streak >= 30 },
  { id: 'courses5', icon: 'layers', label: 'Bibliothèque', desc: '5 cours importés.', test: s => s.courses >= 5 }
];

export const CHALLENGES = [
  { id: 'cards', label: 'Réviser 50 cartes', goal: 50, value: s => s.reviews_week, xp: 100 },
  { id: 'quiz', label: 'Terminer 3 quiz ou examens', goal: 3, value: s => s.attempts_week, xp: 80 },
  { id: 'days', label: 'Étudier 5 jours cette semaine', goal: 5, value: s => s.days_week, xp: 120 }
];
