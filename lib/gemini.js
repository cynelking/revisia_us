function extractJson(text) {
  const cleaned = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch {}
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
  throw new Error('La réponse de Gemini ne contient pas de JSON valide. Réessayez avec une consigne plus courte.');
}

// Modèle par défaut : Flash-Lite, disponible au palier gratuit. Les familles 1.x et 2.x sont retirées
// (gemini-2.5-* redirigé vers un autre modèle depuis le 1er décembre 2026, avec des changements d'API incompatibles).
const DEFAULT_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash'
];

const DEFAULT_MODEL = DEFAULT_MODELS[0];
const RETIRED_MODEL = /^gemini-(1\.|2\.)/;
const BASE = 'https://generativelanguage.googleapis.com';

function resolveModel() {
  const configured = (process.env.GEMINI_MODEL || '').trim();
  if (!configured || configured.includes('YOUR_')) return DEFAULT_MODEL;
  if (RETIRED_MODEL.test(configured)) {
    console.warn(`[gemini] GEMINI_MODEL=${configured} est retiré : utilisation de ${DEFAULT_MODEL}. Mettez à jour la variable.`);
    return DEFAULT_MODEL;
  }
  return configured;
}

// Envoie un gros fichier via l'API Files de Gemini (protocole « resumable ») et renvoie la partie à inclure dans la requête.
export async function geminiUploadFile(buffer, mimeType, displayName = 'document') {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Clé Gemini absente. Ajoutez GEMINI_API_KEY dans .env.local.');
  const start = await fetch(`${BASE}/upload/v1beta/files`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(buffer.length),
      'X-Goog-Upload-Header-Content-Type': mimeType,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ file: { display_name: String(displayName).slice(0, 120) } }),
    signal: AbortSignal.timeout(30000)
  });
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!start.ok || !uploadUrl) throw new Error(`Envoi du fichier à Gemini impossible (${start.status}).`);

  const done = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Length': String(buffer.length), 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
    body: buffer,
    signal: AbortSignal.timeout(180000)
  });
  const info = await done.json().catch(() => ({}));
  if (!done.ok || !info.file?.uri) throw new Error(info?.error?.message || `Envoi du fichier à Gemini impossible (${done.status}).`);

  // Un PDF est en général prêt tout de suite ; on patiente brièvement si le fichier est encore en traitement.
  let file = info.file;
  for (let i = 0; i < 20 && file.state === 'PROCESSING'; i++) {
    await new Promise(r => setTimeout(r, 1500));
    const poll = await fetch(`${BASE}/v1beta/${file.name}`, { headers: { 'x-goog-api-key': apiKey } });
    file = (await poll.json().catch(() => ({}))) || file;
  }
  if (file.state === 'FAILED') throw new Error('Gemini n’a pas pu traiter ce fichier.');
  return { file_data: { mime_type: file.mimeType || mimeType, file_uri: file.uri } };
}

export async function gemini(parts, system, maxOutputTokens = 12000, { timeoutMs = 55000 } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Clé Gemini absente. Ajoutez GEMINI_API_KEY dans .env.local.');
  const model = resolveModel();

  const endpoint = `${BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens
      }
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const providerMessage = payload?.error?.message || `Erreur Gemini (${response.status}).`;
    if (response.status === 429) throw new Error('Quota ou limite de débit Gemini atteint. Consultez les limites de votre projet dans Google AI Studio et réessayez plus tard.');
    if (response.status === 403) throw new Error('Accès Gemini refusé. Vérifiez la clé API, le projet Google et la disponibilité du modèle.');
    if (response.status === 404) throw new Error('Modèle Gemini introuvable ou indisponible. Vérifiez GEMINI_MODEL dans AI Studio.');
    throw new Error(providerMessage);
  }

  const text = (payload.candidates?.[0]?.content?.parts || [])
    .map(part => part.text || '')
    .join('\n').trim();
  if (!text) {
    const reason = payload.promptFeedback?.blockReason;
    throw new Error(reason ? `La requête a été bloquée par les règles de sécurité Gemini (${reason}).` : 'Gemini a renvoyé une réponse vide.');
  }
  return extractJson(text);
}
