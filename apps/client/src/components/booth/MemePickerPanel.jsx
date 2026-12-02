import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FolderHeart,
  FolderPlus,
  Heart,
  Images,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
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

/** One unified deck: the browsed source IS the random pool. */
const MEME_DECK_SOURCES = [
  { id: 'builtin', label: 'Built-in', icon: Sparkles },
  { id: 'uploads', label: 'Uploads', icon: Upload },
  { id: 'library', label: 'Library', icon: Images },
  { id: 'album', label: 'Albums', icon: FolderHeart },
  { id: 'custom', label: 'My Mix', icon: Heart },
];

const MAX_ALBUM_SAVE_FILES = 25;

function MixToggle({ meme, isInMix, disabled, onToggle }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={isInMix}
      aria-label={`${isInMix ? 'Remove' : 'Add'} ${meme.title} ${isInMix ? 'from' : 'to'} My Mix`}
      onClick={() => onToggle?.(meme)}
      className={`inline-flex min-h-11 w-full items-center justify-center gap-1 px-2 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
        isInMix ? 'bg-[#F283AF]' : 'bg-[#FBD9E5] hover:bg-[#FBC2D6]'
      }`}
    >
      {isInMix ? (
        <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
      ) : (
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{isInMix ? 'In Mix' : 'Mix'}</span>
    </button>
  );
}

function MemeTile({ meme, thumbUrl, isSelected, isInMix, disabled, onSelect, onToggleMix, crossOrigin }) {
  return (
    <div
      className={`flex flex-col overflow-hidden rounded-[16px] border-2 ${
        isSelected ? 'border-[#C43670] bg-[#F3CC97]' : 'border-[#C43670]/30 bg-[#FBF4EB]'
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={isSelected}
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
              className="absolute top-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D]"
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          ) : null}
        </span>
        <span className="line-clamp-2 px-2 py-1.5 text-xs leading-tight font-bold text-[#6B1B3D]">
          {meme.title}
        </span>
      </button>
      <MixToggle meme={meme} isInMix={isInMix} disabled={disabled} onToggle={onToggleMix} />
    </div>
  );
}

export function MemePickerPanel({
  playersMode = 'solo',
  shotCount = 1,
  stripMode = 'roulette',
  deckScope = 'builtin',
  onDeckScopeChange,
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
  onLibraryMemesLoaded,
  libraryMemes = [],
  onSaveUploadsAsAlbum,
  saveUploadsAlbumState = { status: 'idle', message: '' },
  controlsLocked = false,
}) {
  const api = useApiClient();
  const fileInputRef = useRef(null);
  const clearAllBtnRef = useRef(null);
  const keepUploadsBtnRef = useRef(null);
  const customTitleId = useId();
  const saveAlbumTitleId = useId();
  const saveAlbumNoteId = useId();
  const tabsBaseId = useId();

  const activeTab = MEME_DECK_SOURCES.some((s) => s.id === deckScope) ? deckScope : 'builtin';

  const [customTitle, setCustomTitle] = useState('');
  const [uploadErrors, setUploadErrors] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [showSaveAlbumForm, setShowSaveAlbumForm] = useState(false);
  const [saveAlbumTitle, setSaveAlbumTitle] = useState('Meme Challenge Pack');
  const [confirmingClearAll, setConfirmingClearAll] = useState(false);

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
  const visibleSystemMemes = (Array.isArray(systemMemes) ? systemMemes : []).filter(
    (meme) =>
      (meme.players === playersMode || meme.players === 'both') &&
      (selectedPackId === 'all' || meme.packId === selectedPackId)
  );
  const chosenSet = new Set(chosenMemeIds);

  const libraryQuery = useQuery({
    queryKey: ['photos', 'meme-challenge-picker'],
    queryFn: () => api.photos.list({ limit: 36, trashed: false }),
    enabled:
      activeTab === 'library' || chosenMemeIds.some((id) => id.startsWith('library_')),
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
    enabled: Boolean(selectedMemeAlbumId && activeTab === 'album'),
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
    const dropped = event.dataTransfer?.files;
    if (dropped && dropped.length > 0) {
      processUploadedFiles(dropped);
    }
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

  function activateSource(id) {
    if (controlsLocked) {
      return;
    }
    onDeckScopeChange?.(id);
  }

  const sourceIds = MEME_DECK_SOURCES.map((s) => s.id);
  const panelId = `${tabsBaseId}-panel`;
  const poolLabel =
    MEME_DECK_SOURCES.find((s) => s.id === activeTab)?.label ?? 'Built-in';

  const catalogById = new Map();
  for (const item of [...customMemes, ...libraryMemes, ...visibleSystemMemes, ...activeDeck]) {
    if (item?.id && !catalogById.has(item.id)) catalogById.set(item.id, item);
  }

  const libraryPhotos = libraryQuery.data?.photos ?? [];

  return (
    <div data-meme-picker-panel="true" className="space-y-3 p-3 lg:p-3.5">
      {/* Unified 5-tab deck source bar */}
      <div className="space-y-2">
        <div
          role="tablist"
          aria-label="Meme deck source"
          onKeyDown={(event) => handleTablistKeyDown(event, sourceIds, activeTab, activateSource)}
          className="grid grid-cols-6 gap-1 rounded-[16px] bg-[#FBF4EB] p-1"
        >
          {MEME_DECK_SOURCES.map(({ id, label, icon: Icon }, idx) => {
            const isSelected = activeTab === id;
            const spanClass = idx < 3 ? 'col-span-2' : 'col-span-3';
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
                onClick={() => activateSource(id)}
                className={`${spanClass} inline-flex min-h-11 items-center justify-center gap-1 rounded-[14px] px-2 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  isSelected
                    ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'hover:bg-[#FBD9E5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                <span className="truncate">
                  {id === 'custom' ? (
                    <>
                      {label} <span className="tabular-nums">({chosenMemeIds.length})</span>
                    </>
                  ) : (
                    label
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <p data-active-deck-count="true" className="text-xs font-semibold text-[#6B1B3D]">
          Random pool: <span className="font-extrabold">{poolLabel}</span> ·{' '}
          <span className="tabular-nums">
            {activeDeck.length} {activeDeck.length === 1 ? 'photo' : 'photos'}
          </span>
        </p>

        {shotCount > 1 && stripMode === 'roulette' && activeDeck.length > 0 && activeDeck.length < shotCount ? (
          <p className="text-xs font-semibold text-[#6B1B3D]">
            Add {shotCount - activeDeck.length} more{' '}
            {shotCount - activeDeck.length === 1 ? 'photo' : 'photos'} to avoid repeats in a{' '}
            {shotCount}-shot strip.
          </p>
        ) : null}
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${tabsBaseId}-tab-${activeTab}`}
        className="space-y-2 border-t border-[#C43670]/25 pt-3"
      >
        {activeTab === 'custom' ? (
          <div data-my-mix-panel="true" className="space-y-2">
            {chosenMemeIds.length === 0 ? (
              <p className="text-xs font-semibold text-[#6B1B3D]">
                Tap &ldquo;Mix&rdquo; on any Built-in, Upload, Library, or Album photo to build your own deck.
              </p>
            ) : (
              <>
                <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
                  {chosenMemeIds.map((id) => {
                    const meme = catalogById.get(id);
                    if (!meme) return null;
                    return (
                      <MemeTile
                        key={id}
                        meme={meme}
                        isSelected={selectedMeme?.id === id}
                        isInMix
                        disabled={controlsLocked}
                        onSelect={onSelectMeme}
                        onToggleMix={onToggleChosenMeme}
                        crossOrigin={meme.requiresCors ? 'anonymous' : undefined}
                      />
                    );
                  })}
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
        ) : activeTab === 'builtin' ? (
          <div className="space-y-2">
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
                        ? 'border-[#C43670] bg-[#F3CC97]'
                        : 'border-[#C43670]/40 bg-[#FBF4EB] hover:bg-[#FBD9E5]'
                    }`}
                  >
                    {pack.label}
                  </button>
                );
              })}
            </div>

            <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
              {visibleSystemMemes.map((meme) => (
                <MemeTile
                  key={meme.id}
                  meme={meme}
                  thumbUrl={meme.imageUrl}
                  isSelected={selectedMeme?.id === meme.id}
                  isInMix={chosenSet.has(meme.id)}
                  disabled={controlsLocked}
                  onSelect={onSelectMeme}
                  onToggleMix={onToggleChosenMeme}
                />
              ))}
            </div>
          </div>
        ) : activeTab === 'uploads' ? (
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label htmlFor={customTitleId} className="block text-xs font-bold text-[#6B1B3D]">
                Label / Set Name (optional)
              </label>
              <input
                id={customTitleId}
                type="text"
                maxLength={48}
                disabled={controlsLocked}
                value={customTitle}
                placeholder="e.g. Reaction Pack"
                onChange={(event) => setCustomTitle(event.target.value)}
                className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] ${FOCUS_RING} sm:text-xs`}
              />
            </div>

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
              onDragOver={(event) => {
                event.preventDefault();
                if (!controlsLocked) {
                  setIsDraggingFiles(true);
                }
              }}
              onDragLeave={() => setIsDraggingFiles(false)}
              onDrop={handleDrop}
              className={`rounded-[16px] border-2 border-dashed border-[#C43670] p-2.5 text-center transition-colors ${
                isDraggingFiles ? 'bg-[#FBC2D6]' : 'bg-[#FBF4EB]'
              }`}
            >
              <button
                type="button"
                disabled={controlsLocked}
                onClick={() => fileInputRef.current?.click?.()}
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
              >
                <Upload className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                <span>Upload Meme Photos (Multi-Select)</span>
              </button>
              <p className="mt-1.5 text-xs font-semibold text-[#6B1B3D]">
                Drop or select JPEG, PNG, WebP, or GIF files · kept on this device only
              </p>
            </div>

            {uploadErrors.length > 0 ? (
              <div
                role="alert"
                className="space-y-1 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-3 py-2 text-xs font-semibold text-[#6B1B3D]"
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
              <div className="space-y-2">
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
                    data-clear-all-confirm="true"
                    className="space-y-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] p-2.5 text-xs font-semibold text-[#6B1B3D]"
                  >
                    <p>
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
                        className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                      >
                        Keep Uploads
                      </button>
                      <button
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => {
                          setConfirmingClearAll(false);
                          onClearCustomMemes?.();
                        }}
                        className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#C43670] px-3 text-xs font-bold text-[#FBF4EB] ${PRESS_FX}`}
                      >
                        Remove All
                      </button>
                    </div>
                  </div>
                ) : null}

                <ul className="max-h-[200px] space-y-1.5 overflow-y-auto pr-0.5">
                  {customMemes.map((item) => {
                    const isSelected = selectedMeme?.id === item.id;
                    const isInMix = chosenSet.has(item.id);
                    return (
                      <li
                        key={item.id}
                        className={`flex items-center gap-1.5 rounded-[16px] p-1.5 ${
                          isSelected ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={controlsLocked}
                          aria-pressed={isSelected}
                          onClick={() => onSelectMeme?.(item)}
                          className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-[14px] text-left ${FOCUS_RING}`}
                        >
                          <img
                            src={item.imageUrl}
                            alt=""
                            aria-hidden="true"
                            className="h-10 w-10 shrink-0 rounded-[14px] bg-[#1E1E20] object-cover"
                          />
                          <span className="truncate text-xs font-bold text-[#6B1B3D]">{item.title}</span>
                        </button>
                        <button
                          type="button"
                          disabled={controlsLocked}
                          aria-pressed={isInMix}
                          aria-label={`${isInMix ? 'Remove' : 'Add'} ${item.title} ${isInMix ? 'from' : 'to'} My Mix`}
                          onClick={() => onToggleChosenMeme?.(item)}
                          className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[14px] text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                            isInMix ? 'bg-[#F283AF]' : 'bg-[#FBD9E5] hover:bg-[#FBC2D6]'
                          }`}
                        >
                          {isInMix ? (
                            <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                          ) : (
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={controlsLocked}
                          aria-label={`Remove ${item.title}`}
                          onClick={() => onRemoveCustomMeme?.(item.id)}
                          className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[14px] text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {typeof onSaveUploadsAsAlbum === 'function' ? (
                  <div className="space-y-2 border-t border-[#C43670]/25 pt-2">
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
                            className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={saveUploadsAlbumState.status === 'saving'}
                            className={`inline-flex min-h-11 items-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#C43670] px-3 py-1.5 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
                          >
                            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{saveUploadsAlbumState.status === 'saving' ? 'Saving…' : 'Save Album'}</span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        disabled={controlsLocked || saveUploadsAlbumState.status === 'saving'}
                        onClick={() => setShowSaveAlbumForm(true)}
                        className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                      >
                        <FolderPlus className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                        <span>Save Set as Album</span>
                      </button>
                    )}

                    {saveUploadsAlbumState.message ? (
                      <p
                        role={saveUploadsAlbumState.status === 'error' ? 'alert' : 'status'}
                        className={`flex items-start gap-1.5 rounded-[14px] border-2 border-[#C43670] px-2.5 py-1.5 text-xs font-semibold text-[#6B1B3D] ${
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
        ) : activeTab === 'library' ? (
          <div className="space-y-2">
            {libraryQuery.isLoading ? (
              <p role="status" className="py-4 text-center text-xs font-bold text-[#6B1B3D]">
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
                  className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                >
                  Retry
                </button>
              </div>
            ) : libraryPhotos.length === 0 ? (
              <p className="p-3 text-center text-xs font-semibold text-[#6B1B3D]">
                No photos in your library yet. Upload meme photos or use Built-in packs.
              </p>
            ) : (
              <>
                <p className="text-xs font-semibold text-[#6B1B3D]">Latest {libraryPhotos.length} photos</p>
                <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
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
                        onSelect={onSelectMeme}
                        onToggleMix={onToggleChosenMeme}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {albums.length === 0 ? (
              <p className="p-3 text-center text-xs font-semibold text-[#6B1B3D]">
                No albums yet. Upload meme photos and tap &ldquo;Save Set as Album&rdquo; to create one.
              </p>
            ) : (
              <div className="max-h-[240px] space-y-1.5 overflow-y-auto pr-0.5">
                {albums.map((album) => {
                  const isActive = selectedMemeAlbumId === album.id;
                  return (
                    <button
                      key={album.id}
                      type="button"
                      disabled={controlsLocked}
                      aria-pressed={isActive}
                      onClick={() => {
                        onDeckScopeChange?.('album');
                        onSelectMemeAlbum?.(album.id, null, album.title);
                      }}
                      className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-[16px] border-2 px-3 py-2 text-left text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                        isActive
                          ? 'border-[#C43670] bg-[#F3CC97]'
                          : 'border-[#C43670]/30 bg-[#FBF4EB] hover:bg-[#FBD9E5]'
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
                className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-2.5 py-1.5 text-xs font-semibold text-[#6B1B3D]"
              >
                <span>Unable to load photos from this album.</span>
                <button
                  type="button"
                  onClick={() => void albumDetailQuery.refetch()}
                  className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
                >
                  Retry
                </button>
              </div>
            ) : selectedMemeAlbumId && deckScope === 'album' && activeDeck.length > 0 ? (
              <div className="grid max-h-[180px] grid-cols-2 gap-2 overflow-y-auto border-t border-[#C43670]/25 pt-2 pr-0.5">
                {activeDeck.map((entry) => (
                  <MemeTile
                    key={entry.id}
                    meme={entry}
                    thumbUrl={entry.thumbnailUrl}
                    crossOrigin={entry.requiresCors ? 'anonymous' : undefined}
                    isSelected={selectedMeme?.id === entry.id}
                    isInMix={chosenSet.has(entry.id)}
                    disabled={controlsLocked}
                    onSelect={onSelectMeme}
                    onToggleMix={onToggleChosenMeme}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
