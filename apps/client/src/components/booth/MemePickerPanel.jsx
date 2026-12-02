import {
  MEME_CHALLENGE_SHOT_COUNTS,
  MEME_CHALLENGE_STRIP_MODES,
} from '@photostudio/shared';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Columns2,
  FolderHeart,
  FolderPlus,
  Images,
  Layers,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import {
  createLibraryMemeEntry,
  createUploadedMemeEntries,
  getDefaultSystemMemes,
  getMemePacksForPlayers,
  MEME_UPLOAD_ALLOWED_MIMES,
} from '../../lib/meme-presets';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

const SOURCE_TABS = [
  { id: 'packs', label: 'System', icon: Sparkles },
  { id: 'upload', label: 'Upload', icon: Upload },
  { id: 'library', label: 'Library', icon: Images },
  { id: 'albums', label: 'Albums', icon: FolderHeart },
];

const DECK_SCOPE_OPTIONS = [
  { id: 'builtin', label: 'Built-in' },
  { id: 'uploads', label: 'My Uploads' },
  { id: 'custom', label: 'Chosen Mix' },
  { id: 'album', label: 'Album' },
];

export function MemePickerPanel({
  playersMode = 'solo',
  onPlayersModeChange,
  showDuoGuide = true,
  onShowDuoGuideChange,
  shotCount = 1,
  onShotCountChange,
  stripMode = 'roulette',
  onStripModeChange,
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
  onRandomMeme,
  isSpinning = false,
  customMemes = [],
  onAddCustomMemes,
  onRemoveCustomMeme,
  onClearCustomMemes,
  albums = [],
  selectedMemeAlbumId = '',
  onSelectMemeAlbum,
  onLibraryMemesLoaded,
  onSaveUploadsAsAlbum,
  saveUploadsAlbumState = { status: 'idle', message: '' },
  requestedSourceTab = null,
  onRequestedSourceTabHandled,
  controlsLocked = false,
}) {
  const api = useApiClient();
  const fileInputRef = useRef(null);
  const customTitleId = useId();
  const saveAlbumTitleId = useId();

  const [sourceTab, setSourceTab] = useState('packs');
  const [customTitle, setCustomTitle] = useState('');
  const [uploadErrors, setUploadErrors] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [showSaveAlbumForm, setShowSaveAlbumForm] = useState(false);
  const [saveAlbumTitle, setSaveAlbumTitle] = useState('Meme Challenge Pack');

  useEffect(() => {
    if (requestedSourceTab) {
      setSourceTab(requestedSourceTab);
      onRequestedSourceTabHandled?.();
    }
  }, [requestedSourceTab, onRequestedSourceTabHandled]);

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
    enabled: sourceTab === 'library' || chosenMemeIds.some((id) => id.startsWith('library_')),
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
    enabled: Boolean(selectedMemeAlbumId && (sourceTab === 'albums' || deckScope === 'album')),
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
    const files = event.target.files;
    processUploadedFiles(files);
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

  return (
    <div data-meme-picker-panel="true" className="space-y-3 p-3 lg:p-3.5">
      {/* Active Meme Deck (Randomization Pool) */}
      <div
        data-active-meme-deck="true"
        className="space-y-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase">
            Random Pool
          </span>
          <span
            data-active-deck-count="true"
            className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
          >
            {activeDeck.length} {activeDeck.length === 1 ? 'photo' : 'photos'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Random pool scope"
          className="grid grid-cols-2 gap-1"
        >
          {DECK_SCOPE_OPTIONS.map((opt) => {
            const active = deckScope === opt.id;
            const badgeCount =
              opt.id === 'uploads'
                ? customMemes.length
                : opt.id === 'custom'
                  ? chosenMemeIds.length
                  : null;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={controlsLocked}
                aria-pressed={active}
                onClick={() => {
                  onDeckScopeChange?.(opt.id);
                  if (opt.id === 'uploads') {
                    setSourceTab('upload');
                  } else if (opt.id === 'album') {
                    setSourceTab('albums');
                  }
                }}
                className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-[12px] border-2 border-[#C43670] px-2 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'bg-[#FBD9E5] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBD9E5]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {badgeCount !== null && badgeCount > 0 ? (
                  <span className="rounded-full bg-[#FBF4EB] px-1.5 text-[10px] font-extrabold tabular-nums text-[#C43670]">
                    {badgeCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {activeDeck.length > 0 ? (
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {activeDeck.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={controlsLocked}
                title={item.title}
                onClick={() => onSelectMeme?.(item)}
                className={`h-9 w-9 shrink-0 overflow-hidden rounded-[10px] border-2 bg-[#1E1E20] ${
                  selectedMeme?.id === item.id ? 'border-[#C43670] ring-2 ring-[#F3CC97]' : 'border-[#C43670]/50'
                }`}
              >
                <img
                  src={item.thumbnailUrl || item.imageUrl}
                  alt={item.title}
                  crossOrigin={item.requiresCors ? 'anonymous' : undefined}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
            {activeDeck.length > 8 ? (
              <span className="inline-flex h-9 shrink-0 items-center rounded-[10px] border-2 border-[#C43670] bg-[#FBD9E5] px-2 text-xs font-extrabold tabular-nums text-[#6B1B3D]">
                +{activeDeck.length - 8}
              </span>
            ) : null}
          </div>
        ) : (
          <p className="text-xs font-semibold text-[#9B5672]">
            {deckScope === 'uploads'
              ? 'Upload meme photos below to randomize only your uploads.'
              : deckScope === 'custom'
                ? 'Tap "+ Mix" on any System, Upload, or Library photo to build your custom deck.'
                : deckScope === 'album'
                  ? 'Choose an Album below to randomize from its photos.'
                  : 'Select a pack below to fill the deck.'}
          </p>
        )}

        {deckScope === 'custom' && chosenMemeIds.length > 0 ? (
          <button
            type="button"
            disabled={controlsLocked}
            onClick={onClearChosenMix}
            className="text-xs font-extrabold text-[#C43670] underline decoration-2 underline-offset-2 hover:text-[#6B1B3D]"
          >
            Clear Chosen Mix
          </button>
        ) : null}

        {shotCount > 1 && stripMode === 'roulette' && activeDeck.length > 0 && activeDeck.length < shotCount ? (
          <p className="rounded-[12px] border border-[#C43670]/50 bg-[#F3CC97] px-2.5 py-1.5 text-xs font-semibold text-[#6B1B3D]">
            Tip: Add {shotCount - activeDeck.length} more{' '}
            {shotCount - activeDeck.length === 1 ? 'photo' : 'photos'} to avoid repeats in a{' '}
            {shotCount}-shot strip.
          </p>
        ) : null}

        <button
          type="button"
          disabled={controlsLocked || activeDeck.length === 0 || isSpinning}
          onClick={onRandomMeme}
          className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#C43670] px-3 py-2 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`}
        >
          <Shuffle
            className={`h-3.5 w-3.5 ${isSpinning ? 'animate-spin motion-reduce:animate-none' : ''}`}
            aria-hidden="true"
          />
          <span>
            {isSpinning ? 'Spinning Deck…' : `Spin Random (${activeDeck.length})`}
          </span>
        </button>
      </div>

      {/* Mode: Solo vs Duo */}
      <div className="space-y-1.5 border-t-2 border-[#C43670]/25 pt-2.5">
        <span className="block text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase">
          Players
        </span>
        <div role="group" aria-label="Player mode" className="grid grid-cols-2 gap-1.5">
          {[
            { id: 'solo', label: 'Solo (1)', Icon: User },
            { id: 'duo', label: 'Duo (2)', Icon: Users },
          ].map(({ id, label, Icon }) => {
            const active = playersMode === id;
            return (
              <button
                key={id}
                type="button"
                disabled={controlsLocked}
                aria-pressed={active}
                onClick={() => onPlayersModeChange?.(id)}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-2.5 py-2 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {playersMode === 'duo' ? (
          <button
            type="button"
            disabled={controlsLocked}
            aria-pressed={showDuoGuide}
            onClick={() => onShowDuoGuideChange?.(!showDuoGuide)}
            className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] px-3 py-2 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
              showDuoGuide
                ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Columns2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Duo P1 | P2 Guide</span>
            </span>
            <span className="font-extrabold">{showDuoGuide ? 'On' : 'Off'}</span>
          </button>
        ) : null}
      </div>

      {/* Shot Count + Multi-Shot Mode */}
      <div className="space-y-1.5 border-t-2 border-[#C43670]/25 pt-2.5">
        <span className="block text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase">
          Shots
        </span>
        <div role="group" aria-label="Shot count" className="grid grid-cols-3 gap-1.5">
          {MEME_CHALLENGE_SHOT_COUNTS.map((count) => {
            const active = shotCount === count;
            return (
              <button
                key={count}
                type="button"
                disabled={controlsLocked}
                aria-pressed={active}
                onClick={() => onShotCountChange?.(count)}
                className={`inline-flex min-h-11 items-center justify-center rounded-[16px] border-2 border-[#C43670] px-2 py-2 text-xs font-bold tabular-nums text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                }`}
              >
                {count === 1 ? '1 Shot' : `${count}-Strip`}
              </button>
            );
          })}
        </div>

        {shotCount > 1 ? (
          <div role="group" aria-label="Multi-shot meme selection" className="grid grid-cols-2 gap-1.5">
            {MEME_CHALLENGE_STRIP_MODES.map((mode) => {
              const active = stripMode === mode;
              const label = mode === 'roulette' ? 'Meme Roulette' : 'Same Meme';
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={controlsLocked}
                  aria-pressed={active}
                  onClick={() => onStripModeChange?.(mode)}
                  className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-[16px] border-2 border-[#C43670] px-2 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                    active
                      ? 'bg-[#F283AF] shadow-[0_2px_0_#C43670]'
                      : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                  }`}
                >
                  {mode === 'roulette' ? (
                    <Shuffle className="h-3 w-3 text-[#6B1B3D]" aria-hidden="true" />
                  ) : (
                    <Layers className="h-3 w-3 text-[#6B1B3D]" aria-hidden="true" />
                  )}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Reference Meme Source Browser */}
      <div className="space-y-2 border-t-2 border-[#C43670]/25 pt-2.5">
        <div role="group" aria-label="Reference meme source" className="grid grid-cols-4 gap-1">
          {SOURCE_TABS.map(({ id, label, icon: Icon }) => {
            const active = sourceTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setSourceTab(id)}
                className={`inline-flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[14px] border-2 border-[#C43670] px-1 py-1 text-[11px] font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {sourceTab === 'packs' ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {packs.map((pack) => {
                const active = selectedPackId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    disabled={controlsLocked}
                    aria-pressed={active}
                    onClick={() => onSelectedPackIdChange?.(pack.id)}
                    className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] px-2.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                      active
                        ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    {pack.label}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={controlsLocked}
                aria-pressed={selectedPackId === 'all'}
                onClick={() => onSelectedPackIdChange?.('all')}
                className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] px-2.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  selectedPackId === 'all'
                    ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                }`}
              >
                All
              </button>
            </div>

            <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
              {visibleSystemMemes.map((meme) => {
                const isSelected = selectedMeme?.id === meme.id;
                const isInMix = chosenSet.has(meme.id);
                return (
                  <div
                    key={meme.id}
                    className={`relative flex flex-col overflow-hidden rounded-[16px] border-2 border-[#C43670] ${
                      isSelected ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]' : 'bg-[#FBF4EB]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={controlsLocked}
                      aria-pressed={isSelected}
                      onClick={() => onSelectMeme?.(meme)}
                      className="flex min-h-11 flex-col text-left text-xs font-bold text-[#6B1B3D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
                    >
                      <span className="relative block aspect-square w-full border-b-2 border-[#C43670]/40 bg-[#1E1E20]">
                        <img
                          src={meme.imageUrl}
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-cover"
                        />
                        {isSelected ? (
                          <span
                            aria-hidden="true"
                            className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D]"
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        ) : null}
                      </span>
                      <span className="line-clamp-2 px-2 py-1.5 text-xs leading-tight font-bold text-[#6B1B3D]">
                        {meme.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={controlsLocked}
                      aria-pressed={isInMix}
                      aria-label={`${isInMix ? 'Remove' : 'Add'} ${meme.title} ${isInMix ? 'from' : 'to'} Chosen Mix`}
                      onClick={() => onToggleChosenMeme?.(meme)}
                      className={`border-t-2 border-[#C43670]/30 px-2 py-1 text-[11px] font-extrabold text-[#6B1B3D] transition-colors ${
                        isInMix ? 'bg-[#F283AF]' : 'bg-[#FBD9E5] hover:bg-[#F3CC97]'
                      }`}
                    >
                      {isInMix ? '✓ In Mix' : '+ Mix'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : sourceTab === 'upload' ? (
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label htmlFor={customTitleId} className="block text-xs font-bold text-[#6B1B3D]">
                Meme Caption (optional)
              </label>
              <input
                id={customTitleId}
                type="text"
                maxLength={48}
                disabled={controlsLocked}
                value={customTitle}
                placeholder="e.g. Reaction Pack"
                onChange={(event) => setCustomTitle(event.target.value)}
                className="min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] sm:text-xs"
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
                isDraggingFiles ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
              }`}
            >
              <button
                type="button"
                disabled={controlsLocked}
                onClick={() => fileInputRef.current?.click?.()}
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <Upload className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                <span>Upload Meme Photos (Multi-Select)</span>
              </button>
              <p className="mt-1.5 text-xs font-semibold text-[#9B5672]">
                Drop or select multiple JPEG, PNG, WebP, or GIF files · saved locally on this device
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
                    Your Uploaded Set ({customMemes.length})
                  </p>
                  <button
                    type="button"
                    disabled={controlsLocked}
                    onClick={onClearCustomMemes}
                    className="text-xs font-extrabold text-[#C43670] underline decoration-2 underline-offset-2 hover:text-[#6B1B3D] disabled:opacity-50"
                  >
                    Clear All
                  </button>
                </div>

                <div className="max-h-[200px] space-y-1.5 overflow-y-auto pr-0.5">
                  {customMemes.map((item) => {
                    const isSelected = selectedMeme?.id === item.id;
                    const isInMix = chosenSet.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] p-1.5 ${
                          isSelected ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={controlsLocked}
                          onClick={() => onSelectMeme?.(item)}
                          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
                        >
                          <img
                            src={item.imageUrl}
                            alt=""
                            aria-hidden="true"
                            className="h-10 w-10 shrink-0 rounded-[12px] border border-[#C43670] bg-[#1E1E20] object-cover"
                          />
                          <span className="truncate text-xs font-bold text-[#6B1B3D]">
                            {item.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={controlsLocked}
                          aria-pressed={isInMix}
                          aria-label={`${isInMix ? 'Remove' : 'Add'} ${item.title} ${isInMix ? 'from' : 'to'} Chosen Mix`}
                          onClick={() => onToggleChosenMeme?.(item)}
                          className={`inline-flex min-h-11 shrink-0 items-center rounded-[12px] border-2 border-[#C43670] px-2 text-[11px] font-extrabold text-[#6B1B3D] ${
                            isInMix ? 'bg-[#F283AF]' : 'bg-[#FBD9E5] hover:bg-[#F3CC97]'
                          }`}
                        >
                          {isInMix ? '✓' : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          disabled={controlsLocked}
                          aria-label={`Remove ${item.title}`}
                          onClick={() => onRemoveCustomMeme?.(item.id)}
                          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[14px] text-[#6B1B3D] hover:bg-[#FBC2D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {typeof onSaveUploadsAsAlbum === 'function' ? (
                  <div className="space-y-2 border-t-2 border-[#C43670]/20 pt-2">
                    {showSaveAlbumForm ? (
                      <form
                        onSubmit={(event) => void handleSaveAlbumSubmit(event)}
                        className="space-y-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-2.5"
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
                          onChange={(event) => setSaveAlbumTitle(event.target.value)}
                          className="min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-base font-semibold text-[#6B1B3D] sm:text-xs"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={saveUploadsAlbumState.status === 'saving'}
                            onClick={() => setShowSaveAlbumForm(false)}
                            className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX}`}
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
                                ? 'Saving…'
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
                        className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                      >
                        <FolderPlus className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                        <span>Save Set as Album</span>
                      </button>
                    )}

                    {saveUploadsAlbumState.message ? (
                      <p
                        role={saveUploadsAlbumState.status === 'error' ? 'alert' : 'status'}
                        className={`flex items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] px-2.5 py-1.5 text-xs font-semibold text-[#6B1B3D] ${
                          saveUploadsAlbumState.status === 'error' ? 'bg-[#FBC2D6]' : 'bg-[#F3CC97]'
                        }`}
                      >
                        {saveUploadsAlbumState.status === 'error' ? (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{saveUploadsAlbumState.message}</span>
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : sourceTab === 'library' ? (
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
                  className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX}`}
                >
                  Retry
                </button>
              </div>
            ) : (libraryQuery.data?.photos ?? []).length === 0 ? (
              <p className="rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-3 text-center text-xs font-semibold text-[#6B1B3D]">
                No photos in your library yet. Upload meme photos or use System packs!
              </p>
            ) : (
              <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
                {(libraryQuery.data?.photos ?? []).map((photo) => {
                  const entry = createLibraryMemeEntry(photo);
                  if (!entry) {
                    return null;
                  }
                  const isSelected = selectedMeme?.id === entry.id;
                  const isInMix = chosenSet.has(entry.id);
                  return (
                    <div
                      key={photo.id}
                      className={`flex flex-col overflow-hidden rounded-[16px] border-2 border-[#C43670] ${
                        isSelected ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]' : 'bg-[#FBF4EB]'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={controlsLocked}
                        aria-pressed={isSelected}
                        onClick={() => onSelectMeme?.(entry)}
                        className="flex min-h-11 flex-col text-left text-xs font-bold text-[#6B1B3D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
                      >
                        <span className="relative block aspect-square w-full border-b-2 border-[#C43670]/40 bg-[#1E1E20]">
                          <img
                            src={entry.thumbnailUrl}
                            alt={entry.title}
                            crossOrigin="anonymous"
                            className="h-full w-full object-cover"
                          />
                          {isSelected ? (
                            <span
                              aria-hidden="true"
                              className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D]"
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          ) : null}
                        </span>
                        <span className="truncate px-2 py-1.5 text-xs font-bold text-[#6B1B3D]">
                          {entry.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={controlsLocked}
                        aria-pressed={isInMix}
                        aria-label={`${isInMix ? 'Remove' : 'Add'} ${entry.title} ${isInMix ? 'from' : 'to'} Chosen Mix`}
                        onClick={() => onToggleChosenMeme?.(entry)}
                        className={`border-t-2 border-[#C43670]/30 px-2 py-1 text-[11px] font-extrabold text-[#6B1B3D] transition-colors ${
                          isInMix ? 'bg-[#F283AF]' : 'bg-[#FBD9E5] hover:bg-[#F3CC97]'
                        }`}
                      >
                        {isInMix ? '✓ In Mix' : '+ Mix'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {albums.length === 0 ? (
              <p className="rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-3 text-center text-xs font-semibold text-[#6B1B3D]">
                No albums yet. Upload meme photos and tap &ldquo;Save Set as Album&rdquo; to create one!
              </p>
            ) : (
              <div className="max-h-[240px] space-y-1.5 overflow-y-auto pr-0.5">
                {albums.map((album) => {
                  const isActive = deckScope === 'album' && selectedMemeAlbumId === album.id;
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
                      className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] px-3 py-2 text-left text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                        isActive
                          ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                          : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FolderHeart className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
                        <span className="truncate">{album.title}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-[#FBD9E5] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#6B1B3D]">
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
              <p
                role="alert"
                className="rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-2.5 py-1.5 text-xs font-semibold text-[#6B1B3D]"
              >
                Unable to load photos from this album.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
