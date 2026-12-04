import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  Check,
  FolderHeart,
  Images,
  Shuffle,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import {
  createLibraryMemeEntry,
  createUploadedMemeEntries,
  getDefaultSystemMemes,
  getMemePacksForPlayers,
  MEME_UPLOAD_ALLOWED_MIMES,
  pickRandomMeme,
} from '../../lib/meme-presets';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

const PRESS_FX = `transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0`;

function buildNormalizedSlots(pickedPics, shotCount) {
  const count = Math.max(1, Number(shotCount) || 1);
  return Array.from({ length: count }, (_, idx) => pickedPics?.[idx] ?? null);
}

export function BoothSetupPicPicker({
  picSource = 'builtin',
  playersMode = 'solo',
  shotCount = 1,
  pickedPics = [],
  systemMemes = getDefaultSystemMemes(),
  selectedPackId = 'solo_photos',
  onSelectedPackIdChange,
  customMemes = [],
  onAddCustomMemes,
  albums = [],
  selectedMemeAlbumId = '',
  onSelectMemeAlbum,
  albumMemes = [],
  libraryMemes = [],
  onLibraryMemesLoaded,
  chosenMemeIds = [],
  onChangeSource,
  onPickSingle,
  onChangePickedPics,
  onContinue,
}) {
  const api = useApiClient();
  const fileInputRef = useRef(null);

  const [librarySubView, setLibrarySubView] = useState('photos');
  const [uploadErrors, setUploadErrors] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  const isMultiShot = shotCount > 1;
  const slots = useMemo(() => buildNormalizedSlots(pickedPics, shotCount), [pickedPics, shotCount]);
  const filledCount = slots.filter(Boolean).length;
  const remainingCount = Math.max(0, shotCount - filledCount);
  const nextOpenIndex = slots.findIndex((item) => !item);
  const isReadyToContinue = filledCount >= shotCount;

  const activeAlbumId =
    selectedMemeAlbumId || (librarySubView === 'albums' && albums[0]?.id ? albums[0].id : '');

  const libraryQuery = useQuery({
    queryKey: ['photos', 'meme-challenge-picker'],
    queryFn: () => api.photos.list({ limit: 36, trashed: false }),
    enabled: picSource === 'library' || chosenMemeIds.some((id) => id.startsWith('library_')),
    staleTime: 60_000,
    retry: false,
  });

  const recentLibraryEntries = useMemo(() => {
    const photos = libraryQuery.data?.photos;
    if (Array.isArray(photos)) {
      return photos.map(createLibraryMemeEntry).filter(Boolean);
    }
    return Array.isArray(libraryMemes) ? libraryMemes : [];
  }, [libraryQuery.data, libraryMemes]);

  useEffect(() => {
    const photos = libraryQuery.data?.photos;
    if (Array.isArray(photos) && photos.length > 0) {
      const entries = photos.map(createLibraryMemeEntry).filter(Boolean);
      onLibraryMemesLoaded?.(entries);
    }
  }, [libraryQuery.data, onLibraryMemesLoaded]);

  const albumDetailQuery = useQuery({
    queryKey: ['album', 'meme-challenge-deck', activeAlbumId],
    queryFn: () => api.albums.getById(activeAlbumId),
    enabled: Boolean(picSource === 'library' && librarySubView === 'albums' && activeAlbumId),
    staleTime: 60_000,
    retry: false,
  });

  const resolvedAlbumEntries = useMemo(() => {
    const photos = albumDetailQuery.data?.photos;
    if (Array.isArray(photos)) {
      return photos
        .filter((photo) => !photo.isTrashed)
        .map(createLibraryMemeEntry)
        .filter(Boolean);
    }
    return Array.isArray(albumMemes) ? albumMemes : [];
  }, [albumDetailQuery.data, albumMemes]);

  useEffect(() => {
    if (activeAlbumId && albumDetailQuery.data?.photos) {
      const entries = albumDetailQuery.data.photos
        .filter((photo) => !photo.isTrashed)
        .map(createLibraryMemeEntry)
        .filter(Boolean);
      onSelectMemeAlbum?.(activeAlbumId, entries, albumDetailQuery.data.album?.title || '');
    }
  }, [activeAlbumId, albumDetailQuery.data, onSelectMemeAlbum]);

  const packs = getMemePacksForPlayers(playersMode);
  const visibleSystemMemes = useMemo(
    () =>
      (Array.isArray(systemMemes) ? systemMemes : []).filter(
        (meme) =>
          (meme.players === playersMode || meme.players === 'both') &&
          (selectedPackId === 'all' || meme.packId === selectedPackId)
      ),
    [systemMemes, playersMode, selectedPackId]
  );

  const catalogById = useMemo(() => {
    const map = new Map();
    for (const item of [
      ...customMemes,
      ...recentLibraryEntries,
      ...resolvedAlbumEntries,
      ...(Array.isArray(systemMemes) ? systemMemes : []),
    ]) {
      if (item?.id && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [customMemes, recentLibraryEntries, resolvedAlbumEntries, systemMemes]);

  const resolvedMyMix = useMemo(
    () => chosenMemeIds.map((id) => catalogById.get(id)).filter(Boolean),
    [chosenMemeIds, catalogById]
  );

  const effectiveScope =
    picSource === 'library' && librarySubView === 'albums' ? 'album' : picSource;

  const browsedItems = useMemo(() => {
    if (picSource === 'uploads') {
      return customMemes;
    }
    if (picSource === 'library') {
      return librarySubView === 'albums' ? resolvedAlbumEntries : recentLibraryEntries;
    }
    if (picSource === 'custom') {
      return resolvedMyMix;
    }
    return visibleSystemMemes;
  }, [
    picSource,
    librarySubView,
    customMemes,
    resolvedAlbumEntries,
    recentLibraryEntries,
    resolvedMyMix,
    visibleSystemMemes,
  ]);

  function getSlotNumbersForMeme(memeId) {
    const numbers = [];
    slots.forEach((slotItem, idx) => {
      if (slotItem?.id === memeId) {
        numbers.push(idx + 1);
      }
    });
    return numbers;
  }

  function handleTileTap(meme) {
    if (!meme) {
      return;
    }
    if (!isMultiShot) {
      onPickSingle?.(meme, effectiveScope);
      return;
    }

    const next = [...slots];
    const targetIdx = nextOpenIndex >= 0 ? nextOpenIndex : shotCount - 1;
    next[targetIdx] = meme;
    onChangePickedPics?.(next, effectiveScope);
  }

  function handleRemoveSlot(slotIndex) {
    const next = [...slots];
    next[slotIndex] = null;
    onChangePickedPics?.(next, effectiveScope);
  }

  function handleClearSlots() {
    onChangePickedPics?.(Array(shotCount).fill(null), effectiveScope);
  }

  function handleAutoFillRandom() {
    if (browsedItems.length === 0) {
      return;
    }
    if (!isMultiShot) {
      const rolled = pickRandomMeme(browsedItems, slots[0]?.id);
      if (rolled) {
        onPickSingle?.(rolled, effectiveScope);
      }
      return;
    }

    const baseSlots = isReadyToContinue ? Array(shotCount).fill(null) : [...slots];
    const usedIds = new Set(baseSlots.filter(Boolean).map((item) => item.id));
    const pool = [...browsedItems];
    // Fisher-Yates shuffle a copy for fair random autofill
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const unused = pool.filter((item) => !usedIds.has(item.id));
    const orderedCandidates = [...unused, ...pool];
    let candidateCursor = 0;

    for (let idx = 0; idx < shotCount; idx += 1) {
      if (!baseSlots[idx] && orderedCandidates.length > 0) {
        baseSlots[idx] = orderedCandidates[candidateCursor % orderedCandidates.length];
        candidateCursor += 1;
      }
    }
    onChangePickedPics?.(baseSlots, effectiveScope);
  }

  function processUploadedFiles(files) {
    if (!files || files.length === 0) {
      return;
    }
    const { added, errors } = createUploadedMemeEntries(files);
    setUploadErrors(errors);
    if (added.length > 0) {
      onAddCustomMemes?.(added);
      if (isMultiShot) {
        const next = [...slots];
        let addedCursor = 0;
        for (let idx = 0; idx < shotCount && addedCursor < added.length; idx += 1) {
          if (!next[idx]) {
            next[idx] = added[addedCursor];
            addedCursor += 1;
          }
        }
        onChangePickedPics?.(next, 'uploads');
      }
    }
  }

  function handleFileSelected(event) {
    processUploadedFiles(event.target.files);
    event.target.value = '';
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDraggingFiles(false);
    processUploadedFiles(event.dataTransfer?.files);
  }

  const isLibraryLoading =
    picSource === 'library' &&
    ((librarySubView === 'photos' && libraryQuery.isLoading) ||
      (librarySubView === 'albums' && Boolean(activeAlbumId) && albumDetailQuery.isLoading));
  const isLibraryError =
    picSource === 'library' &&
    ((librarySubView === 'photos' && libraryQuery.isError) ||
      (librarySubView === 'albums' && Boolean(activeAlbumId) && albumDetailQuery.isError));

  return (
    <div data-setup-pic-picker="true" data-pic-source={picSource} className="space-y-4">
      {/* Multi-shot numbered slot tray (#1, #2, #3...) */}
      {isMultiShot ? (
        <div
          data-setup-shot-slots="true"
          className="space-y-3 rounded-[16px] bg-[#FBD9E5] p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold tabular-nums text-[#6B1B3D]">
              Shot Order ({filledCount} of {shotCount} chosen)
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-setup-autofill-random="true"
                disabled={browsedItems.length === 0}
                onClick={handleAutoFillRandom}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>{isReadyToContinue ? 'Shuffle All' : 'Auto-fill Random'}</span>
              </button>
              {filledCount > 0 ? (
                <button
                  type="button"
                  onClick={handleClearSlots}
                  className={`inline-flex min-h-11 items-center rounded-[14px] px-2.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] underline decoration-2 underline-offset-2 hover:bg-[#FBC2D6] ${PRESS_FX}`}
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          <div
            role="list"
            aria-label="Chosen pics in capture order"
            className={`grid gap-2 ${shotCount === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}
          >
            {slots.map((slotItem, idx) => {
              const isNextTarget = idx === nextOpenIndex;
              return (
                <div
                  key={idx}
                  role="listitem"
                  data-shot-slot={idx + 1}
                  className={`relative flex min-h-[76px] items-center gap-2 rounded-[14px] p-2 ${
                    slotItem
                      ? 'border-2 border-[#C43670] bg-[#FBF4EB]'
                      : isNextTarget
                        ? 'border-2 border-dashed border-[#C43670] bg-[#F3CC97]'
                        : 'border-2 border-dashed border-[#9B5672] bg-[#FBF4EB]'
                  }`}
                >
                  {slotItem ? (
                    <>
                      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[12px] border border-[#C43670] bg-[#1E1E20]">
                        <img
                          src={slotItem.thumbnailUrl || slotItem.imageUrl}
                          alt=""
                          aria-hidden="true"
                          crossOrigin={slotItem.requiresCors ? 'anonymous' : undefined}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute top-0.5 left-0.5 rounded-full bg-[#F3CC97] px-1.5 py-0.5 text-xs leading-none font-extrabold tabular-nums text-[#6B1B3D]">
                          #{idx + 1}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs font-extrabold text-[#6B1B3D]">
                        {slotItem.title}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove Shot #${idx + 1}: ${slotItem.title}`}
                        onClick={() => handleRemoveSlot(idx)}
                        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[12px] text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <div className="flex w-full flex-col items-center justify-center py-1 text-center">
                      <span className="text-xs font-extrabold tabular-nums text-[#6B1B3D]">
                        Shot #{idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-[#6B1B3D]">
                        {isNextTarget ? 'Tap a pic below' : 'Open'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[#FBD9E5] px-3.5 py-2.5">
          <p className="text-xs font-bold text-[#6B1B3D]">
            Tap any picture below to copy it and move straight to Timer.
          </p>
          <button
            type="button"
            data-setup-surprise-me="true"
            disabled={browsedItems.length === 0}
            onClick={handleAutoFillRandom}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
          >
            <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Surprise Me</span>
          </button>
        </div>
      )}

      {/* Source-specific controls */}
      {picSource === 'builtin' ? (
        <div role="group" aria-label="Built-in meme packs" className="flex flex-wrap gap-1.5">
          {packs.map((pack) => {
            const active = selectedPackId === pack.id;
            return (
              <button
                key={pack.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectedPackIdChange?.(pack.id)}
                className={`inline-flex min-h-11 items-center rounded-full border-2 px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                }`}
              >
                {pack.label}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={selectedPackId === 'all'}
            onClick={() => onSelectedPackIdChange?.('all')}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
              selectedPackId === 'all'
                ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
            }`}
          >
            All
          </button>
        </div>
      ) : null}

      {picSource === 'library' ? (
        <div className="space-y-2.5">
          <div
            role="group"
            aria-label="Library view"
            className="grid grid-cols-2 gap-1.5 rounded-[16px] bg-[#FBD9E5] p-1"
          >
            <button
              type="button"
              aria-pressed={librarySubView === 'photos'}
              onClick={() => setLibrarySubView('photos')}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
                librarySubView === 'photos'
                  ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                  : 'border-transparent hover:bg-[#FBC2D6]'
              }`}
            >
              <Images className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Recent Photos</span>
            </button>
            <button
              type="button"
              aria-pressed={librarySubView === 'albums'}
              onClick={() => {
                setLibrarySubView('albums');
                if (!selectedMemeAlbumId && albums[0]?.id) {
                  onSelectMemeAlbum?.(albums[0].id, albumMemes, albums[0].title || '');
                }
              }}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
                librarySubView === 'albums'
                  ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                  : 'border-transparent hover:bg-[#FBC2D6]'
              }`}
            >
              <FolderHeart className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Albums ({albums.length})</span>
            </button>
          </div>

          {librarySubView === 'albums' && albums.length > 0 ? (
            <div role="group" aria-label="Choose an album" className="flex flex-wrap gap-1.5">
              {albums.map((album) => {
                const isSelectedAlbum = activeAlbumId === album.id;
                return (
                  <button
                    key={album.id}
                    type="button"
                    aria-pressed={isSelectedAlbum}
                    onClick={() => onSelectMemeAlbum?.(album.id, [], album.title || '')}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                      isSelectedAlbum
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    <span className="max-w-[160px] truncate">{album.title}</span>
                    {typeof album.photoCount === 'number' ? (
                      <span className="tabular-nums">({album.photoCount})</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {picSource === 'uploads' ? (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={MEME_UPLOAD_ALLOWED_MIMES.join(',')}
            onChange={handleFileSelected}
            className="hidden"
            aria-label="Upload pictures to copy"
          />
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setIsDraggingFiles(true);
            }}
            onDragLeave={() => setIsDraggingFiles(false)}
            onDrop={handleDrop}
            className={`rounded-[16px] border-2 border-dashed border-[#C43670] p-3 text-center transition-colors ${
              isDraggingFiles ? 'bg-[#FBC2D6]' : 'bg-[#FBD9E5]'
            }`}
          >
            <button
              type="button"
              data-setup-upload-trigger="true"
              onClick={() => fileInputRef.current?.click?.()}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              <Upload className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
              <span>Choose Photos from Device</span>
            </button>
            <p className="mt-1.5 text-xs font-semibold text-[#6B1B3D]">
              JPEG, PNG, WebP, or GIF · kept on this device only
            </p>
          </div>

          {uploadErrors.length > 0 ? (
            <div
              role="alert"
              className="space-y-1 rounded-[14px] bg-[#FBC2D6] px-3 py-2 text-xs font-semibold text-[#6B1B3D]"
            >
              {uploadErrors.map((msg, i) => (
                <p key={i} className="flex items-start gap-1.5">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{msg}</span>
                </p>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Thumbnail Grid / Loading / Error / Empty states */}
      {isLibraryLoading ? (
        <p role="status" className="py-8 text-center text-sm font-bold text-[#6B1B3D]">
          Loading your photos…
        </p>
      ) : isLibraryError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[#FBC2D6] p-3.5 text-xs font-bold text-[#6B1B3D]"
        >
          <span>Could not load photos right now.</span>
          <button
            type="button"
            onClick={() =>
              void (librarySubView === 'albums' ? albumDetailQuery.refetch() : libraryQuery.refetch())
            }
            className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
          >
            Retry
          </button>
        </div>
      ) : browsedItems.length === 0 ? (
        <div className="space-y-3 rounded-[16px] bg-[#FBD9E5] p-5 text-center">
          <p className="text-sm font-extrabold text-[#6B1B3D]">
            {picSource === 'library'
              ? librarySubView === 'albums'
                ? albums.length === 0
                  ? 'No albums in your Library yet'
                  : 'This album has no photos yet'
                : 'No photos in your Library yet'
              : picSource === 'uploads'
                ? 'No device photos uploaded yet'
                : picSource === 'custom'
                  ? 'Your custom Mix is empty'
                  : 'No built-in memes in this pack'}
          </p>
          <p className="mx-auto max-w-md text-xs leading-relaxed font-semibold text-[#6B1B3D]">
            {picSource === 'uploads'
              ? 'Choose photos above from your device, or switch to Built-in packs or Library.'
              : 'Pick from Built-in meme packs or upload photos from your device instead.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {picSource !== 'builtin' ? (
              <button
                type="button"
                onClick={() => onChangeSource?.('builtin')}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Use Built-in Memes</span>
              </button>
            ) : null}
            {picSource !== 'uploads' ? (
              <button
                type="button"
                onClick={() => onChangeSource?.('uploads')}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <Upload className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Upload from Device</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div
          data-setup-pic-grid="true"
          className="grid max-h-[320px] grid-cols-2 gap-2.5 overflow-y-auto pr-0.5 sm:grid-cols-3"
        >
          {browsedItems.map((item) => {
            const slotNumbers = getSlotNumbersForMeme(item.id);
            const isPicked = slotNumbers.length > 0;
            return (
              <button
                key={item.id}
                type="button"
                data-setup-pic-tile={item.id}
                aria-pressed={isPicked}
                onClick={() => handleTileTap(item)}
                className={`group flex min-h-11 flex-col overflow-hidden rounded-[16px] border-2 text-left text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX} ${
                  isPicked
                    ? 'border-[#C43670] bg-[#F3CC97]'
                    : 'border-[#C43670] bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                }`}
              >
                <span className="relative block aspect-square w-full bg-[#1E1E20]">
                  <img
                    src={item.thumbnailUrl || item.imageUrl}
                    alt=""
                    aria-hidden="true"
                    crossOrigin={item.requiresCors ? 'anonymous' : undefined}
                    className="h-full w-full object-cover"
                  />
                  {isPicked ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                      <span>{slotNumbers.map((n) => `#${n}`).join(', ')}</span>
                    </span>
                  ) : null}
                </span>
                <span className="line-clamp-2 px-2.5 py-2 text-xs leading-snug font-extrabold text-[#6B1B3D]">
                  {item.title}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Multi-shot primary Continue CTA */}
      {isMultiShot ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs font-bold tabular-nums text-[#6B1B3D]">
            {isReadyToContinue
              ? `All ${shotCount} pics locked in order — ready for Timer.`
              : `Pick ${remainingCount} more ${remainingCount === 1 ? 'pic' : 'pics'} (or tap Auto-fill Random).`}
          </p>
          <button
            type="button"
            data-setup-continue-pics="true"
            disabled={!isReadyToContinue}
            onClick={() => onContinue?.(slots.filter(Boolean), effectiveScope)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2.5 text-sm font-extrabold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`}
          >
            <span>Continue to Timer</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
