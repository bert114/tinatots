import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderHeart,
  FolderPlus,
  Heart,
  ImageOff,
  Images,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  X,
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

const ITEMS_PER_PAGE = 6;
const MAX_ALBUM_SAVE_FILES = 25;

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

const INSET_FOCUS_RING =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C43670]';

const PRESS_FX = `transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0`;

/** Canonical 4-tab order matching BoothSetupPicPicker: Built-in | Library | Uploads | My Mix. */
const MEME_BROWSE_TABS = [
  { id: 'builtin', label: 'Built-in', icon: Sparkles },
  { id: 'library', label: 'Library', icon: Images },
  { id: 'uploads', label: 'Uploads', icon: Upload },
  { id: 'custom', label: 'My Mix', icon: Heart },
];

const TAB_HELP_COPY = {
  builtin:
    'Ready-made solo & duo poses to copy beside your camera. Tap the heart on any photo to save it to My Mix.',
  library:
    'Photos and albums already saved in your PhotoStudio vault. Tap the heart to pin favorites to My Mix.',
  uploads:
    'Photos saved locally in this browser (no cloud quota used until you choose Save set as album).',
  custom:
    'Your hearted favorites from any tab — tap the heart on any photo to add or remove it here.',
};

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

function MixToggle({ meme, isInMix, isSelected, disabled, onToggle }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={isInMix}
      aria-label={`${isInMix ? 'Remove' : 'Add'} ${meme.title} ${isInMix ? 'from' : 'to'} My Mix`}
      title={isInMix ? 'Remove from My Mix' : 'Save to My Mix'}
      onClick={() => onToggle?.(meme)}
      className={`absolute right-0.5 bottom-0.5 z-10 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[12px] text-[#6B1B3D] transition-colors active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-55 motion-reduce:transition-none motion-reduce:active:translate-y-0 ${INSET_FOCUS_RING} ${
        isInMix ? (isSelected ? 'bg-[#FBF4EB]' : 'bg-[#F3CC97]') : 'hover:bg-[#FBD9E5]'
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
  const [isBroken, setIsBroken] = useState(false);
  const resolvedSrc = thumbUrl || meme.thumbnailUrl || meme.imageUrl || '';

  return (
    <div
      data-meme-tile="true"
      className={`relative flex flex-col rounded-[14px] border-2 transition-colors ${
        isSelected
          ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
          : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={isSelected}
        aria-label={meme.title}
        onClick={() => onSelect?.(meme)}
        className={`flex min-h-11 w-full flex-col rounded-[12px] text-left text-xs font-bold text-[#6B1B3D] disabled:cursor-not-allowed disabled:opacity-55 ${INSET_FOCUS_RING}`}
      >
        <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-t-[12px] bg-[#1E1E20]">
          {resolvedSrc && !isBroken ? (
            <img
              src={resolvedSrc}
              alt=""
              aria-hidden="true"
              crossOrigin={crossOrigin}
              onError={() => setIsBroken(true)}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="flex flex-col items-center gap-1 px-2 text-center text-xs font-bold text-[#FBF4EB]">
              <ImageOff className="h-5 w-5 text-[#F3CC97]" aria-hidden="true" />
              <span>Preview unavailable</span>
            </span>
          )}
          {isSelected ? (
            <span
              aria-hidden="true"
              className="absolute top-1.5 left-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#F3CC97] text-[#6B1B3D]"
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          ) : null}
        </span>
        <span className="flex min-h-11 w-full min-w-0 items-center py-2 pr-12 pl-2.5">
          <span className="block truncate text-xs font-bold text-[#6B1B3D]">{meme.title}</span>
        </span>
      </button>
      {typeof onRemove === 'function' ? (
        <button
          type="button"
          disabled={disabled}
          aria-label={`Remove ${meme.title}`}
          onClick={() => onRemove(meme.id)}
          className={`absolute top-1 right-1 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
      <MixToggle
        meme={meme}
        isInMix={isInMix}
        isSelected={isSelected}
        disabled={disabled}
        onToggle={onToggleMix}
      />
    </div>
  );
}

function DrawerPagination({ safePage, totalPages, onPageChange }) {
  if (totalPages <= 1) {
    return null;
  }
  return (
    <nav
      aria-label="Pose list pagination"
      data-picker-pagination="true"
      className="flex items-center justify-between gap-2 pt-1"
    >
      <button
        type="button"
        disabled={safePage <= 1}
        aria-label="Previous page"
        onClick={() => onPageChange(Math.max(1, safePage - 1))}
        className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] disabled:shadow-none ${PRESS_FX}`}
      >
        <ChevronLeft className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
        <span>Prev</span>
      </button>
      <span className="text-xs font-extrabold tabular-nums text-[#6B1B3D]">
        Page {safePage} of {totalPages}
      </span>
      <button
        type="button"
        disabled={safePage >= totalPages}
        aria-label="Next page"
        onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
        className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] disabled:shadow-none ${PRESS_FX}`}
      >
        <span>Next</span>
        <ChevronRight className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
      </button>
    </nav>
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
  const clearAllDialogRef = useRef(null);
  const keepUploadsBtnRef = useRef(null);
  const customTitleId = useId();
  const saveAlbumTitleId = useId();
  const saveAlbumNoteId = useId();
  const clearAllDescId = useId();
  const albumSelectId = useId();
  const searchInputId = useId();
  const tabsBaseId = useId();

  const [librarySubView, setLibrarySubView] = useState('photos');
  const [customTitle, setCustomTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [uploadErrors, setUploadErrors] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [showSaveAlbumForm, setShowSaveAlbumForm] = useState(false);
  const [saveAlbumTitle, setSaveAlbumTitle] = useState('Meme Challenge Pack');
  const [saveAlbumValidationError, setSaveAlbumValidationError] = useState('');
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
    setCurrentPage(1);
    setSearchQuery('');
  }, [normalizedBrowseTab, selectedPackId, librarySubView, selectedMemeAlbumId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  useEffect(() => {
    if (customMemes.length === 0 && confirmingClearAll) {
      setConfirmingClearAll(false);
    }
  }, [customMemes.length, confirmingClearAll]);

  // Focus trap + Escape + outside click dismissal strictly confined to inline alertdialog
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
        return;
      }
      if (event.key === 'Tab' && clearAllDialogRef.current) {
        const focusables = Array.from(
          clearAllDialogRef.current.querySelectorAll('button:not([disabled])')
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey) {
          if (document.activeElement === first || !clearAllDialogRef.current.contains(document.activeElement)) {
            event.preventDefault();
            event.stopPropagation();
            last.focus();
          }
        } else if (document.activeElement === last || !clearAllDialogRef.current.contains(document.activeElement)) {
          event.preventDefault();
          event.stopPropagation();
          first.focus();
        }
      }
    }
    function handlePointerDown(event) {
      const dialogEl = clearAllDialogRef.current;
      const drawerEl = dialogEl?.closest('#meme-deck-drawer');
      if (dialogEl && drawerEl?.contains(event.target) && !dialogEl.contains(event.target)) {
        setConfirmingClearAll(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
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
    if (!cleaned) {
      setSaveAlbumValidationError('Please enter an album name.');
      return;
    }
    if (typeof onSaveUploadsAsAlbum !== 'function') {
      return;
    }
    setSaveAlbumValidationError('');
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
  const libraryPhotos = useMemo(() => libraryQuery.data?.photos ?? [], [libraryQuery.data]);
  const libraryEntries = useMemo(
    () => libraryPhotos.map(createLibraryMemeEntry).filter(Boolean),
    [libraryPhotos]
  );

  const resolvedAlbumEntries = useMemo(() => {
    if (!selectedMemeAlbumId || albumDetailQuery.isLoading || albumDetailQuery.isError) {
      return [];
    }
    if (Array.isArray(albumDetailQuery.data?.photos)) {
      return albumDetailQuery.data.photos
        .filter((photo) => !photo.isTrashed)
        .map(createLibraryMemeEntry)
        .filter(Boolean);
    }
    return Array.isArray(albumMemes) ? albumMemes : [];
  }, [
    selectedMemeAlbumId,
    albumDetailQuery.isLoading,
    albumDetailQuery.isError,
    albumDetailQuery.data,
    albumMemes,
  ]);

  const browsedScope =
    normalizedBrowseTab === 'library' && librarySubView === 'albums'
      ? 'album'
      : normalizedBrowseTab;
  const activePoolForSearch =
    browsedScope === 'builtin'
      ? visibleSystemMemes
      : browsedScope === 'uploads'
        ? customMemes
        : browsedScope === 'library'
          ? libraryEntries
          : browsedScope === 'album'
            ? resolvedAlbumEntries
            : resolvedChosenMemes;
  const browsedPoolCount = activePoolForSearch.length;
  const isBrowsedScopeActive = deckScope === browsedScope;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPool = useMemo(() => {
    if (!normalizedQuery) return activePoolForSearch;
    return activePoolForSearch.filter((item) =>
      `${item?.title || ''} ${item?.caption || ''}`.toLowerCase().includes(normalizedQuery)
    );
  }, [activePoolForSearch, normalizedQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredPool.length / ITEMS_PER_PAGE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pagedPool = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredPool.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredPool, safePage]);

  function handleTileSelect(meme, scopeForTile) {
    onSelectMeme?.(meme, scopeForTile);
  }

  const showSearchInput = activePoolForSearch.length > ITEMS_PER_PAGE;

  return (
    <div data-meme-picker-panel="true" className="space-y-3 p-3.5">
      {/* 4 equal single-row browse tabs — browsing stays strictly non-destructive */}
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
            const mixCount = id === 'custom' ? resolvedChosenMemes.length : 0;
            const accessibleLabel = mixCount > 0 ? `${label} (${mixCount})` : label;
            return (
              <button
                key={id}
                id={`${tabsBaseId}-tab-${id}`}
                data-tab-id={id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={panelId}
                aria-label={accessibleLabel}
                tabIndex={isSelected ? 0 : -1}
                disabled={controlsLocked}
                onClick={() => handleBrowseTabSelect(id)}
                className={`relative inline-flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[14px] border-2 px-1 py-1 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
                  isSelected
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-transparent hover:bg-[#FBD9E5]'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                  {mixCount > 0 ? (
                    <span
                      aria-hidden="true"
                      className="rounded-full bg-[#C43670] px-1.5 text-xs leading-tight font-extrabold tabular-nums text-[#FBF4EB]"
                    >
                      {mixCount}
                    </span>
                  ) : null}
                </span>
                <span className="max-w-full truncate leading-tight">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Non-destructive set switcher banner when browsing a populated source different from the active Roll set */}
        {!isBrowsedScopeActive && browsedPoolCount > 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-[14px] bg-[#FBF4EB] px-2.5 py-1.5">
            <span className="min-w-0 truncate text-xs font-semibold text-[#6B1B3D]">
              Previewing {browsedPoolCount} {browsedPoolCount === 1 ? 'photo' : 'photos'}
            </span>
            <button
              type="button"
              disabled={controlsLocked}
              onClick={() => onActivateDeckScope?.(browsedScope)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-1 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
            >
              <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Use this set</span>
            </button>
          </div>
        ) : null}

        {shotCount > 1 &&
        stripMode === 'roulette' &&
        activeDeck.length > 0 &&
        activeDeck.length < shotCount ? (
          <p className="rounded-[14px] bg-[#FBF4EB] px-2.5 py-1.5 text-xs font-semibold text-[#6B1B3D]">
            Add {shotCount - activeDeck.length} more so shots don&apos;t repeat in a {shotCount}
            -shot strip.
          </p>
        ) : null}
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${tabsBaseId}-tab-${normalizedBrowseTab}`}
        className="space-y-3 border-t-2 border-[#C43670]/25 pt-3"
      >
        <p data-picker-tab-help="true" className="text-xs font-semibold text-[#6B1B3D]">
          {TAB_HELP_COPY[normalizedBrowseTab] || TAB_HELP_COPY.builtin}
        </p>

        {showSearchInput ? (
          <div className="relative">
            <label htmlFor={searchInputId} className="sr-only">
              Search poses in this tab
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#C43670]"
              aria-hidden="true"
            />
            <input
              id={searchInputId}
              type="search"
              disabled={controlsLocked}
              value={searchQuery}
              placeholder={`Search ${activePoolForSearch.length} poses…`}
              onChange={(event) => setSearchQuery(event.target.value)}
              className={`min-h-11 w-full rounded-full border-2 border-[#9B5672] bg-[#FBF4EB] py-1.5 pr-3 pl-9 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus:border-[#C43670] sm:text-xs ${FOCUS_RING}`}
            />
          </div>
        ) : null}

        {normalizedBrowseTab === 'custom' ? (
          <div data-my-mix-panel="true" className="space-y-2.5">
            {resolvedChosenMemes.length === 0 ? (
              <div className="space-y-2.5 rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                <StationeryEmptyAccent />
                <div>
                  <p className="text-sm font-extrabold text-[#6B1B3D]">My Mix is empty</p>
                  <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
                    Tap the heart on any photo across Built-in, Library, or Uploads to collect
                    favorites here.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={controlsLocked}
                  onClick={() => handleBrowseTabSelect('builtin')}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>Browse Built-in poses</span>
                </button>
              </div>
            ) : filteredPool.length === 0 ? (
              <div className="space-y-2 rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                <p className="text-xs font-extrabold text-[#6B1B3D]">
                  No favorites match &ldquo;{searchQuery.trim()}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  {pagedPool.map((meme) => (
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
                <DrawerPagination
                  safePage={safePage}
                  totalPages={totalPages}
                  onPageChange={setCurrentPage}
                />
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

            {filteredPool.length === 0 ? (
              <div className="space-y-2 rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                <p className="text-xs font-extrabold text-[#6B1B3D]">
                  No poses match &ldquo;{searchQuery.trim()}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  {pagedPool.map((meme) => (
                    <MemeTile
                      key={meme.id}
                      meme={meme}
                      thumbUrl={meme.imageUrl}
                      crossOrigin={meme.requiresCors ? 'anonymous' : undefined}
                      isSelected={selectedMeme?.id === meme.id}
                      isInMix={chosenSet.has(meme.id)}
                      disabled={controlsLocked}
                      onSelect={(item) => handleTileSelect(item, 'builtin')}
                      onToggleMix={onToggleChosenMeme}
                    />
                  ))}
                </div>
                <DrawerPagination
                  safePage={safePage}
                  totalPages={totalPages}
                  onPageChange={setCurrentPage}
                />
              </>
            )}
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
                <span>Upload photos</span>
              </button>
              <p className="mt-1.5 text-xs font-semibold text-[#6B1B3D]">
                Drop or pick JPEG, PNG, WebP, or GIF. Saved in this browser.
              </p>
            </div>

            <div className="space-y-1">
              <label htmlFor={customTitleId} className="block text-xs font-bold text-[#6B1B3D]">
                Name for next upload (optional)
              </label>
              <input
                id={customTitleId}
                type="text"
                maxLength={48}
                disabled={controlsLocked}
                value={customTitle}
                placeholder="e.g. Reaction Pack"
                onChange={(event) => setCustomTitle(event.target.value)}
                className={`min-h-11 w-full rounded-[14px] border-2 border-[#9B5672] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus:border-[#C43670] ${FOCUS_RING} sm:text-xs`}
              />
            </div>

            {uploadErrors.length > 0 ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] py-2 pr-1.5 pl-3 text-xs font-semibold text-[#6B1B3D]"
              >
                <div className="min-w-0 space-y-1 py-1">
                  {uploadErrors.map((msg, i) => (
                    <p key={i} className="flex items-start gap-1.5">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{msg}</span>
                    </p>
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss upload errors"
                  onClick={() => setUploadErrors([])}
                  className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#F283AF]/45 ${PRESS_FX}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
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
                    ref={clearAllDialogRef}
                    role="alertdialog"
                    aria-modal="true"
                    aria-label="Confirm clear all uploads"
                    aria-describedby={clearAllDescId}
                    data-clear-all-confirm="true"
                    className="space-y-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] p-3 text-xs font-semibold text-[#6B1B3D]"
                  >
                    <p id={clearAllDescId}>
                      Delete all {customMemes.length} uploaded photos from this browser? You
                      can&rsquo;t undo this.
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
                        Keep them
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
                        Delete all
                      </button>
                    </div>
                  </div>
                ) : null}

                {filteredPool.length === 0 ? (
                  <div className="space-y-2 rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                    <p className="text-xs font-extrabold text-[#6B1B3D]">
                      No uploads match &ldquo;{searchQuery.trim()}&rdquo;
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                    >
                      Clear search
                    </button>
                  </div>
                ) : (
                  <>
                    <div data-uploads-tile-grid="true" className="grid grid-cols-2 gap-2.5">
                      {pagedPool.map((item) => (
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
                    <DrawerPagination
                      safePage={safePage}
                      totalPages={totalPages}
                      onPageChange={setCurrentPage}
                    />
                  </>
                )}

                {typeof onSaveUploadsAsAlbum === 'function' ? (
                  <div className="space-y-2 border-t-2 border-[#C43670]/25 pt-2.5">
                    {showSaveAlbumForm ? (
                      <form
                        noValidate
                        onSubmit={(event) => void handleSaveAlbumSubmit(event)}
                        aria-describedby={saveAlbumNoteId}
                        className="space-y-2"
                      >
                        <label
                          htmlFor={saveAlbumTitleId}
                          className="block text-xs font-bold text-[#6B1B3D]"
                        >
                          Album Name
                        </label>
                        <input
                          id={saveAlbumTitleId}
                          type="text"
                          required
                          maxLength={120}
                          disabled={saveUploadsAlbumState.status === 'saving'}
                          value={saveAlbumTitle}
                          onChange={(event) => {
                            setSaveAlbumTitle(event.target.value);
                            if (saveAlbumValidationError) setSaveAlbumValidationError('');
                          }}
                          className={`min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-base font-semibold text-[#6B1B3D] ${FOCUS_RING} sm:text-xs`}
                        />
                        {saveAlbumValidationError ? (
                          <p role="alert" className="text-xs font-extrabold text-[#6B1B3D]">
                            {saveAlbumValidationError}
                          </p>
                        ) : null}
                        <p
                          id={saveAlbumNoteId}
                          data-save-album-disclosure="true"
                          className="text-xs font-semibold text-[#6B1B3D]"
                        >
                          Uploads up to {MAX_ALBUM_SAVE_FILES} photos to your Library (counts toward
                          your 5 GB storage). GIFs save as still PNGs.
                          {customMemes.length > MAX_ALBUM_SAVE_FILES
                            ? ` Only the first ${MAX_ALBUM_SAVE_FILES} of ${customMemes.length} will be saved.`
                            : ''}
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={saveUploadsAlbumState.status === 'saving'}
                            onClick={() => {
                              setShowSaveAlbumForm(false);
                              setSaveAlbumValidationError('');
                            }}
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
                        onClick={() => {
                          setSaveAlbumValidationError('');
                          setShowSaveAlbumForm(true);
                        }}
                        className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                      >
                        <FolderPlus className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                        <span>Save set as album</span>
                      </button>
                    )}

                    {saveUploadsAlbumState.message ? (
                      <p
                        role={saveUploadsAlbumState.status === 'error' ? 'alert' : 'status'}
                        className={`flex items-start gap-1.5 rounded-[14px] border-2 border-[#C43670] px-2.5 py-2 text-xs font-semibold text-[#6B1B3D] ${
                          saveUploadsAlbumState.status === 'error' ? 'bg-[#FBC2D6]' : 'bg-[#F3CC97]'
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
                  className="space-y-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] p-3 text-xs font-semibold text-[#6B1B3D]"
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
              ) : libraryEntries.length === 0 ? (
                <div className="rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                  <StationeryEmptyAccent />
                  <p className="text-sm font-extrabold text-[#6B1B3D]">No library photos yet</p>
                  <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
                    Upload your own photos or pick from Built-in.
                  </p>
                </div>
              ) : filteredPool.length === 0 ? (
                <div className="space-y-2 rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                  <p className="text-xs font-extrabold text-[#6B1B3D]">
                    No photos match &ldquo;{searchQuery.trim()}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[#6B1B3D]">
                    Latest {libraryEntries.length} photos. Tap one to use it.
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {pagedPool.map((entry) => (
                      <MemeTile
                        key={entry.id}
                        meme={entry}
                        thumbUrl={entry.thumbnailUrl}
                        crossOrigin={entry.requiresCors ? 'anonymous' : undefined}
                        isSelected={selectedMeme?.id === entry.id}
                        isInMix={chosenSet.has(entry.id)}
                        disabled={controlsLocked}
                        onSelect={(item) => handleTileSelect(item, 'library')}
                        onToggleMix={onToggleChosenMeme}
                      />
                    ))}
                  </div>
                  <DrawerPagination
                    safePage={safePage}
                    totalPages={totalPages}
                    onPageChange={setCurrentPage}
                  />
                </>
              )
            ) : (
              <div className="space-y-2.5">
                {albums.length === 0 ? (
                  <div className="rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                    <StationeryEmptyAccent />
                    <p className="text-sm font-extrabold text-[#6B1B3D]">No albums yet</p>
                    <p className="mt-1 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
                      Upload photos and tap &ldquo;Save set as album&rdquo; to reuse them later.
                    </p>
                  </div>
                ) : albums.length > 4 ? (
                  <div className="space-y-1">
                    <label
                      htmlFor={albumSelectId}
                      className="block text-xs font-bold text-[#6B1B3D]"
                    >
                      Choose album
                    </label>
                    <select
                      id={albumSelectId}
                      disabled={controlsLocked}
                      value={selectedMemeAlbumId}
                      onChange={(event) => {
                        const nextId = event.target.value;
                        if (!nextId) {
                          onSelectMemeAlbum?.('', [], '');
                          return;
                        }
                        if (nextId === selectedMemeAlbumId) {
                          return;
                        }
                        const match = albums.find((a) => a.id === nextId);
                        if (match) {
                          onSelectMemeAlbum?.(match.id, [], match.title);
                        }
                      }}
                      className={`min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:text-xs ${FOCUS_RING}`}
                    >
                      <option value="">Select an album…</option>
                      {albums.map((album) => (
                        <option key={album.id} value={album.id}>
                          {album.title} ({album.photoCount ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {albums.map((album) => {
                      const isActive = selectedMemeAlbumId === album.id;
                      return (
                        <button
                          key={album.id}
                          type="button"
                          disabled={controlsLocked}
                          aria-pressed={isActive}
                          onClick={() => {
                            if (album.id === selectedMemeAlbumId) {
                              return;
                            }
                            onSelectMemeAlbum?.(album.id, [], album.title);
                          }}
                          className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] border-2 px-3 py-2 text-left text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                            isActive
                              ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                              : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <FolderHeart
                              className="h-4 w-4 shrink-0 text-[#C43670]"
                              aria-hidden="true"
                            />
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
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] p-2.5 text-xs font-semibold text-[#6B1B3D]"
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
                ) : selectedMemeAlbumId && resolvedAlbumEntries.length === 0 ? (
                  <div className="space-y-2.5 rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                    <StationeryEmptyAccent />
                    <div className="space-y-1">
                      <p className="text-sm font-extrabold text-[#6B1B3D]">This album is empty</p>
                      <p className="text-xs leading-relaxed font-semibold text-[#6B1B3D]">
                        Try another album, upload photos, or browse Built-in poses.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBrowseTabSelect('builtin')}
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Browse Built-in poses</span>
                    </button>
                  </div>
                ) : selectedMemeAlbumId && filteredPool.length === 0 ? (
                  <div className="space-y-2 rounded-[16px] bg-[#FBF4EB] p-4 text-center">
                    <p className="text-xs font-extrabold text-[#6B1B3D]">
                      No photos match &ldquo;{searchQuery.trim()}&rdquo;
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                    >
                      Clear search
                    </button>
                  </div>
                ) : selectedMemeAlbumId && resolvedAlbumEntries.length > 0 ? (
                  <>
                    <div className="grid grid-cols-2 gap-2.5 border-t-2 border-[#C43670]/25 pt-2.5">
                      {pagedPool.map((entry) => (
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
                    <DrawerPagination
                      safePage={safePage}
                      totalPages={totalPages}
                      onPageChange={setCurrentPage}
                    />
                  </>
                ) : albums.length > 0 ? (
                  <p className="rounded-[16px] bg-[#FBF4EB] px-3 py-4 text-center text-xs font-semibold text-[#6B1B3D]">
                    Choose an album above to browse its photos.
                  </p>
                ) : null}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
