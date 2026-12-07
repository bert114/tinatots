import { MAX_UPLOAD_BYTES } from '@photostudio/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  buildMemeChallengeQueue,
  createLibraryMemeEntry,
  createUploadedMemeEntries,
  createUploadedMemeEntry,
  getDefaultSystemMemes,
  getMemePacksForPlayers,
  getMemePool,
  loadMemeImage,
  loadSystemMemeManifest,
  MEME_PRESETS,
  pickRandomMeme,
  prepareMemeUploadsForLibrary,
  resolveActiveMemeDeck,
  SYSTEM_PHOTO_MEMES,
} from './meme-presets';

describe('meme-presets catalog, manifest & Active Deck resolver', () => {
  it('provides 11 system photo-style memes plus 20 pure-SVG illustrated presets with zero foreignObject tags', () => {
    expect(SYSTEM_PHOTO_MEMES.filter((m) => m.players === 'solo')).toHaveLength(6);
    expect(SYSTEM_PHOTO_MEMES.filter((m) => m.players === 'duo')).toHaveLength(5);
    for (const photoMeme of SYSTEM_PHOTO_MEMES) {
      expect(photoMeme.imageUrl.startsWith('/memes/')).toBe(true);
      expect(photoMeme.requiresCors).toBe(false);
    }

    const solo = MEME_PRESETS.filter((m) => m.players === 'solo');
    const duo = MEME_PRESETS.filter((m) => m.players === 'duo');
    expect(solo).toHaveLength(10);
    expect(duo).toHaveLength(10);

    for (const meme of MEME_PRESETS) {
      expect(meme.imageUrl.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
      const decoded = decodeURIComponent(meme.imageUrl.split(',')[1]);
      expect(decoded).toContain('<svg ');
      expect(decoded).toContain('width="640"');
      expect(decoded).toContain('height="640"');
      expect(decoded.toLowerCase()).not.toContain('foreignobject');
      // Top-left corner stays clear of baked SOLO/DUO pills so compositor MEME badges never collide
      expect(decoded).not.toContain('<rect x="24" y="20"');
      expect(decoded).not.toContain('>SOLO</text>');
      expect(decoded).not.toContain('>DUO</text>');
      // Preserves decorative top-right sparkle, top title (shifted for compact badge clearance), and bottom caption pill
      expect(decoded).toContain('M582 28 L588 42');
      expect(decoded).toContain('y="102"');
      expect(decoded).toContain('y="587"');
    }

    // Verified twin deduplication metadata on illustrated chaos smile preset
    const chaosScream = MEME_PRESETS.find((m) => m.id === 'solo_chaos_scream');
    expect(chaosScream?.conceptId).toBe('chaos_smile');

    expect(getMemePacksForPlayers('solo').map((p) => p.id)).toEqual([
      'solo_photos',
      'solo_reactions',
      'solo_main_character',
    ]);
    expect(getMemePacksForPlayers('duo').map((p) => p.id)).toEqual([
      'duo_photos',
      'duo_iconic',
      'duo_chaos',
    ]);
  });

  it('loads custom /memes/manifest.json entries and falls back cleanly on network errors', async () => {
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        version: 1,
        memes: [
          {
            id: 'custom_sys_1',
            title: 'Cat Staring',
            file: 'cat-staring.jpg',
            players: 'solo',
            packId: 'solo_photos',
          },
        ],
      }),
    });

    const loaded = await loadSystemMemeManifest(okFetch);
    expect(loaded[0]).toMatchObject({
      id: 'custom_sys_1',
      title: 'Cat Staring',
      imageUrl: '/memes/cat-staring.jpg',
      source: 'system',
    });

    const failedFetch = vi.fn().mockRejectedValue(new Error('offline'));
    const fallback = await loadSystemMemeManifest(failedFetch);
    expect(fallback).toHaveLength(getDefaultSystemMemes().length);
  });

  it('pickRandomMeme avoids repeating the active meme when 2+ candidates exist', () => {
    const pool = getMemePool({ playersMode: 'solo', packId: 'solo_photos' });
    const first = pool[0];
    const picked = pickRandomMeme(pool, first.id, () => 0);
    expect(picked.id).not.toBe(first.id);
    expect(pickRandomMeme([first], first.id, () => 0)).toBe(first);
  });

  it('buildMemeChallengeQueue locks staged selectedMeme as Shot #1 and fills remaining shots from pool without repeats', () => {
    const uploadPool = [
      { id: 'up_1', title: 'Upload 1' },
      { id: 'up_2', title: 'Upload 2' },
      { id: 'up_3', title: 'Upload 3' },
    ];
    const externalBuiltIn = SYSTEM_PHOTO_MEMES[0];

    const rouletteQueue = buildMemeChallengeQueue({
      pool: uploadPool,
      shotCount: 3,
      stripMode: 'roulette',
      selectedMeme: externalBuiltIn,
      rng: () => 0.42,
    });
    expect(rouletteQueue).toHaveLength(3);
    expect(rouletteQueue[0].id).toBe(externalBuiltIn.id);
    expect(rouletteQueue.slice(1).every((m) => m.id.startsWith('up_'))).toBe(true);
    expect(new Set(rouletteQueue.map((m) => m.id)).size).toBe(3);

    const sameQueue = buildMemeChallengeQueue({
      pool: uploadPool,
      shotCount: 3,
      stripMode: 'same_meme',
      selectedMeme: uploadPool[1],
    });
    expect(sameQueue).toHaveLength(3);
    expect(sameQueue.every((m) => m.id === 'up_2')).toBe(true);

    // Exact pinnedQueue locks chosen pics in exact user order even across duplicate choices or empty pool
    const exactPinned = buildMemeChallengeQueue({
      pool: [],
      shotCount: 3,
      stripMode: 'roulette',
      pinnedQueue: [uploadPool[2], uploadPool[0], uploadPool[2]],
    });
    expect(exactPinned.map((m) => m.id)).toEqual(['up_3', 'up_1', 'up_3']);

    // Partial pinnedQueue stays locked at the front and fills remaining shots from shuffled pool without repeats
    const partialPinned = buildMemeChallengeQueue({
      pool: uploadPool,
      shotCount: 3,
      stripMode: 'roulette',
      pinnedQueue: [uploadPool[1]],
      rng: () => 0.1,
    });
    expect(partialPinned).toHaveLength(3);
    expect(partialPinned[0].id).toBe('up_2');
    expect(new Set(partialPinned.map((m) => m.id)).size).toBe(3);

    // Built-in All pack has zero duplicate titles and Roulette avoids repeating the same conceptId
    const allSolo = getMemePool({ playersMode: 'solo', packId: 'all' });
    const allDuo = getMemePool({ playersMode: 'duo', packId: 'all' });
    expect(new Set(allSolo.map((m) => m.title)).size).toBe(allSolo.length);
    expect(new Set(allDuo.map((m) => m.title)).size).toBe(allDuo.length);
    const conceptQueue = buildMemeChallengeQueue({
      pool: allSolo,
      shotCount: 4,
      stripMode: 'roulette',
      selectedMeme: allSolo[0],
      rng: () => 0.1,
    });
    const conceptIds = conceptQueue.map((m) => m.conceptId).filter(Boolean);
    expect(new Set(conceptIds).size).toBe(conceptIds.length);
  });

  it('strictly isolates builtin, uploads, library, custom (My Mix), and album decks in resolveActiveMemeDeck', () => {
    const systemMemes = getDefaultSystemMemes();
    const uploadedMemes = [
      { id: 'up_a', title: 'My Upload A', source: 'upload' },
      { id: 'up_b', title: 'My Upload B', source: 'upload' },
    ];
    const libraryMemes = [{ id: 'library_p1', title: 'Lib Photo 1', source: 'library' }];
    const albumMemes = [{ id: 'library_a1', title: 'Album Photo 1', source: 'library' }];

    const uploadsOnly = resolveActiveMemeDeck({
      deckScope: 'uploads',
      systemMemes,
      uploadedMemes,
      libraryMemes,
      albumMemes,
    });
    expect(uploadsOnly.map((m) => m.id)).toEqual(['up_a', 'up_b']);

    const libraryOnly = resolveActiveMemeDeck({
      deckScope: 'library',
      systemMemes,
      uploadedMemes,
      libraryMemes,
      albumMemes,
    });
    expect(libraryOnly.map((m) => m.id)).toEqual(['library_p1']);

    const chosenMix = resolveActiveMemeDeck({
      deckScope: 'custom',
      systemMemes,
      uploadedMemes,
      libraryMemes,
      albumMemes,
      chosenMemeIds: ['up_b', 'library_p1', 'photo_solo_side_eye'],
    });
    expect(chosenMix.map((m) => m.id)).toEqual(['up_b', 'library_p1', 'photo_solo_side_eye']);

    const albumOnly = resolveActiveMemeDeck({
      deckScope: 'album',
      systemMemes,
      uploadedMemes,
      libraryMemes,
      albumMemes,
    });
    expect(albumOnly.map((m) => m.id)).toEqual(['library_a1']);

    const builtinSoloPhotos = resolveActiveMemeDeck({
      deckScope: 'builtin',
      playersMode: 'solo',
      packId: 'solo_photos',
      systemMemes,
      uploadedMemes,
    });
    expect(builtinSoloPhotos).toHaveLength(6);
    expect(builtinSoloPhotos.every((m) => m.packId === 'solo_photos')).toBe(true);
  });

  it('prepareMemeUploadsForLibrary caps batches, converts GIFs to PNG, and warns cleanly on failures', async () => {
    const pngBytes = new Blob(['png-bytes'], { type: 'image/png' });
    const gifFile = new Blob(['GIF89a'], { type: 'image/gif' });
    const badGif = new Blob(['bad-gif'], { type: 'image/gif' });
    const jpgFile = new Blob(['jpg-bytes'], { type: 'image/jpeg' });

    const rasterize = vi.fn(async (blob) => {
      if (blob === badGif) {
        throw new Error('corrupt gif');
      }
      return pngBytes;
    });

    const { prepared, warnings } = await prepareMemeUploadsForLibrary(
      [
        { id: 'u1', title: 'Dance Gif', blob: gifFile, mimeType: 'image/gif' },
        { id: 'u2', title: 'Broken Gif', blob: badGif, mimeType: 'image/gif' },
        { id: 'u3', title: 'Cat Photo', blob: jpgFile, mimeType: 'image/jpeg' },
        { id: 'u4', title: 'Extra Photo', blob: jpgFile, mimeType: 'image/jpeg' },
      ],
      { maxFiles: 3, rasterize }
    );

    expect(prepared).toHaveLength(2);
    expect(prepared[0]).toMatchObject({
      mimeType: 'image/png',
      filename: 'Dance-Gif.png',
      blob: pngBytes,
    });
    expect(prepared[1]).toMatchObject({
      mimeType: 'image/jpeg',
      filename: 'Cat-Photo.jpg',
    });
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toMatch(/first 3 photos/i);
    expect(warnings[1]).toMatch(/Skipped "Broken Gif"/i);
  });

  it('validates single and batch user-uploaded meme files cleanly', () => {
    let seq = 0;
    const createObjectUrl = vi.fn(() => `blob:http://localhost/custom-meme-${++seq}`);
    const validFile = new File(['abc'], 'funny_cat_pose.png', { type: 'image/png' });
    const entry = createUploadedMemeEntry(validFile, { createObjectUrl });
    expect(entry.title).toBe('funny cat pose');
    expect(entry.blob).toBe(validFile);
    expect(entry.isObjectUrl).toBe(true);

    const badFile = new File(['abc'], 'doc.pdf', { type: 'application/pdf' });
    const validTwo = new File(['xyz'], 'doge.webp', { type: 'image/webp' });
    const hugeFile = { name: 'huge.jpg', type: 'image/jpeg', size: MAX_UPLOAD_BYTES + 1 };

    const batch = createUploadedMemeEntries([validFile, badFile, validTwo, hugeFile], {
      createObjectUrl,
    });
    expect(batch.added).toHaveLength(2);
    expect(batch.errors).toHaveLength(2);
    expect(batch.errors[0]).toMatch(/Unsupported file format/i);
    expect(batch.errors[1]).toMatch(/20 MB/i);
  });

  it('wraps Library photos with crossOrigin="anonymous" when loading images', async () => {
    const entry = createLibraryMemeEntry({
      id: 'photo_42',
      filename: 'besties_trip.jpg',
      viewUrl: 'https://res.cloudinary.com/demo/image/upload/besties_trip.jpg',
      thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/besties_trip.webp',
    });
    expect(entry.requiresCors).toBe(true);
    expect(entry.title).toBe('besties trip');
    expect(entry.imageUrl).toBe('https://res.cloudinary.com/demo/image/upload/besties_trip.jpg');

    const createdInstances = [];
    class FakeImage {
      constructor() {
        this.crossOrigin = '';
        createdInstances.push(this);
      }
      set src(val) {
        this._src = val;
        queueMicrotask(() => this.onload?.());
      }
      get src() {
        return this._src;
      }
    }

    const loaded = await loadMemeImage(entry, FakeImage);
    expect(loaded).toBe(createdInstances[0]);
    expect(loaded.crossOrigin).toBe('anonymous');
  });
});
