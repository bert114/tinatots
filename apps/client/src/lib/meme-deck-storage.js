import { MEME_CHALLENGE_DECK_SCOPES } from '@photostudio/shared';

const DB_NAME = 'photostudio-meme-decks';
const DB_VERSION = 1;
const STORE_NAME = 'uploaded_memes';
const PREFS_STORAGE_KEY = 'photostudio:meme-deck-prefs:v1';

function hasIndexedDb(idbImpl = globalThis.indexedDB) {
  return Boolean(idbImpl && typeof idbImpl.open === 'function');
}

function openMemeDeckDb(idbImpl = globalThis.indexedDB) {
  if (!hasIndexedDb(idbImpl)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve, reject) => {
    try {
      const request = idbImpl.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Unable to open local meme store.'));
    } catch (err) {
      reject(err);
    }
  });
}

function recordToMemeEntry(record, createObjectUrl = URL.createObjectURL) {
  if (!record?.id || !(record.blob instanceof Blob)) {
    return null;
  }
  const objectUrl = typeof createObjectUrl === 'function' ? createObjectUrl(record.blob) : '';
  if (!objectUrl) {
    return null;
  }
  return {
    id: record.id,
    title: String(record.title || 'Custom Meme'),
    caption: String(record.caption || 'Your uploaded meme'),
    packId: 'custom',
    players: 'both',
    poseTip: 'Match the pose, framing, and expression of your uploaded meme!',
    imageUrl: objectUrl,
    blob: record.blob,
    mimeType: record.mimeType || record.blob.type || 'image/jpeg',
    createdAt: Number(record.createdAt) || Date.now(),
    source: 'upload',
    isObjectUrl: true,
    requiresCors: false,
  };
}

/** Loads locally persisted uploaded meme photos from browser IndexedDB (newest first). */
export async function loadPersistedUploadedMemes({
  idbImpl = globalThis.indexedDB,
  createObjectUrl = URL.createObjectURL,
} = {}) {
  let db = null;
  try {
    db = await openMemeDeckDb(idbImpl);
    if (!db) {
      return [];
    }
    const records = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error ?? new Error('Unable to read saved memes.'));
    });

    return records
      .sort((a, b) => (Number(b?.createdAt) || 0) - (Number(a?.createdAt) || 0))
      .map((record) => recordToMemeEntry(record, createObjectUrl))
      .filter(Boolean);
  } catch {
    return [];
  } finally {
    db?.close?.();
  }
}

/** Persists newly uploaded meme photo Blobs in browser IndexedDB (zero cloud quota usage). */
export async function savePersistedUploadedMemes(entries, { idbImpl = globalThis.indexedDB } = {}) {
  const list = Array.isArray(entries)
    ? entries.filter((item) => item?.id && item.blob instanceof Blob)
    : [];
  if (list.length === 0) {
    return false;
  }

  let db = null;
  try {
    db = await openMemeDeckDb(idbImpl);
    if (!db) {
      return false;
    }

    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const entry of list) {
        store.put({
          id: entry.id,
          title: entry.title || 'Custom Meme',
          caption: entry.caption || 'Your uploaded meme',
          mimeType: entry.mimeType || entry.blob.type || 'image/jpeg',
          createdAt: Number(entry.createdAt) || Date.now(),
          blob: entry.blob,
        });
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error ?? new Error('Unable to save memes locally.'));
      tx.onabort = () => reject(tx.error ?? new Error('Local meme save was aborted.'));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close?.();
  }
}

/** Deletes a single locally persisted uploaded meme by ID. */
export async function deletePersistedUploadedMeme(id, { idbImpl = globalThis.indexedDB } = {}) {
  if (!id) {
    return false;
  }
  let db = null;
  try {
    db = await openMemeDeckDb(idbImpl);
    if (!db) {
      return false;
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error ?? new Error('Unable to delete local meme.'));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close?.();
  }
}

/** Clears all locally persisted uploaded meme photos from IndexedDB. */
export async function clearPersistedUploadedMemes({ idbImpl = globalThis.indexedDB } = {}) {
  let db = null;
  try {
    db = await openMemeDeckDb(idbImpl);
    if (!db) {
      return false;
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error ?? new Error('Unable to clear local memes.'));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close?.();
  }
}

/** Loads lightweight deck scope & chosen meme IDs from `localStorage`. */
export function loadDeckPreferences(storageImpl = globalThis.localStorage) {
  try {
    if (!storageImpl || typeof storageImpl.getItem !== 'function') {
      return { deckScope: 'builtin', chosenMemeIds: [] };
    }
    const raw = storageImpl.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return { deckScope: 'builtin', chosenMemeIds: [] };
    }
    const parsed = JSON.parse(raw);
    // Unified deck: Built-in | Uploads | Library | Albums + "My Mix" ('custom').
    // Legacy values ('builtin' | 'uploads' | 'custom' | 'album') stay valid; anything unknown
    // falls back to Built-in. Albums need a live album id, so they restore as Built-in.
    const validScopes = new Set(MEME_CHALLENGE_DECK_SCOPES.filter((scope) => scope !== 'album'));
    const deckScope = validScopes.has(parsed?.deckScope) ? parsed.deckScope : 'builtin';
    const chosenMemeIds = Array.isArray(parsed?.chosenMemeIds)
      ? parsed.chosenMemeIds.filter((id) => typeof id === 'string' && id.length > 0).slice(0, 100)
      : [];
    return { deckScope, chosenMemeIds };
  } catch {
    return { deckScope: 'builtin', chosenMemeIds: [] };
  }
}

/** Saves lightweight deck scope & chosen meme IDs to `localStorage`. */
export function saveDeckPreferences(
  { deckScope = 'builtin', chosenMemeIds = [] } = {},
  storageImpl = globalThis.localStorage
) {
  try {
    if (!storageImpl || typeof storageImpl.setItem !== 'function') {
      return false;
    }
    storageImpl.setItem(
      PREFS_STORAGE_KEY,
      JSON.stringify({
        deckScope,
        chosenMemeIds: Array.isArray(chosenMemeIds) ? chosenMemeIds.slice(0, 100) : [],
      })
    );
    return true;
  } catch {
    return false;
  }
}
