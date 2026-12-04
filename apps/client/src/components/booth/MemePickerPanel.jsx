import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FolderHeart,
  FolderPlus,
  Heart,
  Images,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import {
  createLibraryMemeEntry,
  createUploadedMemeEntries,
  getDefaultSystemMemes,
  getMemePacksForPlayers,
  handleTablistKeyDown,
  MEME_UPLOAD_ALLOWED_MIMES,
} from '../../lib/meme-presets';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

const PRESS_FX = `transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0`;

/** 4 equal single-row browse tabs (<=4 Miller's Law items; Library houses Recent Photos & Albums). */
const MEME_BROWSE_TABS = [
  { id: 'builtin', label: 'Built-in', icon: Sparkles },
  { id: 'uploads', label: 'Uploads', icon: Upload },
  { id: 'library', label: 'Library', icon: Images },
  { id: 'custom', label: 'My Mix', icon: Heart },
];

const MAX_ALBUM_SAVE_FILES = 25;

function StationeryEmptyAccent() {
  return (
    <svg
      width="48"
      height="38"
      viewBox="0 0 48 38"
      fill="none"
      aria-hidden="true"
      className="mx-auto mb-1.5"
    >
      <rect
        x="4"
        y="7"
        width="38"
        height="26"
        rx="9"
        fill="#FBF4EB"
        stroke="#C43670"
        strokeWidth="2"
      />
      <circle cx="17" cy="19" r="4" fill="#F3CC97" stroke="#C43670" strokeWidth="1.8" />
      <path
        d="M11 29L19 21L26 26L31 22L37 29"
        stroke="#6B1B3D"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M41 3L42.3 7L46 8.3L42.3 9.6L41 13.5L39.7 9.6L36 8.3L39.7 7L41 3Z"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MixToggle({ meme, isInMix, disabled, onToggle }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={isInMix}
      aria-label={`${isInMix ? 'Remove' : 'Add'} ${meme.title} ${isInMix ? 'from' : 'to'} My Mix`}
      title={isInMix ? 'Remove from My Mix' : 'Save to My Mix'}
      onClick={() => onToggle?.(meme)}
      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[12px] text-[#6B1B3D] ${PRESS_FX} ${
        isInMix ? 'bg-[#F3CC97]' : 'hover:bg-[#FBD9E5]'
      }`}
    >
      <Heart
        className={`h-4 w-4 text-[#C43670] ${isInMix ? 'fill-[#C43670]' : ''}`}
        aria-hidden="true"
      />
    </button>
  );
}

function MemeTile({
  meme,
  thumbUrl,
  isSelected,
  isInMix,
  disabled,
  onSelect,
  onToggleMix,
  onRemove,
  crossOrigin,
}) {
  return (
    <div
      data-meme-tile="true"
      className={`relative flex flex-col overflow-hidden rounded-[14px] transition-colors ${
        isSelected
          ? 'border-2 border-[#C43670] bg-[#F3CC97]'
          : 'border border-[#C43670]/35 bg-[#FBF4EB] hover:border-[#C43670]'
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={isSelected}
        aria-label={meme.title}
        onClick={() => onSelect?.(meme)}
        className={`flex min-h-11 flex-col text-left text-xs font-bold text-[#6B1B3D] ${FOCUS_RING}`}
      >
        <span className="relative block aspect-square w-full bg-[#1E1E20]">
          <img
            src={thumbUrl || meme.thumbnailUrl || meme.imageUrl}
            alt=""
            aria-hidden="true"
            crossOrigin={crossOrigin}
            className="h-full w-full object-cover"
          />
          {isSelected ? (
            <span
              aria-hidden="true"
              className="absolute top-1.5 left-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#C43670] bg-[#F3CC97] text-[#6B1B3D]"
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          ) : null}
        </span>
      </button>
      {typeof onRemove === 'function' ? (
        <button
          type="button"
          disabled={disabled}
          aria-label={`Remove ${meme.title}`}
          onClick={() => onRemove(meme.id)}
          className={`absolute top-1 right-1 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[#C43670] bg-[#FBF4EB]/95 text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
      <div className="flex items-center justify-between gap-1 pl-2">
        <button
          type="button"
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => onSelect?.(meme)}
          className="min-w-0 flex-1 truncate py-2 text-left text-xs font-bold text-[#6B1B3D]"
        >
          {meme.title}
        </button>
        <MixToggle meme={meme} isInMix={isInMix} disabled={disabled} onToggle={onToggleMix} />
      </div>
    </div>
  );
}

export function MemePickerPanel({
  playersMode = 'solo',
  shotCount = 1,
  stripMode = 'roulette',
  deckScope = 'builtin',
  browseTab = 'builtin',
  onBrowseTabChange,
  onActivateDeckScope,
  activeDeck = [],
  chosenMemeIds = [],
  onToggleChosenMeme,
  onClearChosenMix,
  selectedPackId = 'solo_photos',
  onSelectedPackIdChange,
  systemMemes = getDefaultSystemMemes(),
  selectedMeme,
  onSelectMeme,
  customMemes = [],
  onAddCustomMemes,
  onRemoveCustomMeme,
  onClearCustomMemes,
  albums = [],
  selectedMemeAlbumId = '',
  onSelectMemeAlbum,
  albumMemes = [],
  onLibraryMemesLoaded,
  libraryMemes = [],
  onSaveUploadsAsAlbum,
  saveUploadsAlbumState = { status: 'idle', message: '' },
  controlsLocked = false,
}) {
  const api = useApiClient();
  const fileInputRef = useRef(null);
  const uploadTriggerBtnRef = useRef(null);
  const clearAllBtnRef = useRef(null);
  const keepUploadsBtnRef = useRef(null);
  const customTitleId = useId();
  const saveAlbumTitleId = useId();
  const saveAlbumNoteId = useId();
  const clearAllDescId = useId();
  const tabsBaseId = useId();

  const [librarySubView, setLibrarySubView] = useState('photos');
  const [customTitle, setCustomTitle] = useState('');
  const [uploadErrors, setUploadErrors] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [showSaveAlbumForm, setShowSaveAlbumForm] = useState(false);
  const [saveAlbumTitle, setSaveAlbumTitle] = useState('Meme Challenge Pack');
  const [confirmingClearAll, setConfirmingClearAll] = useState(false);

  const normalizedBrowseTab = MEME_BROWSE_TABS.some((t) => t.id === browseTab)
    ? browseTab
    : browseTab === 'album'
      ? 'library'
      : 'builtin';

  useEffect(() => {
    if (browseTab === 'album') {
      setLibrarySubView('albums');
    }
  }, [browseTab]);

  useEffect(() => {
    if (customMemes.length === 0 && confirmingClearAll) {
      setConfirmingClearAll(false);
    }
  }, [customMemes.length, confirmingClearAll]);

  useEffect(() => {
    if (!confirmingClearAll) {
      return undefined;
    }
    keepUploadsBtnRef.current?.focus?.();
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setConfirmingClearAll(false);
        window.requestAnimationFrame(() => {
          clearAllBtnRef.current?.focus?.();
        });
      }
    }
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [confirmingClearAll]);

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
  const chosenSet = useMemo(() => new Set(chosenMemeIds), [chosenMemeIds]);

  const libraryQuery = useQuery({
    queryKey: ['photos', 'meme-challenge-picker'],
    queryFn: () => api.photos.list({ limit: 36, trashed: false }),
    enabled:
      normalizedBrowseTab === 'library' || chosenMemeIds.some((id) => id.startsWith('library_')),
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    const photos = libraryQuery.data?.photos;
    if (Array.isArray(photos) && photos.length > 0) {
      const entries = photos.map(createLibraryMemeEntry).filter(Boolean);
      onLibraryMemesLoaded?.(entries);
    }
  }, [libraryQuery.data, onLibraryMemesLoaded]);

  const albumDetailQuery = useQuery({
    queryKey: ['album', 'meme-challenge-deck', selectedMemeAlbumId],
    queryFn: () => api.albums.getById(selectedMemeAlbumId),
    enabled: Boolean(
      selectedMemeAlbumId && (normalizedBrowseTab === 'library' || deckScope === 'album')
    ),
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    if (albumDetailQuery.data?.photos) {
      const entries = albumDetailQuery.data.photos
        .filter((photo) => !photo.isTrashed)
        .map(createLibraryMemeEntry)
        .filter(Boolean);
      onSelectMemeAlbum?.(selectedMemeAlbumId, entries, albumDetailQuery.data.album?.title || '');
    }
  }, [albumDetailQuery.data, selectedMemeAlbumId, onSelectMemeAlbum]);

  function processUploadedFiles(files) {
    if (!files || files.length === 0) {
      return;
    }
    const { added, errors } = createUploadedMemeEntries(files, { title: customTitle });
    setUploadErrors(errors);
    if (added.length > 0) {
      onAddCustomMemes?.(added);
      setCustomTitle('');
    }
  }

  function handleFileSelected(event) {
    processUploadedFiles(event.target.files);
    event.target.value = '';
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDraggingFiles(false);
    if (controlsLocked) {
      return;
    }
    processUploadedFiles(event.dataTransfer?.files);
  }

  async function handleSaveAlbumSubmit(event) {
    event.preventDefault();
    const cleaned = saveAlbumTitle.trim();
    if (!cleaned || typeof onSaveUploadsAsAlbum !== 'function') {
      return;
    }
    const ok = await onSaveUploadsAsAlbum(cleaned);
    if (ok) {
      setShowSaveAlbumForm(false);
    }
  }

  function handleBrowseTabSelect(tabId) {
    if (controlsLocked) {
      return;
    }
    onBrowseTabChange?.(tabId);
  }

  const catalogById = useMemo(() => {
    const map = new Map();
    for (const item of [
      ...customMemes,
      ...libraryMemes,
      ...albumMemes,
      ...(Array.isArray(systemMemes) ? systemMemes : []),
      ...activeDeck,
    ]) {
      if (item?.id && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [customMemes, libraryMemes, albumMemes, systemMemes, activeDeck]);

  const resolvedChosenMemes = useMemo(
    () => chosenMemeIds.map((id) => catalogById.get(id)).filter(Boolean),
    [chosenMemeIds, catalogById]
  );

  const sourceIds = MEME_BROWSE_TABS.map((s) => s.id);
  const panelId = `${tabsBaseId}-panel`;
  const libraryPhotos = libraryQuery.data?.photos ?? [];

  const browsedScope =
    normalizedBrowseTab === 'library' && librarySubView === 'albums'
      ? 'album'
      : normalizedBrowseTab;
  const browsedPoolCount =
    browsedScope === 'builtin'
      ? visibleSystemMemes.length
      : browsedScope === 'uploads'
        ? customMemes.length
        : browsedScope === 'library'
          ? libraryMemes.length
          : browsedScope === 'album'
            ? albumMemes.length
            : resolvedChosenMemes.length;
  const isBrowsedScopeActive = deckScope === browsedScope;

  function handleTileSelect(meme, scopeForTile) {
    onSelectMeme?.(meme, scopeForTile);
  }

  return (
    <div data-meme-picker-panel="true" className="space-y-3 p-3.5">
      {/* 4 equal single-row browse tabs — browsing stays non-destructive */}
      <div className="space-y-2">
        <div
          role="tablist"
          aria-label="Meme deck source"
          onKeyDown={(event) =>
            handleTablistKeyDown(event, sourceIds, normalizedBrowseTab, handleBrowseTabSelect)
          }
          className="grid grid-cols-4 gap-1 rounded-[16px] bg-[#FBF4EB] p-1"
        >
          {MEME_BROWSE_TABS.map(({ id, label, icon: Icon }) => {
            const isSelected = normalizedBrowseTab === id;
            const countSuffix = id === 'custom' && resolvedChosenMemes.length > 0 ? ` (${resolvedChosenMemes.length})` : '';
            return (
              <button
                key={id}
                id={`${tabsBaseId}-tab-${id}`}
                data-tab-id={id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={panelId}
                tabIndex={isSelected ? 0 : -1}
                disabled={controlsLocked}
                onClick={() => handleBrowseTabSelect(id)}
                className={`inline-flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[14px] border-2 px-1 py-1 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
                  isSelected
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-transparent hover:bg-[#FBD9E5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                <span className="max-w-full truncate">
                  {label}
                  {countSuffix ? <span className="tabular-nums">{countSuffix}</span> : null}
                </span>
              </button>
            );
          })}
        </div>

        {/* Non-destructive pool switcher banner when browsing a populated source different from the active Roll pool */}
        {!isBrowsedScopeActive && browsedPoolCount > 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-[14px] bg-[#FBF4EB] px-2.5 py-1.5">
            <span className="min-w-0 truncate text-xs font-semibold text-[#6B1B3D]">
              Browsing ({browsedPoolCount}) · stage unchanged
            </span>
            <button
              type="button"
              disabled={controlsLocked}
              onClick={() => onActivateDeckScope?.(browsedScope)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-1 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
            >
              <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Use Pool</span>
            </button>
          </div>
        ) : null}

        {shotCount > 1 && stripMode === 'roulette' && activeDeck.length > 0 && activeDeck.length < shotCount ? (
          <p className="rounded-[14px] bg-[#FBF4EB] px-2.5 py-1.5 text-xs font-semibold text-[#6B1B3D]">
            Add {shotCount - activeDeck.length} more{' '}
            {shotCount - activeDeck.length === 1 ? 'photo' : 'photos'} to avoid repeats in a{' '}
            {shotCount}-shot strip.
          </p>
        ) : null}
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${tabsBaseId}-tab-${normalizedBrowseTab}`}
        className="space-y-3 border-t border-[#C43670]/25 pt-3"
      >
        {normalizedBrowseTab === 'custom' ? (
          <div data-my-mix-panel="true" className="space-y-2.5">
            {resolvedChosenMemes.length === 0 ? (
              <div className="rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                <StationeryEmptyAccent />
                <p className="text-sm font-extrabold text-[#6B1B3D]">Your custom Mix is empty</p>
                <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
                  Tap the heart icon on any Built-in, Upload, Library, or Album photo to build your custom deck.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5 lg:max-h-[300px] lg:overflow-y-auto lg:pr-0.5">
                  {resolvedChosenMemes.map((meme) => (
                    <MemeTile
                      key={meme.id}
                      meme={meme}
                      isSelected={selectedMeme?.id === meme.id}
                      isInMix
                      disabled={controlsLocked}
                      onSelect={(item) => handleTileSelect(item, 'custom')}
                      onToggleMix={onToggleChosenMeme}
                      crossOrigin={meme.requiresCors ? 'anonymous' : undefined}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  disabled={controlsLocked}
                  onClick={onClearChosenMix}
                  className={`inline-flex min-h-11 items-center rounded-[14px] px-2 text-xs font-bold text-[#6B1B3D] underline decoration-2 underline-offset-2 hover:bg-[#FBC2D6] ${PRESS_FX}`}
                >
                  Clear My Mix
                </button>
              </>
            )}
          </div>
        ) : normalizedBrowseTab === 'builtin' ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {[...packs, { id: 'all', label: 'All' }].map((pack) => {
                const active = selectedPackId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    disabled={controlsLocked}
                    aria-pressed={active}
                    onClick={() => onSelectedPackIdChange?.(pack.id)}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 px-3 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                      active
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    {pack.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 lg:max-h-[300px] lg:overflow-y-auto lg:pr-0.5">
              {visibleSystemMemes.map((meme) => (
                <MemeTile
                  key={meme.id}
                  meme={meme}
                  thumbUrl={meme.imageUrl}
                  isSelected={selectedMeme?.id === meme.id}
                  isInMix={chosenSet.has(meme.id)}
                  disabled={controlsLocked}
                  onSelect={(item) => handleTileSelect(item, 'builtin')}
                  onToggleMix={onToggleChosenMeme}
                />
              ))}
            </div>
          </div>
        ) : normalizedBrowseTab === 'uploads' ? (
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              aria-label="Upload custom meme images"
              accept={MEME_UPLOAD_ALLOWED_MIMES.join(',')}
              onChange={handleFileSelected}
              className="sr-only"
            />
            <div
              data-upload-dropzone="true"
              onDragOver={(event) => {
                event.preventDefault();
                if (!controlsLocked) {
                  setIsDraggingFiles(true);
                }
              }}
              onDragLeave={() => setIsDraggingFiles(false)}
              onDrop={handleDrop}
              className={`rounded-[16px] border border-dashed border-[#C43670] p-3 text-center transition-colors ${
                isDraggingFiles ? 'bg-[#FBC2D6]' : 'bg-[#FBF4EB]'
              }`}
            >
              <button
                ref={uploadTriggerBtnRef}
                data-meme-upload-trigger="true"
                type="button"
                disabled={controlsLocked}
                onClick={() => fileInputRef.current?.click?.()}
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] bg-[#FBD9E5] px-3 py-2 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
              >
                <Upload className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                <span>Upload Meme Photos (Multi-Select)</span>
              </button>
              <p className="mt-1.5 text-xs font-semibold text-[#6B1B3D]">
                Drop or select JPEG, PNG, WebP, or GIF · kept on this device only
              </p>
            </div>

            <div className="space-y-1">
              <label htmlFor={customTitleId} className="block text-xs font-bold text-[#6B1B3D]">
                Label for Next Upload (optional)
              </label>
              <input
                id={customTitleId}
                type="text"
                maxLength={48}
                disabled={controlsLocked}
                value={customTitle}
                placeholder="e.g. Reaction Pack"
                onChange={(event) => setCustomTitle(event.target.value)}
                className={`min-h-11 w-full rounded-[14px] border border-[#C43670]/60 bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus:border-[#C43670] ${FOCUS_RING} sm:text-xs`}
              />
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

            {customMemes.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#6B1B3D]">
                    Your uploads <span className="tabular-nums">({customMemes.length})</span>
                  </p>
                  {!confirmingClearAll ? (
                    <button
                      ref={clearAllBtnRef}
                      type="button"
                      disabled={controlsLocked}
                      onClick={() => setConfirmingClearAll(true)}
                      className={`inline-flex min-h-11 items-center rounded-[14px] px-2 text-xs font-bold text-[#6B1B3D] underline decoration-2 underline-offset-2 hover:bg-[#FBC2D6] ${PRESS_FX}`}
                    >
                      Clear All
                    </button>
                  ) : null}
                </div>

                {confirmingClearAll ? (
                  <div
                    role="alertdialog"
                    aria-label="Confirm clear all uploads"
                    aria-describedby={clearAllDescId}
                    data-clear-all-confirm="true"
                    className="space-y-2 rounded-[16px] border border-[#C43670] bg-[#FBC2D6] p-3 text-xs font-semibold text-[#6B1B3D]"
                  >
                    <p id={clearAllDescId}>
                      Remove all {customMemes.length} uploaded memes from this device? This can&rsquo;t be undone.
                    </p>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button
                        ref={keepUploadsBtnRef}
                        type="button"
                        onClick={() => {
                          setConfirmingClearAll(false);
                          window.requestAnimationFrame(() => {
                            clearAllBtnRef.current?.focus?.();
                          });
                        }}
                        className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                      >
                        Keep Uploads
                      </button>
                      <button
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => {
                          setConfirmingClearAll(false);
                          onClearCustomMemes?.();
                          window.requestAnimationFrame(() => {
                            uploadTriggerBtnRef.current?.focus?.();
                          });
                        }}
                        className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${PRESS_FX}`}
                      >
                        Remove All
                      </button>
                    </div>
                  </div>
                ) : null}

                <div
                  data-uploads-tile-grid="true"
                  className="grid grid-cols-2 gap-2.5 lg:max-h-[260px] lg:overflow-y-auto lg:pr-0.5"
                >
                  {customMemes.map((item) => (
                    <MemeTile
                      key={item.id}
                      meme={item}
                      thumbUrl={item.imageUrl}
                      isSelected={selectedMeme?.id === item.id}
                      isInMix={chosenSet.has(item.id)}
                      disabled={controlsLocked}
                      onSelect={(meme) => handleTileSelect(meme, 'uploads')}
                      onToggleMix={onToggleChosenMeme}
                      onRemove={onRemoveCustomMeme}
                    />
                  ))}
                </div>

                {typeof onSaveUploadsAsAlbum === 'function' ? (
                  <div className="space-y-2 border-t border-[#C43670]/25 pt-2.5">
                    {showSaveAlbumForm ? (
                      <form
                        onSubmit={(event) => void handleSaveAlbumSubmit(event)}
                        aria-describedby={saveAlbumNoteId}
                        className="space-y-2"
                      >
                        <label htmlFor={saveAlbumTitleId} className="block text-xs font-bold text-[#6B1B3D]">
                          Album Name
                        </label>
                        <input
                          id={saveAlbumTitleId}
                          type="text"
                          required
                          maxLength={120}
                          disabled={saveUploadsAlbumState.status === 'saving'}
                          value={saveAlbumTitle}
                          onChange={(event) => setSaveAlbumTitle(event.target.value)}
                          className={`min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-base font-semibold text-[#6B1B3D] ${FOCUS_RING} sm:text-xs`}
                        />
                        <p
                          id={saveAlbumNoteId}
                          data-save-album-disclosure="true"
                          className="text-xs font-semibold text-[#6B1B3D]"
                        >
                          Uploads up to {MAX_ALBUM_SAVE_FILES} memes to your cloud Library and counts
                          toward your 5 GB storage. GIFs are saved as still PNGs.
                          {customMemes.length > MAX_ALBUM_SAVE_FILES
                            ? ` Only the first ${MAX_ALBUM_SAVE_FILES} of ${customMemes.length} will be saved.`
                            : ''}
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={saveUploadsAlbumState.status === 'saving'}
                            onClick={() => setShowSaveAlbumForm(false)}
                            className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={saveUploadsAlbumState.status === 'saving'}
                            className={`inline-flex min-h-11 items-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#C43670] px-3 py-1.5 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
                          >
                            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {saveUploadsAlbumState.status === 'saving'
                                ? saveUploadsAlbumState.progressText || 'Saving…'
                                : 'Save Album'}
                            </span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        disabled={controlsLocked || saveUploadsAlbumState.status === 'saving'}
                        onClick={() => setShowSaveAlbumForm(true)}
                        className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                      >
                        <FolderPlus className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                        <span>Save Set as Album</span>
                      </button>
                    )}

                    {saveUploadsAlbumState.message ? (
                      <p
                        role={saveUploadsAlbumState.status === 'error' ? 'alert' : 'status'}
                        className={`flex items-start gap-1.5 rounded-[14px] border border-[#C43670]/60 px-2.5 py-2 text-xs font-semibold text-[#6B1B3D] ${
                          saveUploadsAlbumState.status === 'error' ? 'bg-[#FBC2D6]' : 'bg-[#FBF4EB]'
                        }`}
                      >
                        {saveUploadsAlbumState.status === 'error' ? (
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{saveUploadsAlbumState.message}</span>
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          /* Unified Library panel: Recent Photos | Albums */
          <div className="space-y-2.5">
            <div
              role="group"
              aria-label="Library view"
              className="grid grid-cols-2 gap-1.5 rounded-[14px] bg-[#FBF4EB] p-1"
            >
              <button
                type="button"
                disabled={controlsLocked}
                aria-pressed={librarySubView === 'photos'}
                onClick={() => setLibrarySubView('photos')}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 px-2.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  librarySubView === 'photos'
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-transparent hover:bg-[#FBD9E5]'
                }`}
              >
                <Images className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Recent Photos</span>
              </button>
              <button
                type="button"
                disabled={controlsLocked}
                aria-pressed={librarySubView === 'albums'}
                onClick={() => setLibrarySubView('albums')}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 px-2.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  librarySubView === 'albums'
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-transparent hover:bg-[#FBD9E5]'
                }`}
              >
                <FolderHeart className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Albums ({albums.length})</span>
              </button>
            </div>

            {librarySubView === 'photos' ? (
              libraryQuery.isLoading ? (
                <p role="status" className="py-5 text-center text-xs font-bold text-[#6B1B3D]">
                  Loading your library photos…
                </p>
              ) : libraryQuery.isError ? (
                <div
                  role="alert"
                  className="space-y-2 rounded-[16px] border border-[#C43670] bg-[#FBC2D6] p-3 text-xs font-semibold text-[#6B1B3D]"
                >
                  <p>Could not load photos from your library.</p>
                  <button
                    type="button"
                    onClick={() => void libraryQuery.refetch()}
                    className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                  >
                    Retry
                  </button>
                </div>
              ) : libraryPhotos.length === 0 ? (
                <div className="rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                  <StationeryEmptyAccent />
                  <p className="text-sm font-extrabold text-[#6B1B3D]">No library photos yet</p>
                  <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
                    Upload custom meme images or pick from Built-in packs to start posing.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[#6B1B3D]">
                    Latest {libraryPhotos.length} photos · tap any photo to stage it
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 lg:max-h-[280px] lg:overflow-y-auto lg:pr-0.5">
                    {libraryPhotos.map((photo) => {
                      const entry = createLibraryMemeEntry(photo);
                      if (!entry) {
                        return null;
                      }
                      return (
                        <MemeTile
                          key={photo.id}
                          meme={entry}
                          thumbUrl={entry.thumbnailUrl}
                          crossOrigin="anonymous"
                          isSelected={selectedMeme?.id === entry.id}
                          isInMix={chosenSet.has(entry.id)}
                          disabled={controlsLocked}
                          onSelect={(item) => handleTileSelect(item, 'library')}
                          onToggleMix={onToggleChosenMeme}
                        />
                      );
                    })}
                  </div>
                </>
              )
            ) : (
              <div className="space-y-2.5">
                {albums.length === 0 ? (
                  <div className="rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                    <StationeryEmptyAccent />
                    <p className="text-sm font-extrabold text-[#6B1B3D]">No albums yet</p>
                    <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
                      Upload meme photos and tap &ldquo;Save Set as Album&rdquo; to create a reusable meme deck.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5 lg:max-h-[200px] lg:overflow-y-auto lg:pr-0.5">
                    {albums.map((album) => {
                      const isActive = selectedMemeAlbumId === album.id;
                      return (
                        <button
                          key={album.id}
                          type="button"
                          disabled={controlsLocked}
                          aria-pressed={isActive}
                          onClick={() => {
                            onSelectMemeAlbum?.(album.id, null, album.title);
                          }}
                          className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] border-2 px-3 py-2 text-left text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                            isActive
                              ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                              : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <FolderHeart className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
                            <span className="truncate">{album.title}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-[#FBD9E5] px-2 py-0.5 text-xs font-bold tabular-nums text-[#6B1B3D]">
                            {album.photoCount ?? 0}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedMemeAlbumId && albumDetailQuery.isLoading ? (
                  <p role="status" className="text-center text-xs font-bold text-[#6B1B3D]">
                    Loading album photos…
                  </p>
                ) : selectedMemeAlbumId && albumDetailQuery.isError ? (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[#C43670] bg-[#FBC2D6] p-2.5 text-xs font-semibold text-[#6B1B3D]"
                  >
                    <span>Unable to load photos from this album.</span>
                    <button
                      type="button"
                      onClick={() => void albumDetailQuery.refetch()}
                      className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                    >
                      Retry
                    </button>
                  </div>
                ) : selectedMemeAlbumId && albumMemes.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2.5 border-t border-[#C43670]/25 pt-2.5 lg:max-h-[200px] lg:overflow-y-auto lg:pr-0.5">
                    {albumMemes.map((entry) => (
                      <MemeTile
                        key={entry.id}
                        meme={entry}
                        thumbUrl={entry.thumbnailUrl}
                        crossOrigin={entry.requiresCors ? 'anonymous' : undefined}
                        isSelected={selectedMeme?.id === entry.id}
                        isInMix={chosenSet.has(entry.id)}
                        disabled={controlsLocked}
                        onSelect={(item) => handleTileSelect(item, 'album')}
                        onToggleMix={onToggleChosenMeme}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
