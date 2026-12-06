// Lecture audio (synthèse vocale du navigateur, voix française si disponible).
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function speak(text, { onEnd, rate = 0.95 } = {}) {
  if (!canSpeak()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const clean = String(text || '').replace(/[#*_`>|-]{1,}/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  // Les navigateurs limitent la longueur d'un énoncé : on découpe par phrases.
  const chunks = clean.match(/[^.!?\n]+[.!?]?/g)?.reduce((acc, s) => {
    const last = acc[acc.length - 1];
    if (last && last.length + s.length < 220) acc[acc.length - 1] = last + s; else acc.push(s);
    return acc;
  }, []) || [clean];
  const voice = synth.getVoices().find(v => v.lang?.toLowerCase().startsWith('fr'));
  chunks.forEach((chunk, i) => {
    const u = new SpeechSynthesisUtterance(chunk.trim());
    u.lang = 'fr-FR'; u.rate = rate;
    if (voice) u.voice = voice;
    if (i === chunks.length - 1) u.onend = () => onEnd?.();
    u.onerror = () => onEnd?.();
    synth.speak(u);
  });
  return true;
}
export const stopSpeaking = () => { if (canSpeak()) window.speechSynthesis.cancel(); };
