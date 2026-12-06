// Cours hors ligne : copie locale (IndexedDB) lisible sans connexion.
const DB = 'revisia-offline', STORE = 'courses';
function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('Stockage hors ligne indisponible.'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r?.result);
    t.onerror = () => reject(t.error);
  });
}
export const saveOffline = course => tx('readwrite', s => s.put({ id: course.id, title: course.title, content: course.content, saved_at: new Date().toISOString() }));
export const removeOffline = id => tx('readwrite', s => s.delete(id));
export const getOffline = id => tx('readonly', s => s.get(id));
export const listOffline = async () => ((await tx('readonly', s => s.getAll())) || []).sort((a, b) => b.saved_at.localeCompare(a.saved_at));
