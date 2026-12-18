import { MAX_UPLOAD_BYTES } from '@photostudio/shared';

export const MEME_UPLOAD_ALLOWED_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

export const MEME_PACKS = [
  { id: 'solo_photos', label: 'Cat Reactions', players: 'solo', description: 'Cat poses for one person.' },
  { id: 'duo_photos', label: 'Cat Reactions', players: 'duo', description: 'Cat poses for two people.' },
  { id: 'main_lab', label: 'Main Lab', players: 'both', description: 'Copy the reaction solo or together.' },
];

/* global __MEME_CATALOG__ */
// Vite bundles the public manifest for first render and when the live manifest is unavailable.
export const SYSTEM_PHOTO_MEMES = Object.freeze(
  __MEME_CATALOG__.memes.map(normalizeManifestMeme).filter(Boolean)
);

/** Returns preset packs matching a given player count (`'solo'` | `'duo'`). */
export function getMemePacksForPlayers(playersMode = 'solo') {
  const mode = playersMode === 'duo' ? 'duo' : 'solo';
  return MEME_PACKS.filter((pack) => pack.players === mode || pack.players === 'both');
}

export function getDefaultSystemMemes() {
  return [...SYSTEM_PHOTO_MEMES];
}

function normalizeManifestMeme(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const id = String(item.id || '').trim();
  const title = String(item.title || '').trim();
  const rawFile = String(item.file || item.imageUrl || '').trim();
  if (!id || !title || !rawFile) {
    return null;
  }
  const imageUrl = /^(\/|https?:\/\/|data:|blob:)/i.test(rawFile)
    ? rawFile
    : `/memes/${rawFile.replace(/^\/+/, '')}`;
  const players = item.players === 'duo' ? 'duo' : item.players === 'both' ? 'both' : 'solo';
  const defaultPackId = players === 'duo' ? 'duo_photos' : 'solo_photos';

  const conceptId = String(item.conceptId || '').trim();

  return {
    id,
    ...(conceptId ? { conceptId } : {}),
    title,
    caption: String(item.caption || '').trim() || 'Meme Challenge',
    packId: String(item.packId || defaultPackId),
    players,
    poseTip: String(item.poseTip || 'Copy this pose and expression.'),
    ...(item.p1Hint ? { p1Hint: String(item.p1Hint) } : {}),
    ...(item.p2Hint ? { p2Hint: String(item.p2Hint) } : {}),
    imageUrl,
    source: 'system',
    requiresCors: /^https?:\/\//i.test(imageUrl),
  };
}

/**
 * Fetches `/memes/manifest.json` so users/admins can drop or swap custom photo files
 * in `apps/client/public/memes/` without rebuilding JS. Falls back to `SYSTEM_PHOTO_MEMES`.
 */
export async function loadSystemMemeManifest(fetchFn = globalThis.fetch) {
  if (typeof fetchFn !== 'function') {
    return getDefaultSystemMemes();
  }
  try {
    const response = await fetchFn('/memes/manifest.json', { cache: 'no-cache' });
    if (!response?.ok) {
      return getDefaultSystemMemes();
    }
    const payload = await response.json();
    const manifestEntries = Array.isArray(payload?.memes)
      ? payload.memes.map(normalizeManifestMeme).filter(Boolean)
      : [];
    if (manifestEntries.length === 0) {
      return getDefaultSystemMemes();
    }
    return manifestEntries;
  } catch {
    return getDefaultSystemMemes();
  }
}

/** Returns selectable memes for the chosen player count, pack filter (`'all'` or packId), plus user custom memes. */
export function getMemePool({
  playersMode = 'solo',
  packId = 'all',
  customMemes = [],
  systemMemes = getDefaultSystemMemes(),
} = {}) {
  const mode = playersMode === 'duo' ? 'duo' : 'solo';
  const sourceList = Array.isArray(systemMemes) ? systemMemes : getDefaultSystemMemes();
  const presetMatches = sourceList.filter(
    (meme) =>
      (meme.players === mode || meme.players === 'both') &&
      (packId === 'all' || meme.packId === packId)
  );
  const customList = Array.isArray(customMemes) ? customMemes : [];
  if (packId === 'custom') {
    return customList;
  }
  return [...customList, ...presetMatches];
}

/**
 * Strictly resolves the Active Meme Deck (randomization pool) for a chosen deck scope:
 * - `'builtin'`: system/built-in memes filtered by `playersMode` & `packId`
 * - `'uploads'`: strictly user-uploaded meme photos
 * - `'library'`: photos loaded from the user's PhotoStudio Library
 * - `'custom'`: explicitly cherry-picked photos matching `chosenMemeIds` across any source
 * - `'album'`: non-trashed photos from the selected PhotoStudio Album
 */
export function resolveActiveMemeDeck({
  deckScope = 'builtin',
  playersMode = 'solo',
  packId = 'all',
  systemMemes = getDefaultSystemMemes(),
  uploadedMemes = [],
  chosenMemeIds = [],
  libraryMemes = [],
  albumMemes = [],
} = {}) {
  const systemList = Array.isArray(systemMemes) ? systemMemes : getDefaultSystemMemes();
  const uploadsList = Array.isArray(uploadedMemes) ? uploadedMemes.filter(Boolean) : [];
  const libList = Array.isArray(libraryMemes) ? libraryMemes.filter(Boolean) : [];
  const albumList = Array.isArray(albumMemes) ? albumMemes.filter(Boolean) : [];

  if (deckScope === 'uploads') {
    return uploadsList;
  }

  if (deckScope === 'library') {
    return libList;
  }

  if (deckScope === 'album') {
    return albumList;
  }

  if (deckScope === 'custom') {
    const idOrder = Array.isArray(chosenMemeIds) ? chosenMemeIds : [];
    if (idOrder.length === 0) {
      return [];
    }
    const catalogById = new Map();
    for (const item of [...uploadsList, ...libList, ...albumList, ...systemList]) {
      if (item?.id && !catalogById.has(item.id)) {
        catalogById.set(item.id, item);
      }
    }
    return idOrder.map((id) => catalogById.get(id)).filter(Boolean);
  }

  const mode = playersMode === 'duo' ? 'duo' : 'solo';
  return systemList.filter(
    (meme) =>
      (meme.players === mode || meme.players === 'both') &&
      (packId === 'all' || meme.packId === packId)
  );
}

/** Picks a random meme from `pool`, avoiding `excludeId` when `pool` has 2+ items. */
export function pickRandomMeme(pool, excludeId = null, rng = Math.random) {
  const items = Array.isArray(pool) ? pool.filter(Boolean) : [];
  if (items.length === 0) {
    return null;
  }
  if (items.length === 1) {
    return items[0];
  }
  const candidates = excludeId ? items.filter((item) => item.id !== excludeId) : items;
  const activeList = candidates.length > 0 ? candidates : items;
  const rawIndex = Math.floor(rng() * activeList.length);
  const index = Math.min(activeList.length - 1, Math.max(0, rawIndex));
  return activeList[index];
}

/**
 * Builds the exact `shotCount`-length reference meme queue for a capture run:
 * - `shotCount === 1`: picks `pinnedQueue[0]`, `selectedMeme`, or first pool item.
 * - `'same_meme'`: repeats `selectedMeme` (or first pinned/pool item).
 * - `'roulette'` with full `pinnedQueue` (`length >= shotCount`): locks the user's chosen
 *   pictures in exact order `#1 -> #2 -> #3...`.
 * - `'roulette'` with partial or empty `pinnedQueue`: locks pinned items (or staged
 *   `selectedMeme` as Shot #1), followed by shuffled distinct items from `pool`.
 */
export function buildMemeChallengeQueue({
  pool = [],
  shotCount = 1,
  stripMode = 'roulette',
  selectedMeme = null,
  pinnedQueue = [],
  rng = Math.random,
} = {}) {
  const count = Math.max(1, Number(shotCount) || 1);
  const normalizedPool = Array.isArray(pool) ? pool.filter(Boolean) : [];
  const normalizedPinned = Array.isArray(pinnedQueue) ? pinnedQueue.filter(Boolean) : [];

  if (count === 1) {
    const primary = normalizedPinned[0] ?? selectedMeme ?? normalizedPool[0] ?? SYSTEM_PHOTO_MEMES[0];
    return primary ? [primary] : [];
  }

  if (stripMode === 'same_meme') {
    const primary = selectedMeme ?? normalizedPinned[0] ?? normalizedPool[0] ?? SYSTEM_PHOTO_MEMES[0];
    return primary ? Array.from({ length: count }, () => primary) : [];
  }

  if (normalizedPinned.length >= count) {
    return normalizedPinned.slice(0, count);
  }

  if (normalizedPool.length === 0 && normalizedPinned.length === 0) {
    return [];
  }

  // Locked leading shots: either partial pinnedQueue from setup or the staged selectedMeme as Shot #1.
  const lockedPrefix =
    normalizedPinned.length > 0
      ? normalizedPinned
      : selectedMeme?.id
        ? [selectedMeme]
        : [];
  const lockedIds = new Set(lockedPrefix.map((item) => item.id).filter(Boolean));
  const remaining = normalizedPool.filter((item) => !lockedIds.has(item.id));

  // Fisher-Yates shuffle for fair non-repeating roulette order
  for (let i = remaining.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = remaining[i];
    remaining[i] = remaining[j];
    remaining[j] = tmp;
  }

  // Prefer distinct pose concepts first so photo & illustrated twins never repeat in one strip
  const seenConcepts = new Set();
  for (const locked of lockedPrefix) {
    if (locked?.conceptId) {
      seenConcepts.add(locked.conceptId);
    }
  }
  const distinctConceptItems = [];
  const duplicateConceptItems = [];
  for (const item of remaining) {
    if (item.conceptId && seenConcepts.has(item.conceptId)) {
      duplicateConceptItems.push(item);
    } else {
      if (item.conceptId) {
        seenConcepts.add(item.conceptId);
      }
      distinctConceptItems.push(item);
    }
  }

  const orderedUnique = [...lockedPrefix, ...distinctConceptItems, ...duplicateConceptItems];
  if (orderedUnique.length === 0) {
    return [];
  }
  return Array.from({ length: count }, (_, idx) => orderedUnique[idx % orderedUnique.length]);
}

function cleanTitleFromFilename(filename) {
  const stem = String(filename ?? '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!stem) {
    return 'Custom Meme';
  }
  return stem.slice(0, 48);
}

/** Validates a user-uploaded meme file and wraps it with a revocable `blob:` URL + raw Blob. */
export function createUploadedMemeEntry(file, { title = '', createObjectUrl = URL.createObjectURL } = {}) {
  if (!file || typeof file !== 'object') {
    throw new Error('Select an image file to use as a reference meme.');
  }

  const mime = String(file.type || '').toLowerCase();
  if (!MEME_UPLOAD_ALLOWED_MIMES.includes(mime)) {
    throw new Error('Unsupported file format. Choose a JPEG, PNG, WebP, or GIF image.');
  }

  if (typeof file.size === 'number' && file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Meme image must be 20 MB or smaller.');
  }

  if (typeof createObjectUrl !== 'function') {
    throw new Error('Browser file preview is unavailable.');
  }

  const objectUrl = createObjectUrl(file);
  const cleanTitle = String(title || '').trim() || cleanTitleFromFilename(file.name);

  return {
    id: `upload_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: cleanTitle,
    caption: 'Your uploaded photo',
    packId: 'custom',
    players: 'both',
    poseTip: 'Copy the pose in your photo.',
    imageUrl: objectUrl,
    blob: file,
    mimeType: mime,
    createdAt: Date.now(),
    source: 'upload',
    isObjectUrl: true,
    requiresCors: false,
  };
}

/** Validates a batch of user-uploaded meme files (up to `maxBatch`), preserving valid files and returning per-file errors. */
export function createUploadedMemeEntries(
  files,
  { title = '', createObjectUrl = URL.createObjectURL, maxBatch = 30 } = {}
) {
  const fileList = Array.from(files ?? []).filter(Boolean);
  const added = [];
  const errors = [];

  if (fileList.length === 0) {
    return { added, errors };
  }

  const slice = fileList.slice(0, maxBatch);
  if (fileList.length > maxBatch) {
    errors.push(`Only the first ${maxBatch} images were added in one batch.`);
  }

  const customBaseTitle = String(title || '').trim();
  slice.forEach((file, idx) => {
    try {
      const entryTitle = customBaseTitle
        ? slice.length > 1
          ? `${customBaseTitle} #${idx + 1}`
          : customBaseTitle
        : '';
      const entry = createUploadedMemeEntry(file, {
        title: entryTitle,
        createObjectUrl,
      });
      added.push(entry);
    } catch (err) {
      errors.push(`${file?.name || 'File'}: ${err?.message || 'Unable to load image.'}`);
    }
  });

  return { added, errors };
}

/** Wraps an existing PhotoStudio Library photo as a CORS-safe reference meme. */
export function createLibraryMemeEntry(photo) {
  if (!photo?.id) {
    return null;
  }
  const imageUrl = photo.viewUrl || photo.editedUrl || photo.originalUrl || photo.thumbnailUrl || '';
  if (!imageUrl) {
    return null;
  }

  return {
    id: `library_${photo.id}`,
    photoId: photo.id,
    title: cleanTitleFromFilename(photo.filename || 'Library Photo'),
    caption: photo.caption || 'From your PhotoStudio Library',
    packId: 'library',
    players: 'both',
    poseTip: 'Copy this photo from your library.',
    imageUrl,
    thumbnailUrl: photo.thumbnailUrl || imageUrl,
    source: 'library',
    isObjectUrl: false,
    requiresCors: /^https?:\/\//i.test(imageUrl),
  };
}

/**
 * Loads a meme's image into an `HTMLImageElement` suitable for `<canvas>.drawImage()`.
 * Sets `crossOrigin = "anonymous"` for remote URLs (e.g., Cloudinary Library photos)
 * so canvas exports are never tainted.
 */
export function loadMemeImage(meme, ImageCtor = globalThis.Image) {
  const src = meme?.imageUrl;
  if (!src) {
    return Promise.reject(new Error('Reference meme image is missing.'));
  }
  if (typeof ImageCtor !== 'function') {
    return Promise.reject(new Error('Image decoding is unavailable in this browser.'));
  }

  return new Promise((resolve, reject) => {
    const img = new ImageCtor();
    if (meme?.requiresCors || /^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          `Couldn't load "${meme?.title || 'that photo'}". Try another one or upload from your device.`
        )
      );
    img.src = src;
  });
}

/** Roving-focus keyboard handler for a horizontal tablist (Arrow keys, Home, End). */
export function handleTablistKeyDown(event, ids, activeId, onActivate) {
  const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
  if (!keys.includes(event.key) || ids.length === 0) {
    return;
  }
  event.preventDefault();
  const current = Math.max(0, ids.indexOf(activeId));
  let next = current;
  if (event.key === 'ArrowRight') next = (current + 1) % ids.length;
  if (event.key === 'ArrowLeft') next = (current - 1 + ids.length) % ids.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = ids.length - 1;
  onActivate(ids[next]);
  const tablist = event.currentTarget;
  const target = tablist?.querySelector?.(`[data-tab-id="${ids[next]}"]`);
  target?.focus?.();
}

/** Browser rasterizer: decodes the first frame of an image Blob and re-encodes it as PNG. */
export async function rasterizeBlobToPng(blob) {
  if (typeof document === 'undefined') {
    throw new Error('Image conversion is unavailable in this browser.');
  }

  let source = null;
  let width = 0;
  let height = 0;
  let cleanup = () => {};

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
    cleanup = () => bitmap.close?.();
  } else if (typeof URL?.createObjectURL === 'function' && typeof globalThis.Image === 'function') {
    const objectUrl = URL.createObjectURL(blob);
    cleanup = () => URL.revokeObjectURL?.(objectUrl);
    const img = await loadMemeImage({ imageUrl: objectUrl, title: 'GIF', requiresCors: false });
    source = img;
    width = img.naturalWidth || img.width || 0;
    height = img.naturalHeight || img.height || 0;
  } else {
    throw new Error('Image conversion is unavailable in this browser.');
  }

  try {
    if (width <= 0 || height <= 0) {
      throw new Error('Unable to read image dimensions for GIF conversion.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image conversion is unavailable in this browser.');
    }
    ctx.drawImage(source, 0, 0);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) {
      throw new Error('Unable to convert GIF to PNG.');
    }
    return png;
  } finally {
    cleanup();
  }
}

function safeMemeStem(title, idx) {
  return (
    String(title || `meme-${idx + 1}`)
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || `meme-${idx + 1}`
  );
}

/**
 * Prepares local uploaded memes for the Library presign/upload flow.
 * GIFs are rasterized to PNG (first frame) so the declared `mimeType` matches the bytes;
 * any file that cannot be converted is skipped with a warning instead of failing the batch.
 */
export async function prepareMemeUploadsForLibrary(
  items,
  { maxFiles = 25, rasterize = rasterizeBlobToPng } = {}
) {
  const all = (Array.isArray(items) ? items : []).filter((item) => item?.blob instanceof Blob);
  const capped = all.slice(0, maxFiles);
  const prepared = [];
  const warnings = [];
  if (all.length > maxFiles) {
    warnings.push(`Only the first ${maxFiles} photos can be saved at once. ${all.length - maxFiles} stayed on this device.`);
  }

  for (let idx = 0; idx < capped.length; idx += 1) {
    const item = capped[idx];
    let blob = item.blob;
    let mimeType = String(item.mimeType || blob.type || 'image/jpeg').toLowerCase();
    if (mimeType === 'image/gif') {
      try {
        blob = await rasterize(blob);
        mimeType = 'image/png';
      } catch {
        warnings.push(`Skipped "${item.title || 'GIF'}": this GIF could not be converted to PNG.`);
        continue;
      }
    }
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    prepared.push({
      item,
      blob,
      mimeType,
      filename: `${safeMemeStem(item.title, idx)}.${ext}`,
    });
  }

  return { prepared, warnings };
}
