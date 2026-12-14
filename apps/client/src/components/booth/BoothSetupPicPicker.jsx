import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderHeart,
  FolderPlus,
  Heart,
  ImageOff,
  Images,
  Plus,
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
  pickRandomMeme,
} from '../../lib/meme-presets';

const ITEMS_PER_PAGE = 6;
const MAX_ALBUM_SAVE_FILES = 25;

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

const INSET_FOCUS_RING =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C43670]';

const PRESS_FX = `transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0`;

/** Canonical tab order shared with MemePickerPanel: Built-in | Library | Uploads | My Mix. */
const SOURCE_TABS = [
  { id: 'builtin', label: 'Built-in', Icon: Sparkles },
  { id: 'library', label: 'Library', Icon: Images },
  { id: 'uploads', label: 'Uploads', Icon: Upload },
  { id: 'custom', label: 'My Mix', Icon: Heart },
];

const SOURCE_HELP_COPY = {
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
      className="mx-auto mb-1"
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
  onRemoveCustomMeme,
  onClearCustomMemes,
  onSaveUploadsAsAlbum,
  saveUploadsAlbumState = { status: 'idle', message: '' },
  albums = [],
  selectedMemeAlbumId = '',
  onSelectMemeAlbum,
  albumMemes = [],
  libraryMemes = [],
  onLibraryMemesLoaded,
  chosenMemeIds = [],
  onToggleChosenMeme,
  onClearChosenMix,
  onSlotFullNoticeChange,
  onChangeSource,
  onChangePickedPics,
}) {
  const api = useApiClient();
  const fileInputRef = useRef(null);
  const uploadTriggerBtnRef = useRef(null);
  const clearAllBtnRef = useRef(null);
  const clearAllDialogRef = useRef(null);
  const keepUploadsBtnRef = useRef(null);
  const tabsBaseId = useId();
  const albumSelectId = useId();
  const uploadTitleId = useId();
  const saveAlbumTitleId = useId();
  const saveAlbumNoteId = useId();
  const clearAllDescId = useId();
  const searchInputId = useId();

  const [librarySubView, setLibrarySubView] = useState('photos');
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadErrors, setUploadErrors] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [showUploadOptions, setShowUploadOptions] = useState(false);
  const [showSaveAlbumForm, setShowSaveAlbumForm] = useState(false);
  const [saveAlbumTitle, setSaveAlbumTitle] = useState('Meme Challenge Pack');
  const [saveAlbumValidationError, setSaveAlbumValidationError] = useState('');
  const [confirmingClearAll, setConfirmingClearAll] = useState(false);
  const [replacingSlotIndex, setReplacingSlotIndex] = useState(null);
  const [slotStatusNotice, setSlotStatusNotice] = useState('');
  const [trayAnnouncement, setTrayAnnouncement] = useState('');
  const [brokenImages, setBrokenImages] = useState(() => new Set());

  const isMultiShot = shotCount > 1;
  const selectedList = useMemo(
    () => (Array.isArray(pickedPics) ? pickedPics.filter(Boolean).slice(0, shotCount) : []),
    [pickedPics, shotCount]
  );
  const chosenSet = useMemo(() => new Set(chosenMemeIds), [chosenMemeIds]);
  const filledCount = selectedList.length;
  const remainingCount = Math.max(0, shotCount - filledCount);
  const isReadyToContinue = filledCount >= shotCount;

  useEffect(() => {
    onSlotFullNoticeChange?.(slotStatusNotice);
  }, [slotStatusNotice, onSlotFullNoticeChange]);

  useEffect(() => {
    if (replacingSlotIndex !== null && replacingSlotIndex >= selectedList.length) {
      setReplacingSlotIndex(null);
    }
    if (selectedList.length < shotCount && slotStatusNotice) {
      setSlotStatusNotice('');
    }
  }, [replacingSlotIndex, selectedList.length, shotCount, slotStatusNotice]);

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
        window.requestAnimationFrame(() => clearAllBtnRef.current?.focus?.());
        return;
      }
      if (event.key === 'Tab' && clearAllDialogRef.current) {
        const focusables = Array.from(
          clearAllDialogRef.current.querySelectorAll('button:not([disabled])')
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    function handlePointerDown(event) {
      if (clearAllDialogRef.current && !clearAllDialogRef.current.contains(event.target)) {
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

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredItems = useMemo(() => {
    if (!normalizedQuery) {
      return browsedItems;
    }
    return browsedItems.filter((item) =>
      `${item?.title || ''} ${item?.caption || ''}`.toLowerCase().includes(normalizedQuery)
    );
  }, [browsedItems, normalizedQuery]);

  const sourceCounts = {
    builtin: visibleSystemMemes.length,
    library:
      librarySubView === 'albums' ? resolvedAlbumEntries.length : recentLibraryEntries.length,
    uploads: customMemes.length,
    custom: resolvedMyMix.length,
  };

  useEffect(() => {
    setCurrentPage(1);
    setSearchQuery('');
  }, [picSource, selectedPackId, librarySubView, activeAlbumId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [normalizedQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredItems.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredItems, safePage]);

  function markImageBroken(url) {
    if (!url) return;
    setBrokenImages((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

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

    if (replacingSlotIndex !== null && replacingSlotIndex < selectedList.length) {
      const next = [...selectedList];
      const existingIdx = next.findIndex((item) => item?.id === meme.id);
      if (existingIdx >= 0 && existingIdx !== replacingSlotIndex) {
        const tmp = next[replacingSlotIndex];
        next[replacingSlotIndex] = next[existingIdx];
        next[existingIdx] = tmp;
        setTrayAnnouncement(
          `Swapped shot #${replacingSlotIndex + 1} with shot #${existingIdx + 1} (${meme.title}).`
        );
      } else {
        next[replacingSlotIndex] = meme;
        setTrayAnnouncement(`Replaced shot #${replacingSlotIndex + 1} with ${meme.title}.`);
      }
      setReplacingSlotIndex(null);
      setSlotStatusNotice('');
      onChangePickedPics?.(next, effectiveScope);
      return;
    }

    if (!isMultiShot) {
      if (selectedList[0]?.id === meme.id) {
        onChangePickedPics?.([], effectiveScope);
        setTrayAnnouncement(`Removed ${meme.title}.`);
      } else {
        onChangePickedPics?.([meme], effectiveScope);
        setTrayAnnouncement(`Selected ${meme.title} for shot #1.`);
      }
      setSlotStatusNotice('');
      return;
    }

    const existingIdx = selectedList.findIndex((item) => item?.id === meme.id);
    if (existingIdx >= 0) {
      const next = selectedList.filter((_, idx) => idx !== existingIdx);
      setSlotStatusNotice('');
      setTrayAnnouncement(`Removed ${meme.title} from shot #${existingIdx + 1}.`);
      onChangePickedPics?.(next, effectiveScope);
      return;
    }

    if (selectedList.length < shotCount) {
      const next = [...selectedList, meme];
      setSlotStatusNotice('');
      setTrayAnnouncement(`Added ${meme.title} as shot #${next.length}.`);
      onChangePickedPics?.(next, effectiveScope);
      return;
    }

    const fullMessage = `All ${shotCount} slots are full — tap a slot above to replace it, or remove one first.`;
    setSlotStatusNotice(fullMessage);
    setTrayAnnouncement(fullMessage);
  }

  function handleRemoveSlot(slotIdx) {
    const removed = selectedList[slotIdx];
    const next = selectedList.filter((_, idx) => idx !== slotIdx);
    setReplacingSlotIndex(null);
    setSlotStatusNotice('');
    if (removed?.title) {
      setTrayAnnouncement(`Removed ${removed.title} from shot #${slotIdx + 1}.`);
    }
    onChangePickedPics?.(next, effectiveScope);
  }

  function handleMoveSlot(slotIdx, delta) {
    const targetIdx = slotIdx + delta;
    if (targetIdx < 0 || targetIdx >= selectedList.length) {
      return;
    }
    const next = [...selectedList];
    const tmp = next[slotIdx];
    next[slotIdx] = next[targetIdx];
    next[targetIdx] = tmp;
    if (replacingSlotIndex === slotIdx) {
      setReplacingSlotIndex(targetIdx);
    } else if (replacingSlotIndex === targetIdx) {
      setReplacingSlotIndex(slotIdx);
    }
    setTrayAnnouncement(`Moved ${tmp.title} to shot #${targetIdx + 1}.`);
    onChangePickedPics?.(next, effectiveScope);
  }

  function handleToggleReplaceSlot(slotIdx) {
    if (!selectedList[slotIdx]) {
      return;
    }
    setSlotStatusNotice('');
    setReplacingSlotIndex((prev) => {
      const next = prev === slotIdx ? null : slotIdx;
      setTrayAnnouncement(
        next !== null
          ? `Replacing shot #${slotIdx + 1}. Tap any photo below.`
          : `Cancelled replacing shot #${slotIdx + 1}.`
      );
      return next;
    });
  }

  function handleClearSelection() {
    setReplacingSlotIndex(null);
    setSlotStatusNotice('');
    setTrayAnnouncement('Cleared selected poses.');
    onChangePickedPics?.([], effectiveScope);
  }

  function handleAutoFillRandom() {
    if (browsedItems.length === 0) {
      return;
    }
    setReplacingSlotIndex(null);
    setSlotStatusNotice('');
    if (!isMultiShot) {
      const rolled = pickRandomMeme(browsedItems, selectedList[0]?.id);
      if (rolled) {
        onChangePickedPics?.([rolled], effectiveScope);
        setTrayAnnouncement(`Shuffled to ${rolled.title}.`);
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
    setTrayAnnouncement(`Shuffled ${base.length} poses.`);
  }

  function processUploadedFiles(files) {
    if (!files || files.length === 0) {
      return;
    }
    const { added, errors } = createUploadedMemeEntries(files, { title: uploadTitle });
    setUploadErrors(errors);
    if (added.length > 0) {
      setUploadTitle('');
      const hasOpenSlot = selectedList.length < shotCount;
      onAddCustomMemes?.(added, { activateScope: hasOpenSlot });
      if (hasOpenSlot) {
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

  const isLibraryLoading =
    picSource === 'library' &&
    ((librarySubView === 'photos' && libraryQuery.isLoading) ||
      (librarySubView === 'albums' && Boolean(activeAlbumId) && albumDetailQuery.isLoading));
  const isLibraryError =
    picSource === 'library' &&
    ((librarySubView === 'photos' && libraryQuery.isError) ||
      (librarySubView === 'albums' && Boolean(activeAlbumId) && albumDetailQuery.isError));

  const sourceIds = SOURCE_TABS.map((t) => t.id);
  const panelId = `${tabsBaseId}-panel`;

  const statusLine = isReadyToContinue
    ? isMultiShot
      ? 'Change the order below or choose your timer.'
      : 'Choose your timer when you’re ready.'
    : filledCount === 0
      ? isMultiShot
        ? `Tap ${shotCount} photos below in the order you want.`
        : 'Tap a photo below to select it for your shot.'
      : `Pick ${remainingCount} more ${remainingCount === 1 ? 'photo' : 'photos'} below.`;

  return (
    <div data-setup-pic-picker="true" data-pic-source={picSource} className="space-y-4">
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {trayAnnouncement}
      </div>

      {/* Heading + Live Selection Status + Random Fill */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
          >
            {isMultiShot ? `Pick ${shotCount} photos in order` : 'Pick a photo to copy'}
          </h2>
          <div className={filledCount ? "flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[#6B1B3D]" : "sr-only"}>
            <span data-setup-selection-count="true" className="font-extrabold tabular-nums">
              Selected: {filledCount}/{shotCount}
            </span>
            <span aria-hidden="true" className="text-[#9B5672]">
              ·
            </span>
            <span className="text-[#9B5672]">{statusLine}</span>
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
        </div>

        <button
          type="button"
          data-setup-autofill-random={isMultiShot ? 'true' : undefined}
          data-setup-surprise-me={!isMultiShot ? 'true' : undefined}
          disabled={browsedItems.length === 0}
          title={
            isMultiShot
              ? isReadyToContinue
                ? 'Shuffle all selected pose slots'
                : 'Fill remaining slots with shuffled poses'
              : 'Shuffle a random pose from this tab'
          }
          onClick={handleAutoFillRandom}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
        >
          <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
          <span>Shuffle</span>
        </button>
      </div>

      {/* Persistent Reorderable & Removable Selected Poses Tray — 2-row compact layout on 360px so titles never crush */}
      <div
        data-selected-poses-tray="true"
        hidden={filledCount === 0}
        className={`space-y-2 rounded-[16px] p-3 transition-colors ${
          slotStatusNotice
            ? 'border-2 border-[#C43670] bg-[#F3CC97]/65'
            : 'bg-[#FBD9E5]/80'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-[#6B1B3D]">
            {isMultiShot ? 'Selected pose order' : 'Selected pose'}
          </p>
          {replacingSlotIndex !== null ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-[#6B1B3D]">
                Replacing #{replacingSlotIndex + 1} — tap a photo below
              </span>
              <button
                type="button"
                onClick={() => setReplacingSlotIndex(null)}
                className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
              >
                Cancel
              </button>
            </div>
          ) : isMultiShot && filledCount > 0 ? (
            <span className="text-xs font-semibold text-[#6B1B3D]">
              Tap a slot to replace it, or use arrows to reorder.
            </span>
          ) : null}
        </div>

        <ol
          aria-label="Selected poses"
          className={`grid gap-2 ${
            isMultiShot ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 sm:max-w-sm'
          }`}
        >
          {Array.from({ length: shotCount }, (_, idx) => {
            const item = selectedList[idx] ?? null;
            const isReplacing = replacingSlotIndex === idx;
            const thumbSrc = item?.thumbnailUrl || item?.imageUrl || '';
            const isBroken = Boolean(thumbSrc && brokenImages.has(thumbSrc));
            return (
              <li
                key={`slot-${idx}`}
                data-tray-slot={idx + 1}
                className={`flex min-w-0 flex-col gap-1 rounded-[14px] border-2 p-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-1.5 ${
                  isReplacing
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : item
                      ? 'border-[#C43670] bg-[#FBF4EB]'
                      : 'border-dashed border-[#9B5672] bg-[#FBF4EB]/75'
                }`}
              >
                {item ? (
                  <>
                    <button
                      type="button"
                      data-tray-replace={idx + 1}
                      aria-pressed={isReplacing}
                      aria-label={
                        isReplacing
                          ? `Cancel replacing shot #${idx + 1}: ${item.title}`
                          : `Replace shot #${idx + 1}: ${item.title}`
                      }
                      onClick={() => handleToggleReplaceSlot(idx)}
                      className={`flex min-h-11 w-full min-w-0 flex-1 items-center gap-2 rounded-[10px] px-1 text-left ${INSET_FOCUS_RING}`}
                    >
                      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[#1E1E20]">
                        {thumbSrc && !isBroken ? (
                          <img
                            src={thumbSrc}
                            alt=""
                            aria-hidden="true"
                            crossOrigin={item.requiresCors ? 'anonymous' : undefined}
                            onError={() => markImageBroken(thumbSrc)}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <ImageOff className="h-4 w-4 text-[#FBF4EB]" aria-hidden="true" />
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute top-0.5 left-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C43670] px-1 text-xs leading-none font-extrabold tabular-nums text-[#FBF4EB]"
                        >
                          {idx + 1}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-extrabold text-[#6B1B3D]">
                          {item.title}
                        </span>
                        <span className="block text-xs font-semibold text-[#6B1B3D]">
                          {isReplacing ? 'Pick replacement…' : `Shot #${idx + 1}`}
                        </span>
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center justify-end gap-1 border-t-2 border-[#C43670]/15 pt-1 sm:border-t-0 sm:pt-0">
                      {isMultiShot ? (
                        <>
                          <button
                            type="button"
                            data-tray-move-left={idx + 1}
                            disabled={idx === 0}
                            aria-label={`Move shot #${idx + 1} (${item.title}) earlier`}
                            onClick={() => handleMoveSlot(idx, -1)}
                            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                          >
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            data-tray-move-right={idx + 1}
                            disabled={idx >= selectedList.length - 1}
                            aria-label={`Move shot #${idx + 1} (${item.title}) later`}
                            onClick={() => handleMoveSlot(idx, 1)}
                            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                          >
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        data-tray-remove={idx + 1}
                        aria-label={`Remove shot #${idx + 1} (${item.title})`}
                        onClick={() => handleRemoveSlot(idx)}
                        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex min-h-11 w-full items-center gap-2.5 px-2">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#9B5672] bg-[#FBD9E5] text-xs font-extrabold tabular-nums text-[#6B1B3D]">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-semibold text-[#6B1B3D]">
                      Empty slot — tap a photo below
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {slotStatusNotice ? (
          <p
            role="status"
            data-setup-slot-full-notice="true"
            className="flex items-start gap-1.5 rounded-[12px] bg-[#FBF4EB] px-3 py-2 text-xs font-extrabold text-[#6B1B3D]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span>{slotStatusNotice}</span>
          </p>
        ) : null}
      </div>

      {/* Full-Width 4-Tab Pill Source Switcher — Canonical Order & Complete Roving ARIA Tablist */}
      <div
        role="tablist"
        aria-label="Picture source"
        onKeyDown={(event) =>
          handleTablistKeyDown(event, sourceIds, picSource, (nextId) => onChangeSource?.(nextId))
        }
        className="grid grid-cols-4 gap-0.5 rounded-2xl bg-[#FBD9E5] p-1"
      >
        {SOURCE_TABS.map(({ id, label, Icon }) => {
          const isSelected = picSource === id;
          const count = sourceCounts[id];
          const showCount =
            id !== 'library' ||
            libraryQuery.isSuccess ||
            libraryMemes.length > 0 ||
            albumMemes.length > 0;
          return (
            <button
              key={id}
              id={`${tabsBaseId}-tab-${id}`}
              type="button"
              role="tab"
              data-tab-id={id}
              data-setup-source-tab={id}
              aria-selected={isSelected}
              aria-controls={panelId}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChangeSource?.(id)}
              className={`inline-flex min-h-11 items-center justify-center min-w-0 gap-1 rounded-xl border-2 px-1 sm:px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
                isSelected
                  ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                  : 'border-transparent hover:bg-[#FBC2D6]'
              }`}
            >
              <Icon className="hidden h-3.5 w-3.5 shrink-0 sm:block text-[#C43670]" aria-hidden="true" />
              <span className="truncate">{label}</span>
              {showCount ? (
                <span className="sr-only tabular-nums sm:not-sr-only">({count})</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Tabpanel Wrapping Contextual Cue, Sub-Filters, Search, Grid & Pagination */}
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${tabsBaseId}-tab-${picSource}`}
        className="space-y-3"
      >
        <p data-setup-tab-help="true" className={picSource === "builtin" ? "sr-only" : "text-xs font-semibold text-[#6B1B3D]"}>
          {SOURCE_HELP_COPY[picSource] || SOURCE_HELP_COPY.builtin}
        </p>

        {/* Compact Filter + Search Bar for Built-in Poses */}
        {picSource === 'builtin' && (packs.length > 0 || browsedItems.length > ITEMS_PER_PAGE) ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {packs.length > 0 ? (
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#6B1B3D]">
                <label htmlFor={`${tabsBaseId}-collection`} className="shrink-0">
                  Collection
                </label>
                <select
                  id={`${tabsBaseId}-collection`}
                  value={selectedPackId}
                  onChange={(event) => onSelectedPackIdChange?.(event.target.value)}
                  className={`min-h-11 min-w-0 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-base font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:text-xs ${FOCUS_RING}`}
                >
                  {packs.map((pack) => (
                    <option key={pack.id} value={pack.id}>
                      {pack.label}
                    </option>
                  ))}
                  <option value="all">All collections</option>
                </select>
              </div>
            ) : null}

            {browsedItems.length > ITEMS_PER_PAGE ? (
              <div className="relative min-w-[180px] flex-1">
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
                  value={searchQuery}
                  placeholder={`Search ${browsedItems.length} poses…`}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className={`min-h-11 w-full rounded-full border-2 border-[#9B5672] bg-[#FBF4EB] py-1.5 pr-4 pl-9 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus:border-[#C43670] sm:text-xs ${FOCUS_RING}`}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {picSource === 'library' ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Library view"
              className="inline-flex items-center gap-1 rounded-full bg-[#FBD9E5] p-1"
            >
              <button
                type="button"
                aria-pressed={librarySubView === 'photos'}
                onClick={() => setLibrarySubView('photos')}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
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
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3.5 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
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
              <div className="flex min-w-0 items-center gap-2">
                <label
                  htmlFor={albumSelectId}
                  className="shrink-0 text-xs font-extrabold text-[#6B1B3D]"
                >
                  Album
                </label>
                <select
                  id={albumSelectId}
                  data-setup-album-select="true"
                  value={activeAlbumId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    const match = albums.find((a) => a.id === nextId);
                    onSelectMemeAlbum?.(nextId, [], match?.title || '');
                  }}
                  className={`min-h-11 max-w-[240px] truncate rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-base font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:text-xs ${FOCUS_RING}`}
                >
                  {albums.map((album) => (
                    <option key={album.id} value={album.id}>
                      {album.title}
                      {typeof album.photoCount === 'number' ? ` (${album.photoCount})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        ) : null}

        {picSource === 'uploads' ? (
          <div className="space-y-2.5">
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
              className={`flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-dashed border-[#C43670] px-3.5 py-2.5 transition-colors ${
                isDraggingFiles ? 'bg-[#FBC2D6]' : 'bg-[#FBD9E5]/75'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  ref={uploadTriggerBtnRef}
                  type="button"
                  data-setup-upload-trigger="true"
                  onClick={() => fileInputRef.current?.click?.()}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                >
                  <Upload className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>Upload photos</span>
                </button>
                <span className="text-xs font-semibold text-[#6B1B3D]">
                  Drop or pick JPEG, PNG, WebP, or GIF.
                </span>
              </div>
              <button
                type="button"
                data-setup-upload-more="true"
                aria-expanded={showUploadOptions || showSaveAlbumForm || confirmingClearAll}
                onClick={() => setShowUploadOptions((prev) => !prev)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
                  showUploadOptions || showSaveAlbumForm || confirmingClearAll
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]'
                }`}
              >
                <span>More options</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#C43670] transition-transform duration-150 ${
                    showUploadOptions || showSaveAlbumForm || confirmingClearAll ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {showUploadOptions || showSaveAlbumForm || confirmingClearAll ? (
              <div
                data-setup-upload-options-panel="true"
                className="flex flex-col gap-2.5 rounded-[16px] border-2 border-[#C43670]/35 bg-[#FBD9E5]/55 p-3 sm:flex-row sm:items-end"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <label htmlFor={uploadTitleId} className="block text-xs font-bold text-[#6B1B3D]">
                    Name for next upload (optional)
                  </label>
                  <input
                    id={uploadTitleId}
                    type="text"
                    maxLength={48}
                    value={uploadTitle}
                    placeholder="e.g. Reaction Pack"
                    onChange={(event) => setUploadTitle(event.target.value)}
                    className={`min-h-11 w-full rounded-[14px] border-2 border-[#9B5672] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus:border-[#C43670] sm:text-xs ${FOCUS_RING}`}
                  />
                </div>

                {customMemes.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {typeof onSaveUploadsAsAlbum === 'function' && !showSaveAlbumForm ? (
                      <button
                        type="button"
                        disabled={saveUploadsAlbumState.status === 'saving'}
                        onClick={() => {
                          setSaveAlbumValidationError('');
                          setShowSaveAlbumForm(true);
                        }}
                        className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                      >
                        <FolderPlus className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                        <span>Save set as album</span>
                      </button>
                    ) : null}

                    {typeof onClearCustomMemes === 'function' && !confirmingClearAll ? (
                      <button
                        ref={clearAllBtnRef}
                        type="button"
                        onClick={() => setConfirmingClearAll(true)}
                        className={`inline-flex min-h-11 items-center rounded-[14px] px-2.5 text-xs font-bold text-[#6B1B3D] underline decoration-2 underline-offset-2 hover:bg-[#FBC2D6] ${PRESS_FX}`}
                      >
                        Clear All
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {confirmingClearAll && customMemes.length > 0 ? (
              <div
                ref={clearAllDialogRef}
                role="alertdialog"
                aria-modal="true"
                aria-label="Confirm clear all uploads"
                aria-describedby={clearAllDescId}
                className="space-y-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] p-3 text-xs font-semibold text-[#6B1B3D]"
              >
                <p id={clearAllDescId}>
                  Delete all {customMemes.length} uploaded photos from this browser? You can&rsquo;t
                  undo this.
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    ref={keepUploadsBtnRef}
                    type="button"
                    onClick={() => {
                      setConfirmingClearAll(false);
                      window.requestAnimationFrame(() => clearAllBtnRef.current?.focus?.());
                    }}
                    className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                  >
                    Keep them
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingClearAll(false);
                      onClearCustomMemes?.();
                      window.requestAnimationFrame(() => uploadTriggerBtnRef.current?.focus?.());
                    }}
                    className={`inline-flex min-h-11 items-center rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${PRESS_FX}`}
                  >
                    Delete all
                  </button>
                </div>
              </div>
            ) : null}

            {showSaveAlbumForm &&
            customMemes.length > 0 &&
            typeof onSaveUploadsAsAlbum === 'function' ? (
              <form
                noValidate
                onSubmit={(event) => void handleSaveAlbumSubmit(event)}
                aria-describedby={saveAlbumNoteId}
                className="space-y-2 rounded-[16px] bg-[#FBD9E5] p-3"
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
                  onChange={(event) => {
                    setSaveAlbumTitle(event.target.value);
                    if (saveAlbumValidationError) setSaveAlbumValidationError('');
                  }}
                  className={`min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-base font-semibold text-[#6B1B3D] sm:text-xs ${FOCUS_RING}`}
                />
                {saveAlbumValidationError ? (
                  <p role="alert" className="text-xs font-extrabold text-[#6B1B3D]">
                    {saveAlbumValidationError}
                  </p>
                ) : null}
                <p id={saveAlbumNoteId} className="text-xs font-semibold text-[#6B1B3D]">
                  Uploads up to {MAX_ALBUM_SAVE_FILES} photos to your Library (counts toward your 5
                  GB storage). GIFs save as still PNGs.
                  {customMemes.length > MAX_ALBUM_SAVE_FILES
                    ? ` Only the first ${MAX_ALBUM_SAVE_FILES} of ${customMemes.length} will be saved.`
                    : ''}
                </p>
                <div className="flex items-center justify-end gap-2">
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
                    className={`inline-flex min-h-11 items-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#C43670] px-3.5 py-1.5 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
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
            ) : null}

            {saveUploadsAlbumState.message ? (
              <p
                role={saveUploadsAlbumState.status === 'error' ? 'alert' : 'status'}
                className={`flex items-start gap-1.5 rounded-[14px] border-2 border-[#C43670] px-3 py-2 text-xs font-semibold text-[#6B1B3D] ${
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

            {uploadErrors.length > 0 ? (
              <div
                role="alert"
                data-setup-upload-errors="true"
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
          </div>
        ) : null}

        {picSource === 'custom' &&
        resolvedMyMix.length > 0 &&
        typeof onClearChosenMix === 'function' ? (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={onClearChosenMix}
              className={`inline-flex min-h-11 items-center rounded-[14px] px-2.5 text-xs font-bold text-[#6B1B3D] underline decoration-2 underline-offset-2 hover:bg-[#FBC2D6] ${PRESS_FX}`}
            >
              Clear My Mix
            </button>
          </div>
        ) : null}

        {/* Progressive Search Box when non-Built-in pool exceeds 1 page (>6 items) */}
        {picSource !== 'builtin' && browsedItems.length > ITEMS_PER_PAGE ? (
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
              value={searchQuery}
              placeholder={`Search ${browsedItems.length} poses…`}
              onChange={(event) => setSearchQuery(event.target.value)}
              className={`min-h-11 w-full rounded-full border-2 border-[#9B5672] bg-[#FBF4EB] py-1.5 pr-4 pl-9 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus:border-[#C43670] sm:text-xs ${FOCUS_RING}`}
            />
          </div>
        ) : null}

        {/* Paginated 6-Up Square Photo Preview Grid */}
        {isLibraryLoading ? (
          <p role="status" className="py-10 text-center text-sm font-bold text-[#6B1B3D]">
            Loading your photos…
          </p>
        ) : isLibraryError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 py-2.5 text-xs font-bold text-[#6B1B3D]"
          >
            <span>Could not load photos right now.</span>
            <button
              type="button"
              onClick={() =>
                void (
                  librarySubView === 'albums' ? albumDetailQuery.refetch() : libraryQuery.refetch()
                )
              }
              className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              Retry
            </button>
          </div>
        ) : browsedItems.length === 0 ? (
          <div className="space-y-3 rounded-[16px] bg-[#FBD9E5]/80 px-4 py-8 text-center">
            <StationeryEmptyAccent />
            <div className="space-y-1">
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
                      ? 'My Mix is empty'
                      : 'No poses in this pack'}
              </p>
              <p className="mx-auto max-w-sm text-xs font-semibold text-[#6B1B3D]">
                {picSource === 'custom'
                  ? 'Tap the heart on any photo across Built-in, Library, or Uploads to collect favorites here.'
                  : picSource === 'uploads'
                    ? 'Tap Upload photos above, or switch to Built-in poses.'
                    : 'Try Built-in poses or upload photos from your device.'}
              </p>
            </div>
            {picSource !== 'builtin' ? (
              <button
                type="button"
                onClick={() => onChangeSource?.('builtin')}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Browse Built-in poses</span>
              </button>
            ) : null}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="space-y-2 rounded-[16px] bg-[#FBD9E5]/80 px-4 py-6 text-center">
            <p className="text-sm font-extrabold text-[#6B1B3D]">
              No poses match &ldquo;{searchQuery.trim()}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div
              data-setup-pic-grid="true"
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
            >
              {pagedItems.map((item) => {
                const slotNumber = getSelectedNumber(item.id);
                const isPicked = slotNumber !== null;
                const isInMix = chosenSet.has(item.id);
                const hasHeart = typeof onToggleChosenMeme === 'function';
                const canRemoveUpload =
                  picSource === 'uploads' &&
                  item.source === 'upload' &&
                  typeof onRemoveCustomMeme === 'function';
                const imgSrc = item.thumbnailUrl || item.imageUrl || '';
                const isBroken = Boolean(imgSrc && brokenImages.has(imgSrc));

                return (
                  <div
                    key={item.id}
                    className={`group relative flex flex-col rounded-[14px] border-2 text-left text-[#6B1B3D] transition-colors ${
                      isPicked
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
                    }`}
                  >
                    <button
                      type="button"
                      data-setup-pic-tile={item.id}
                      data-shot-number={slotNumber ?? undefined}
                      aria-pressed={isPicked}
                      aria-label={
                        replacingSlotIndex !== null
                          ? `Use ${item.title} for shot #${replacingSlotIndex + 1}`
                          : isPicked
                            ? isMultiShot
                              ? `${item.title}, shot #${slotNumber}. Tap to unselect`
                              : `${item.title}, selected. Tap to unselect`
                            : item.title
                      }
                      onClick={() => handleItemTap(item)}
                      className={`flex min-h-11 w-full flex-col rounded-[12px] text-left ${INSET_FOCUS_RING}`}
                    >
                      <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-t-[12px] bg-[#1E1E20]">
                        {imgSrc && !isBroken ? (
                          <img
                            src={imgSrc}
                            alt=""
                            aria-hidden="true"
                            loading="lazy"
                            crossOrigin={item.requiresCors ? 'anonymous' : undefined}
                            onError={() => markImageBroken(imgSrc)}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="flex flex-col items-center gap-1 px-2 text-center text-xs font-bold text-[#FBF4EB]">
                            <ImageOff className="h-5 w-5 text-[#F3CC97]" aria-hidden="true" />
                            <span>Preview unavailable</span>
                          </span>
                        )}
                        {isPicked ? (
                          <span
                            data-shot-badge={slotNumber}
                            aria-hidden="true"
                            className="absolute top-2 left-2 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-[#FBF4EB] bg-[#C43670] px-1.5 text-xs leading-none font-extrabold tabular-nums text-[#FBF4EB]"
                          >
                            {slotNumber}
                          </span>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="absolute top-2 left-2 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#C43670]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </span>
                      <span
                        className={`block w-full min-w-0 py-2 pl-2.5 ${
                          hasHeart ? 'pr-12' : 'pr-2.5'
                        }`}
                      >
                        <span className="block truncate text-xs font-extrabold text-[#6B1B3D]">
                          {item.title}
                        </span>
                        <span
                          className={`block truncate text-xs font-semibold ${
                            isPicked
                              ? 'text-[#6B1B3D]'
                              : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                          }`}
                        >
                          {getItemMetaLabel(item)}
                        </span>
                      </span>
                    </button>

                    {canRemoveUpload ? (
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() => onRemoveCustomMeme(item.id)}
                        className={`absolute top-1.5 right-1.5 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}

                    {hasHeart ? (
                      <button
                        type="button"
                        data-setup-mix-toggle={item.id}
                        aria-pressed={isInMix}
                        aria-label={`${isInMix ? 'Remove' : 'Add'} ${item.title} ${
                          isInMix ? 'from' : 'to'
                        } My Mix`}
                        title={isInMix ? 'Remove from My Mix' : 'Save to My Mix'}
                        onClick={() => onToggleChosenMeme(item)}
                        className={`absolute right-0.5 bottom-0.5 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-[12px] text-[#6B1B3D] transition-colors active:translate-y-[2px] motion-reduce:transition-none motion-reduce:active:translate-y-0 ${INSET_FOCUS_RING} ${
                          isInMix
                            ? isPicked
                              ? 'bg-[#FBF4EB]'
                              : 'bg-[#F3CC97]'
                            : 'hover:bg-[#FBD9E5]'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 text-[#C43670] ${isInMix ? 'fill-[#C43670]' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    ) : null}
                  </div>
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
                  className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] disabled:shadow-none ${PRESS_FX}`}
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
                  className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] disabled:shadow-none ${PRESS_FX}`}
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                </button>
              </nav>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
