import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FolderHeart,
  Heart,
  Images,
  Plus,
  Shuffle,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import {
  createLibraryMemeEntry,
  createUploadedMemeEntries,
  getDefaultSystemMemes,
  getMemePacksForPlayers,
  handleTablistKeyDown,
  MEME_UPLOAD_ALLOWED_MIMES,
  pickRandomMeme,
} from '../../lib/meme-presets';

const ITEMS_PER_PAGE = 5;

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

const PRESS_FX = `transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[1px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0`;

const SOURCE_TABS = [
  { id: 'builtin', label: 'Built-in', Icon: Sparkles },
  { id: 'library', label: 'Library', Icon: Images },
  { id: 'uploads', label: 'Uploads', Icon: Upload },
  { id: 'custom', label: 'My Mix', Icon: Heart },
];

export function BoothSetupPicPicker({
  headingId,
  headingRef,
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
}) {
  const api = useApiClient();
  const fileInputRef = useRef(null);

  const [librarySubView, setLibrarySubView] = useState('photos');
  const [currentPage, setCurrentPage] = useState(1);
  const [uploadErrors, setUploadErrors] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  const isMultiShot = shotCount > 1;
  const selectedList = useMemo(
    () => (Array.isArray(pickedPics) ? pickedPics.filter(Boolean).slice(0, shotCount) : []),
    [pickedPics, shotCount]
  );
  const filledCount = selectedList.length;
  const remainingCount = Math.max(0, shotCount - filledCount);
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
  const packLabelById = useMemo(() => {
    const map = new Map();
    for (const pack of packs) {
      map.set(pack.id, pack.label);
    }
    return map;
  }, [packs]);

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

  const sourceCounts = {
    builtin: visibleSystemMemes.length,
    library:
      librarySubView === 'albums' ? resolvedAlbumEntries.length : recentLibraryEntries.length,
    uploads: customMemes.length,
    custom: resolvedMyMix.length,
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [picSource, selectedPackId, librarySubView, activeAlbumId]);

  const totalPages = Math.max(1, Math.ceil(browsedItems.length / ITEMS_PER_PAGE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return browsedItems.slice(start, start + ITEMS_PER_PAGE);
  }, [browsedItems, safePage]);

  function getSelectedNumber(memeId) {
    const idx = selectedList.findIndex((item) => item?.id === memeId);
    return idx >= 0 ? idx + 1 : null;
  }

  function getItemMetaLabel(item) {
    if (item?.source === 'upload') {
      return 'Device upload';
    }
    if (item?.source === 'library') {
      return librarySubView === 'albums' ? 'Album photo' : 'Library photo';
    }
    return packLabelById.get(item?.packId) || 'Built-in';
  }

  function handleItemTap(meme) {
    if (!meme) {
      return;
    }
    if (!isMultiShot) {
      onPickSingle?.(meme, effectiveScope);
      return;
    }

    const existingIdx = selectedList.findIndex((item) => item?.id === meme.id);
    if (existingIdx >= 0) {
      const next = selectedList.filter((_, idx) => idx !== existingIdx);
      onChangePickedPics?.(next, effectiveScope);
      return;
    }

    if (selectedList.length < shotCount) {
      onChangePickedPics?.([...selectedList, meme], effectiveScope);
      return;
    }

    const next = [...selectedList.slice(0, shotCount - 1), meme];
    onChangePickedPics?.(next, effectiveScope);
  }

  function handleClearSelection() {
    onChangePickedPics?.([], effectiveScope);
  }

  function handleAutoFillRandom() {
    if (browsedItems.length === 0) {
      return;
    }
    if (!isMultiShot) {
      const rolled = pickRandomMeme(browsedItems, selectedList[0]?.id);
      if (rolled) {
        onPickSingle?.(rolled, effectiveScope);
      }
      return;
    }

    const base = isReadyToContinue ? [] : [...selectedList];
    const usedIds = new Set(base.map((item) => item.id));
    const pool = [...browsedItems];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const unused = pool.filter((item) => !usedIds.has(item.id));
    const orderedCandidates = [...unused, ...pool];
    let cursor = 0;

    while (base.length < shotCount && orderedCandidates.length > 0) {
      base.push(orderedCandidates[cursor % orderedCandidates.length]);
      cursor += 1;
    }
    onChangePickedPics?.(base, effectiveScope);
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
        const next = [...selectedList];
        for (const item of added) {
          if (next.length >= shotCount) {
            break;
          }
          if (!next.some((existing) => existing?.id === item.id)) {
            next.push(item);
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

  const sourceIds = SOURCE_TABS.map((t) => t.id);

  const multiShotStatusLine = isReadyToContinue
    ? 'Ready to preview on the next step.'
    : filledCount === 0
      ? `Pick ${shotCount} items below. Previews appear on the next step.`
      : `Pick ${remainingCount} more ${remainingCount === 1 ? 'item' : 'items'} below.`;

  return (
    <div data-setup-pic-picker="true" data-pic-source={picSource} className="space-y-4">
      {/* Unified Heading + Stats Line + Top-Right Random Action */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
          >
            {isMultiShot ? `Pick ${shotCount} photos in order` : 'Pick a photo to copy'}
          </h2>
          {isMultiShot ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[#6B1B3D]">
              <span data-setup-selection-count="true" className="font-extrabold tabular-nums">
                Selected: {filledCount}/{shotCount}
              </span>
              <span aria-hidden="true" className="text-[#9B5672]">
                ·
              </span>
              <span className="text-[#9B5672]">{multiShotStatusLine}</span>
              {filledCount > 0 ? (
                <button
                  type="button"
                  data-setup-clear-selection="true"
                  onClick={handleClearSelection}
                  className={`inline-flex min-h-11 items-center rounded-full px-2.5 text-xs font-extrabold text-[#6B1B3D] underline decoration-2 underline-offset-2 hover:bg-[#FBD9E5] ${PRESS_FX}`}
                >
                  Clear
                </button>
              ) : null}
            </div>
          ) : (
            <p className="text-sm font-semibold text-[#9B5672]">
              Pick an item below. You&apos;ll see its preview on the next step.
            </p>
          )}
        </div>

        <button
          type="button"
          data-setup-autofill-random={isMultiShot ? 'true' : undefined}
          data-setup-surprise-me={!isMultiShot ? 'true' : undefined}
          disabled={browsedItems.length === 0}
          onClick={handleAutoFillRandom}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
        >
          <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
          <span>
            {isMultiShot ? (isReadyToContinue ? 'Shuffle' : 'Fill random') : 'Pick random'}
          </span>
        </button>
      </div>

      {/* Full-Width 4-Tab Pill Source Switcher with Live Counts */}
      <div
        role="tablist"
        aria-label="Picture source"
        onKeyDown={(event) =>
          handleTablistKeyDown(event, sourceIds, picSource, (nextId) => onChangeSource?.(nextId))
        }
        className="grid grid-cols-2 gap-1 rounded-[20px] bg-[#FBD9E5] p-1 sm:grid-cols-4 sm:rounded-full"
      >
        {SOURCE_TABS.map(({ id, label, Icon }) => {
          const isSelected = picSource === id;
          const count = sourceCounts[id];
          const showCount =
            id !== 'library' || libraryQuery.isSuccess || libraryMemes.length > 0 || albumMemes.length > 0;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              data-setup-source-tab={id}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChangeSource?.(id)}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
                isSelected
                  ? 'border-2 border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                  : 'border-2 border-transparent hover:bg-[#FBC2D6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span className="truncate">{label}</span>
              {showCount ? (
                <span className="tabular-nums text-[#6B1B3D]/80">({count})</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Left-Aligned Sub-Filter Row */}
      {picSource === 'builtin' && packs.length > 0 ? (
        <div role="group" aria-label="Built-in meme packs" className="flex flex-wrap gap-1.5">
          {packs.map((pack) => {
            const active = selectedPackId === pack.id;
            return (
              <button
                key={pack.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectedPackIdChange?.(pack.id)}
                className={`inline-flex min-h-11 items-center rounded-full border-2 px-3.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'border-[#C43670] bg-[#F3CC97]'
                    : 'border-[#C43670]/35 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]'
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
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 px-3.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
              selectedPackId === 'all'
                ? 'border-[#C43670] bg-[#F3CC97]'
                : 'border-[#C43670]/35 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]'
            }`}
          >
            All
          </button>
        </div>
      ) : null}

      {picSource === 'library' ? (
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Library view"
            className="inline-flex items-center gap-1 rounded-full bg-[#FBD9E5] p-1"
          >
            <button
              type="button"
              aria-pressed={librarySubView === 'photos'}
              onClick={() => setLibrarySubView('photos')}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                librarySubView === 'photos'
                  ? 'border-2 border-[#C43670] bg-[#F3CC97]'
                  : 'border-2 border-transparent hover:bg-[#FBC2D6]'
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
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                librarySubView === 'albums'
                  ? 'border-2 border-[#C43670] bg-[#F3CC97]'
                  : 'border-2 border-transparent hover:bg-[#FBC2D6]'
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
                    className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 px-3 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                      isSelectedAlbum
                        ? 'border-[#C43670] bg-[#F3CC97]'
                        : 'border-[#C43670]/35 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]'
                    }`}
                  >
                    <span className="max-w-[150px] truncate">{album.title}</span>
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
            className={`flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-dashed border-[#C43670] px-3 py-2 transition-colors ${
              isDraggingFiles ? 'bg-[#FBC2D6]' : 'bg-[#FBD9E5]/70'
            }`}
          >
            <button
              type="button"
              data-setup-upload-trigger="true"
              onClick={() => fileInputRef.current?.click?.()}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              <Upload className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Add photos</span>
            </button>
            <span className="text-xs font-semibold text-[#6B1B3D]">
              JPEG, PNG, WebP, or GIF. Kept on this device.
            </span>
          </div>

          {uploadErrors.length > 0 ? (
            <div
              role="alert"
              className="space-y-1 rounded-[12px] bg-[#FBC2D6] px-3 py-2 text-xs font-semibold text-[#6B1B3D]"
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

      {/* Stats-Only Selectable List (Zero Image Previews — Visual Previews Appear on Next Step) */}
      {isLibraryLoading ? (
        <p role="status" className="py-10 text-center text-sm font-bold text-[#6B1B3D]">
          Loading your photos…
        </p>
      ) : isLibraryError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[#FBC2D6] px-3.5 py-2.5 text-xs font-bold text-[#6B1B3D]"
        >
          <span>Could not load photos right now.</span>
          <button
            type="button"
            onClick={() =>
              void (librarySubView === 'albums' ? albumDetailQuery.refetch() : libraryQuery.refetch())
            }
            className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
          >
            Retry
          </button>
        </div>
      ) : browsedItems.length === 0 ? (
        <div className="space-y-2 rounded-[16px] bg-[#FBD9E5]/70 px-4 py-8 text-center">
          <p className="text-sm font-extrabold text-[#6B1B3D]">
            {picSource === 'library'
              ? librarySubView === 'albums'
                ? albums.length === 0
                  ? 'No albums yet'
                  : 'This album is empty'
                : 'No photos in your Library yet'
              : picSource === 'uploads'
                ? 'No device photos added yet'
                : picSource === 'custom'
                  ? 'Nothing in My Mix yet'
                  : 'No poses in this pack'}
          </p>
          <p className="mx-auto max-w-sm text-xs font-semibold text-[#6B1B3D]">
            {picSource === 'uploads'
              ? 'Tap Add photos above, or switch to Built-in or Library.'
              : 'Try Built-in poses or add photos from your device.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div
            data-setup-pic-grid="true"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5"
          >
            {pagedItems.map((item) => {
              const slotNumber = getSelectedNumber(item.id);
              const isPicked = slotNumber !== null;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-setup-pic-tile={item.id}
                  data-shot-number={slotNumber ?? undefined}
                  aria-pressed={isPicked}
                  aria-label={
                    isPicked
                      ? isMultiShot
                        ? `${item.title}, shot #${slotNumber}. Tap to unselect`
                        : `${item.title}, selected`
                      : item.title
                  }
                  onClick={() => handleItemTap(item)}
                  className={`group flex min-h-11 flex-col overflow-hidden rounded-[14px] text-left text-[#6B1B3D] ${PRESS_FX} ${
                    isPicked
                      ? 'border-2 border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                      : 'border border-[#C43670]/40 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
                  }`}
                >
                  <span className="relative block aspect-square w-full overflow-hidden bg-[#1E1E20]">
                    <img
                      src={item.thumbnailUrl || item.imageUrl}
                      alt=""
                      loading="lazy"
                      crossOrigin={item.requiresCors ? 'anonymous' : undefined}
                      className="h-full w-full object-cover"
                    />
                    {isPicked ? (
                      <span
                        data-shot-badge={slotNumber}
                        aria-hidden="true"
                        className="absolute top-2 right-2 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-[#FBF4EB] bg-[#C43670] px-1.5 text-xs leading-none font-extrabold tabular-nums text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D]"
                      >
                        {slotNumber}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#C43670] bg-[#FBF4EB]/95 text-[#C43670]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </span>
                  <span className="block min-w-0 px-2.5 py-2">
                    <span className="block truncate text-xs font-extrabold text-[#6B1B3D]">
                      {item.title}
                    </span>
                    <span
                      className={`block truncate text-[11px] font-semibold ${
                        isPicked ? 'text-[#6B1B3D]/85' : 'text-[#9B5672]'
                      }`}
                    >
                      {getItemMetaLabel(item)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {totalPages > 1 ? (
            <nav
              aria-label="Photo list pagination"
              data-setup-pagination="true"
              className="flex items-center justify-between gap-2 pt-1"
            >
              <button
                type="button"
                disabled={safePage <= 1}
                aria-label="Previous page"
                onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <ChevronLeft className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <span
                data-setup-page-indicator="true"
                className="text-xs font-extrabold tabular-nums text-[#6B1B3D]"
              >
                Page {safePage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={safePage >= totalPages}
                aria-label="Next page"
                onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              </button>
            </nav>
          ) : null}
        </div>
      )}
    </div>
  );
}
