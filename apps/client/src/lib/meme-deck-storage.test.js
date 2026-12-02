import { describe, expect, it, vi } from 'vitest';
import {
  clearPersistedUploadedMemes,
  deletePersistedUploadedMeme,
  loadDeckPreferences,
  loadPersistedUploadedMemes,
  saveDeckPreferences,
  savePersistedUploadedMemes,
} from './meme-deck-storage';

function createFakeIndexedDb() {
  const records = new Map();

  const db = {
    objectStoreNames: {
      contains: () => true,
    },
    createObjectStore: vi.fn(),
    close: vi.fn(),
    transaction: () => {
      const tx = {
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore: () => ({
          getAll: () => {
            const req = { result: Array.from(records.values()), onsuccess: null, onerror: null };
            queueMicrotask(() => req.onsuccess?.());
            return req;
          },
          put: (item) => {
            records.set(item.id, item);
          },
          delete: (id) => {
            records.delete(id);
          },
          clear: () => {
            records.clear();
          },
        }),
      };
      queueMicrotask(() => tx.oncomplete?.());
      return tx;
    },
  };

  return {
    records,
    idb: {
      open: () => {
        const req = { result: db, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          req.onupgradeneeded?.();
          req.onsuccess?.();
        });
        return req;
      },
    },
  };
}

describe('meme-deck-storage', () => {
  it('falls back gracefully when indexedDB is unavailable', async () => {
    expect(await loadPersistedUploadedMemes({ idbImpl: null })).toEqual([]);
    expect(
      await savePersistedUploadedMemes(
        [{ id: 'u1', title: 'Test', blob: new Blob(['a'], { type: 'image/png' }) }],
        { idbImpl: null }
      )
    ).toBe(false);
    expect(await deletePersistedUploadedMeme('u1', { idbImpl: null })).toBe(false);
    expect(await clearPersistedUploadedMemes({ idbImpl: null })).toBe(false);
  });

  it('persists, restores newest-first, deletes, and clears uploaded meme Blobs in IndexedDB', async () => {
    const { idb } = createFakeIndexedDb();
    let seq = 0;
    const createObjectUrl = vi.fn(() => `blob:http://localhost/idb-${++seq}`);

    const blob1 = new Blob(['first'], { type: 'image/png' });
    const blob2 = new Blob(['second'], { type: 'image/jpeg' });

    const saved = await savePersistedUploadedMemes(
      [
        { id: 'u1', title: 'Older Meme', blob: blob1, mimeType: 'image/png', createdAt: 1000 },
        { id: 'u2', title: 'Newer Meme', blob: blob2, mimeType: 'image/jpeg', createdAt: 2000 },
      ],
      { idbImpl: idb }
    );
    expect(saved).toBe(true);

    const restored = await loadPersistedUploadedMemes({ idbImpl: idb, createObjectUrl });
    expect(restored.map((item) => item.id)).toEqual(['u2', 'u1']);
    expect(restored[0].imageUrl).toBe('blob:http://localhost/idb-1');
    expect(restored[0].blob).toBe(blob2);

    await deletePersistedUploadedMeme('u2', { idbImpl: idb });
    const afterDelete = await loadPersistedUploadedMemes({ idbImpl: idb, createObjectUrl });
    expect(afterDelete.map((item) => item.id)).toEqual(['u1']);

    await clearPersistedUploadedMemes({ idbImpl: idb });
    expect(await loadPersistedUploadedMemes({ idbImpl: idb, createObjectUrl })).toEqual([]);
  });

  it('loads and saves lightweight deck scope preferences safely in localStorage', () => {
    const store = new Map();
    const fakeStorage = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    };

    expect(loadDeckPreferences(fakeStorage)).toEqual({ deckScope: 'builtin', chosenMemeIds: [] });

    saveDeckPreferences(
      { deckScope: 'custom', chosenMemeIds: ['up_1', 'photo_solo_side_eye'] },
      fakeStorage
    );
    expect(loadDeckPreferences(fakeStorage)).toEqual({
      deckScope: 'custom',
      chosenMemeIds: ['up_1', 'photo_solo_side_eye'],
    });
  });
});
