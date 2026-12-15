function extractJson(text) {
  const cleaned = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch {}
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
  throw new Error('La réponse de Gemini ne contient pas de JSON valide. Réessayez avec une consigne plus courte.');
}

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
// Modèles texte Gemini récents. L'accès gratuit et les quotas varient selon le projet Google AI Studio.
const FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-3.8-flash'];
const BASE = 'https://generativelanguage.googleapis.com';

function resolveModels() {
  const configured = (process.env.GEMINI_MODEL || '').trim();
  const extra = (process.env.GEMINI_FALLBACK_MODELS || '').split(',').map(x => x.trim()).filter(Boolean);
  return [...new Set([configured && !configured.includes('YOUR_') ? configured : DEFAULT_MODEL, ...extra, ...FALLBACK_MODELS])];
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const transient = status => status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;

// Envoie un gros fichier via l'API Files de Gemini (protocole resumable).
export async function geminiUploadFile(buffer, mimeType, displayName = 'document') {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Clé Gemini absente. Ajoutez GEMINI_API_KEY dans .env.local.');
  const start = await fetch(`${BASE}/upload/v1beta/files`, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(buffer.length), 'X-Goog-Upload-Header-Content-Type': mimeType, 'content-type': 'application/json' },
    body: JSON.stringify({ file: { display_name: String(displayName).slice(0, 120) } }),
    signal: AbortSignal.timeout(30000)
  });
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!start.ok || !uploadUrl) throw new Error(`Envoi du fichier à Gemini impossible (${start.status}).`);
  const done = await fetch(uploadUrl, { method: 'POST', headers: { 'Content-Length': String(buffer.length), 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, body: buffer, signal: AbortSignal.timeout(180000) });
  const info = await done.json().catch(() => ({}));
  if (!done.ok || !info.file?.uri) throw new Error(info?.error?.message || `Envoi du fichier à Gemini impossible (${done.status}).`);
  let file = info.file;
  for (let i = 0; i < 20 && file.state === 'PROCESSING'; i++) {
    await wait(1500);
    const poll = await fetch(`${BASE}/v1beta/${file.name}`, { headers: { 'x-goog-api-key': apiKey } });
    file = (await poll.json().catch(() => ({}))) || file;
  }
  if (file.state === 'FAILED') throw new Error('Gemini n’a pas pu traiter ce fichier.');
  return { file_data: { mime_type: file.mimeType || mimeType, file_uri: file.uri } };
}

export async function gemini(parts, system, maxOutputTokens = 12000, { timeoutMs = 55000, attemptMs } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Clé Gemini absente. Ajoutez GEMINI_API_KEY dans .env.local.');
  const models = resolveModels();
  const failures = [];
  const defaultAttempt = Math.max(12000, Math.min(25000, Math.floor(timeoutMs / Math.min(models.length, 3))));
  const perAttemptCap = attemptMs || defaultAttempt;
  const deadline = Date.now() + timeoutMs;

  for (const model of models) {
    // Deux tentatives maximum sur un modèle en surcharge, puis bascule vers le suivant.
    for (let attempt = 0; attempt < 2; attempt++) {
      // Une réponse longue (cours complet) a besoin de plus de temps, sans dépasser l'échéance globale.
      const perAttemptTimeout = Math.min(perAttemptCap, deadline - Date.now());
      if (perAttemptTimeout < 8000) break;
      let response;
      try {
        response = await fetch(`${BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens } }),
          signal: AbortSignal.timeout(perAttemptTimeout)
        });
      } catch (error) {
        failures.push(`${model}: ${error.name === 'TimeoutError' ? 'délai dépassé' : 'erreur réseau'}`);
        if (attempt === 0) { await wait(700 + Math.floor(Math.random() * 500)); continue; }
        break;
      }

      const payload = await response.json().catch(() => ({}));
      if (response.ok) {
        const text = (payload.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('\n').trim();
        if (!text) {
          const reason = payload.promptFeedback?.blockReason;
          throw new Error(reason ? `La requête a été bloquée par les règles de sécurité Gemini (${reason}).` : 'Gemini a renvoyé une réponse vide.');
        }
        return extractJson(text);
      }

      const providerMessage = payload?.error?.message || `Erreur Gemini (${response.status}).`;
      if (!transient(response.status)) {
        if (response.status === 403) throw new Error('Accès Gemini refusé. Vérifiez la clé API, le projet Google et les autorisations du modèle.');
        if (response.status === 404) { failures.push(`${model}: modèle indisponible pour ce projet`); break; }
        throw new Error(providerMessage);
      }
      failures.push(`${model}: HTTP ${response.status}`);
      if (attempt === 0) {
        const retryAfter = Number(response.headers.get('retry-after'));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 4000) : 800 + Math.floor(Math.random() * 900);
        await wait(delay);
      }
    }
  }
  console.error('[gemini] Tous les modèles de secours ont échoué:', failures.join(' | '));
  throw new Error('Les modèles Gemini gratuits sont momentanément saturés ou leurs quotas sont atteints. Réessayez dans quelques instants. Le système a déjà essayé plusieurs modèles automatiquement.');
}
