import { changeSurface } from '../../lib/surface-motion';
import { useAuth } from '@clerk/react';
import { MAX_BATCH_FILES, TRASH_RETENTION_DAYS } from '@photostudio/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Download,
  FolderPlus,
  ImagePlus,
  Images,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { triggerBlobDownload } from '../../lib/download';
import {
  formatBytes,
  formatCalendarDate,
  formatShortDate,
  sanitizeZipFilename,
} from '../../lib/format';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';
import { Thumbnail } from '../gallery/Thumbnail';
import { AlbumFolderIcon } from '../landing/StorybookIllustrations';
import { ShareLinkModal } from '../shares/ShareLinkModal';
import './albums.css';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

const TACTILE_PRESS =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-out active:translate-y-[2px] active:shadow-none disabled:active:translate-y-0 motion-reduce:transition-none motion-reduce:active:translate-y-0';

const EMPTY_IDS = [];
const PICKER_PAGE_SIZE = 60;
const PICKER_SEARCH_DEBOUNCE_MS = 250;

function isAbortError(err) {
  return (
    err?.name === 'AbortError' ||
    err?.name === 'CanceledError' ||
    err?.code === 'ERR_CANCELED'
  );
}

const PHOTO_SORT_OPTIONS = [
  { value: 'date_taken_desc', label: 'Date Taken' },
  { value: 'date_added_desc', label: 'Date Added' },
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'size_desc', label: 'File Size' },
  { value: 'custom', label: 'Custom Order' },
];

const ALBUM_INDEX_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'event_date', label: 'Event Date' },
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'most_photos', label: 'Most Photos' },
];

function StationerySortSelect({
  ariaLabel,
  value,
  options,
  disabled = false,
  onChange,
  prefixLabel = null,
  fullWidthOnMobile = false,
  compactMobile = false,
}) {
  const selectControl = (
    <div
      className={`relative inline-flex items-center ${fullWidthOnMobile ? 'w-full sm:w-auto' : ''}`}
    >
      <ArrowUpDown
        className={`pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C43670] ${compactMobile ? 'max-sm:hidden' : ''}`}
        aria-hidden="true"
      />
      <select
        aria-label={ariaLabel}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={`min-h-11 appearance-none cursor-pointer rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] py-2 pr-9 pl-9 text-base font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBD9E5] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm ${compactMobile ? `${fullWidthOnMobile ? 'max-sm:w-full' : 'max-sm:w-[112px]'} max-sm:pl-2 max-sm:pr-7 max-sm:text-[13px]` : ''} ${
          fullWidthOnMobile ? 'w-full sm:w-auto' : ''
        } ${TACTILE_PRESS} ${FOCUS_RING}`}
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            className="bg-[#FBF4EB] font-semibold text-[#6B1B3D]"
          >
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#C43670]"
        aria-hidden="true"
      />
    </div>
  );

  if (!prefixLabel) {
    return selectControl;
  }

  return (
    <label className="inline-flex items-center gap-2 text-sm font-bold text-[#9B5672]">
      <span className={compactMobile ? 'max-sm:hidden' : ''}>{prefixLabel}</span>
      {selectControl}
    </label>
  );
}

function toDateInputValue(isoValue) {
  if (!isoValue) {
    return '';
  }
  const match = String(isoValue).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function StationeryAlbumIllustration({ variant = 'index' }) {
  return (
    <svg
      viewBox="0 0 120 96"
      aria-hidden="true"
      focusable="false"
      className="h-24 w-28 shrink-0"
    >
      {/* Back polaroid card */}
      <g transform="rotate(-7 54 48)">
        <rect
          x="18"
          y="16"
          width="54"
          height="62"
          rx="10"
          fill="#FBC2D6"
          stroke="#C43670"
          strokeWidth="2.5"
        />
        <rect
          x="25"
          y="23"
          width="40"
          height="34"
          rx="5"
          fill="#FBF4EB"
          stroke="#C43670"
          strokeWidth="2"
        />
      </g>

      {/* Front scrapbook frame */}
      <g transform="rotate(5 68 50)">
        <rect
          x="42"
          y="18"
          width="58"
          height="64"
          rx="12"
          fill="#FBF4EB"
          stroke="#C43670"
          strokeWidth="2.5"
        />
        <rect
          x="50"
          y="26"
          width="42"
          height="36"
          rx="6"
          fill="#FBD9E5"
          stroke="#C43670"
          strokeWidth="2"
        />
        {variant === 'index' ? (
          <>
            <circle cx="62" cy="38" r="5" fill="#F3CC97" stroke="#C43670" strokeWidth="2" />
            <path
              d="M52 58 L64 46 L74 54 L81 48 L90 58 Z"
              fill="#F283AF"
              stroke="#C43670"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <path
              d="M62 44 H80 M71 35 V53"
              stroke="#C43670"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="58" cy="34" r="3" fill="#F3CC97" stroke="#C43670" strokeWidth="1.5" />
          </>
        )}
        <line
          x1="54"
          y1="71"
          x2="86"
          y2="71"
          stroke="#C43670"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>

      {/* Corner sunset sticker star */}
      <path
        d="M98 15 L100.5 21 L107 21.5 L102 25.5 L103.5 32 L98 28.5 L92.5 32 L94 25.5 L89 21.5 L95.5 21 Z"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DismissibleAlert({ message, onDismiss }) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-4 py-2.5 text-sm font-semibold text-[#6B1B3D]"
    >
      <div className="flex min-w-0 items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
        <span className="break-words">{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          aria-label="Dismiss error"
          onClick={onDismiss}
          className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function DismissibleStatus({
  message,
  actionLabel,
  actionIcon = 'undo',
  onAction,
  isActionPending = false,
  onDismiss,
}) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2.5 text-sm font-semibold text-[#6B1B3D]"
    >
      <div className="flex min-w-0 items-center gap-2">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
        <span className="break-words">{message}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {actionLabel && onAction ? (
          <button
            type="button"
            disabled={isActionPending}
            onClick={onAction}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
          >
            {actionIcon === 'trash' ? (
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            ) : actionIcon === 'arrow' ? (
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isActionPending ? 'Restoring…' : actionLabel}</span>
          </button>
        ) : null}
        {onDismiss ? (
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={onDismiss}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] text-[#6B1B3D] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AlbumSettingsForm({
  album,
  isSaving,
  error,
  onDismissError,
  onSave,
  onClose,
}) {
  const titleId = useId();
  const descId = useId();
  const dateId = useId();
  const keepEditingBtnRef = useRef(null);

  const [synced, setSynced] = useState(() => ({
    title: (album.title ?? '').trim(),
    description: (album.description ?? '').trim(),
    customDate: toDateInputValue(album.customDate),
  }));
  const [title, setTitle] = useState(album.title ?? '');
  const [description, setDescription] = useState(album.description ?? '');
  const [customDate, setCustomDate] = useState(toDateInputValue(album.customDate));
  const [showDiscardGuard, setShowDiscardGuard] = useState(false);

  const isDirty =
    title.trim() !== synced.title ||
    description.trim() !== synced.description ||
    customDate !== synced.customDate;

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  // Keep form synced with server changes only when the user has no unsaved edits.
  useEffect(() => {
    const nextSynced = {
      title: (album.title ?? '').trim(),
      description: (album.description ?? '').trim(),
      customDate: toDateInputValue(album.customDate),
    };
    if (!isDirtyRef.current) {
      setSynced(nextSynced);
      setTitle(album.title ?? '');
      setDescription(album.description ?? '');
      setCustomDate(nextSynced.customDate);
    }
  }, [album.title, album.description, album.customDate]);

  useEffect(() => {
    if (!isDirty && showDiscardGuard) {
      setShowDiscardGuard(false);
    }
  }, [isDirty, showDiscardGuard]);

  useEffect(() => {
    if (showDiscardGuard) {
      keepEditingBtnRef.current?.focus?.();
    }
  }, [showDiscardGuard]);

  const requestClose = useCallback(() => {
    if (isSaving) {
      return;
    }
    if (isDirtyRef.current) {
      setShowDiscardGuard(true);
      return;
    }
    onClose();
  }, [isSaving, onClose]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key !== 'Escape') {
        return;
      }
      if (document.querySelector('[role="dialog"]')) {
        return;
      }
      event.preventDefault();
      if (showDiscardGuard) {
        setShowDiscardGuard(false);
        return;
      }
      requestClose();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [requestClose, showDiscardGuard]);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || !isDirty || isSaving) {
      return;
    }

    const trimmedDesc = description.trim();
    try {
      await onSave({
        title: trimmedTitle,
        description: trimmedDesc || null,
        customDate: customDate ? new Date(`${customDate}T00:00:00.000Z`).toISOString() : null,
      });
      const committed = {
        title: trimmedTitle,
        description: trimmedDesc,
        customDate,
      };
      setSynced(committed);
      setTitle(committed.title);
      setDescription(committed.description);
      setCustomDate(committed.customDate);
      setShowDiscardGuard(false);
      onClose();
    } catch {
      // Error is surfaced through the dismissible alert banner.
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Edit album details"
      className="album-form space-y-4 p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="bs-font-display text-lg font-semibold text-[#6B1B3D]">Edit Details</h3>
        <button
          type="button"
          onClick={requestClose}
          disabled={isSaving}
          aria-label="Close edit details"
          className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {showDiscardGuard ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border-2 border-dashed border-[#6B1B3D] bg-[#F3CC97] px-3.5 py-2.5 text-sm font-bold text-[#6B1B3D]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
            <span>You have unsaved album details. Discard your edits?</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              ref={keepEditingBtnRef}
              type="button"
              onClick={() => setShowDiscardGuard(false)}
              className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              Keep Editing
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDiscardGuard(false);
                onClose();
              }}
              className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#6B1B3D] bg-[#6B1B3D] px-3.5 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] hover:text-[#6B1B3D] ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              Discard Changes
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <DismissibleAlert
          message={error.message || 'Unable to update album details'}
          onDismiss={onDismissError}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={titleId} className="block text-sm font-bold text-[#6B1B3D]">
            Album Title
          </label>
          <input
            id={titleId}
            type="text"
            value={title}
            maxLength={120}
            required
            onChange={(event) => setTitle(event.target.value)}
            className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-sm ${FOCUS_RING}`}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={dateId} className="block text-sm font-bold text-[#6B1B3D]">
            Event Date
          </label>
          <input
            id={dateId}
            type="date"
            value={customDate}
            onChange={(event) => setCustomDate(event.target.value)}
            className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold tabular-nums text-[#6B1B3D] sm:text-sm ${FOCUS_RING}`}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <label htmlFor={descId} className="block text-sm font-bold text-[#6B1B3D]">
            Album Description
          </label>
          <input
            id={descId}
            type="text"
            maxLength={500}
            value={description}
            placeholder="Optional notes about the album"
            onChange={(event) => setDescription(event.target.value)}
            className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-sm ${FOCUS_RING}`}
          />
        </div>

        <button
          type="submit"
          disabled={isSaving || !isDirty || !title.trim()}
          className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:cursor-not-allowed disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{isSaving ? 'Saving…' : 'Save Album'}</span>
        </button>
      </div>
    </form>
  );
}

function AddPhotosModal({
  isOpen,
  title = 'Add Photos from Library',
  confirmVerb = 'Add',
  excludePhotoIds = EMPTY_IDS,
  initialSelectedIds = EMPTY_IDS,
  isSubmitting = false,
  submitError = null,
  returnFocusRef,
  onUploadPhotos,
  onDismissError,
  onConfirm,
  onClose,
}) {
  const { userId } = useAuth();
  const api = useApiClient();
  const headingId = useId();
  const dialogRef = useRef(null);
  const searchInputRef = useRef(null);
  const initialSelectedIdsRef = useRef(initialSelectedIds);
  initialSelectedIdsRef.current = initialSelectedIds;

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [selectedIds, setSelectedIds] = useState(initialSelectedIds);

  const excludeSet = useMemo(() => new Set(excludePhotoIds), [excludePhotoIds]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setSearchTerm('');
    setDebouncedQ('');
    setSelectedIds([...initialSelectedIdsRef.current]);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      setDebouncedQ('');
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQ(trimmed);
    }, PICKER_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [isOpen, searchTerm]);

  const libraryQuery = useInfiniteQuery({
    queryKey: ['photos', userId, 'album-picker', debouncedQ],
    queryFn: ({ pageParam = 0 }) =>
      api.photos.list({
        trashed: false,
        ...(debouncedQ ? { q: debouncedQ } : {}),
        limit: PICKER_PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      const loadedCount = allPages.reduce((sum, page) => sum + (page.photos?.length ?? 0), 0);
      const total = lastPage?.total ?? 0;
      return loadedCount < total && (lastPage?.photos?.length ?? 0) > 0 ? loadedCount : undefined;
    },
    enabled: Boolean(userId && isOpen),
    retry: false,
  });

  useDialogFocusTrap({
    isOpen,
    dialogRef,
    initialFocusRef: searchInputRef,
    returnFocusRef,
    onClose,
    isDisabled: isSubmitting,
  });

  const { loadedPhotos, totalLibraryCount } = useMemo(() => {
    const pages = libraryQuery.data?.pages ?? [];
    const seen = new Set();
    const deduped = [];
    for (const page of pages) {
      for (const photo of page.photos ?? []) {
        if (!seen.has(photo.id)) {
          seen.add(photo.id);
          deduped.push(photo);
        }
      }
    }
    const total = pages[0]?.total ?? deduped.length;
    return { loadedPhotos: deduped, totalLibraryCount: total };
  }, [libraryQuery.data?.pages]);

  const availablePhotos = useMemo(
    () => loadedPhotos.filter((photo) => !excludeSet.has(photo.id)),
    [loadedPhotos, excludeSet]
  );

  if (!isOpen) {
    return null;
  }

  function toggleSelection(photoId) {
    setSelectedIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  }

  const count = selectedIds.length;
  const confirmLabel =
    count === 0
      ? `${confirmVerb} Photos`
      : `${confirmVerb} ${count} ${count === 1 ? 'Photo' : 'Photos'}`;
  const isLibraryEmpty = !debouncedQ && !libraryQuery.isLoading && totalLibraryCount === 0;

  return (
    <div
      ref={dialogRef}
      data-motion-dialog=""
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#FBF4EB]/90 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="album-dialog flex w-full max-w-[880px] flex-col overflow-hidden text-[#6B1B3D]">
        <div className="album-dialog-heading flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h3 id={headingId} className="bs-font-display text-xl font-semibold break-words text-[#6B1B3D]">
              {title}
            </h3>
            <p className="text-xs font-semibold tabular-nums text-[#6B1B3D]">
              {count} selected · Showing {loadedPhotos.length} of {totalLibraryCount}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close photo picker"
            disabled={isSubmitting}
            onClick={onClose}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 border-b-2 border-[#C43670] bg-[#FBF4EB] px-5 py-3">
          {submitError ? (
            <DismissibleAlert
              message={submitError.message || 'Unable to add selected photos'}
              onDismiss={onDismissError}
            />
          ) : null}

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9B5672]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Search library photos"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search filenames, captions or tags"
              className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] py-2 pr-3.5 pl-10 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-sm ${FOCUS_RING}`}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {libraryQuery.isLoading ? (
            <div
              role="status"
              aria-label="Loading library photos"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
            >
              {Array.from({ length: 8 }, (_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="bs-skeleton aspect-square rounded-[16px] border-2 border-[#C43670]"
                />
              ))}
            </div>
          ) : libraryQuery.error && loadedPhotos.length === 0 ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBC2D6] p-6 text-center"
            >
              <p className="text-sm font-bold text-[#6B1B3D]">
                {libraryQuery.error.message || 'Unable to load Library photos'}
              </p>
              <button
                type="button"
                onClick={() => libraryQuery.refetch()}
                disabled={libraryQuery.isFetching}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : isLibraryEmpty ? (
            <div className="rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] px-5 py-8 text-center">
              <p className="text-base font-extrabold text-[#6B1B3D]">
                No photos in your Library yet
              </p>
              {onUploadPhotos ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onUploadPhotos();
                  }}
                  className={`mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${TACTILE_PRESS} ${FOCUS_RING}`}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload Photos</span>
                </button>
              ) : null}
            </div>
          ) : debouncedQ && availablePhotos.length === 0 ? (
            <div className="rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] px-5 py-8 text-center">
              <p className="text-base font-extrabold text-[#6B1B3D]">No matching photos</p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setDebouncedQ('');
                }}
                className={`mt-3 inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBD9E5] px-4 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${TACTILE_PRESS} ${FOCUS_RING}`}
              >
                Clear search
              </button>
            </div>
          ) : availablePhotos.length === 0 && !libraryQuery.hasNextPage ? (
            <div className="rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] px-5 py-8 text-center">
              <p className="text-base font-extrabold text-[#6B1B3D]">
                All your Library photos are in this album
              </p>
              <p className="mt-1 text-sm font-semibold text-[#9B5672]">
                Upload more photos to add them here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {availablePhotos.length > 0 ? (
                <div className="bs-stagger grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {availablePhotos.map((photo) => {
                    const isSelected = selectedIds.includes(photo.id);
                    const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
                    const photoDate = formatShortDate(photo.capturedAt ?? photo.createdAt);
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleSelection(photo.id)}
                        className={`group relative flex min-h-11 flex-col overflow-hidden rounded-[16px] border-2 border-[#C43670] text-left ${TACTILE_PRESS} ${FOCUS_RING} ${
                          isSelected
                            ? 'bg-[#F3CC97] shadow-[0_2px_0_#6B1B3D]'
                            : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                        }`}
                      >
                        <div className="relative aspect-square w-full overflow-hidden bg-[#1E1E20]">
                          <Thumbnail
                            key={previewSrc}
                            src={previewSrc}
                            alt={photo.filename}
                            crossOrigin="anonymous"
                            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03] motion-reduce:transform-none"
                          />
                          <span
                            aria-hidden="true"
                            className={`absolute top-2 right-2 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] ${
                              isSelected
                                ? 'bg-[#F3CC97] text-[#6B1B3D]'
                                : 'bg-[#FBF4EB] text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        </div>
                        <div className="min-w-0 space-y-0.5 px-2.5 py-2">
                          <span
                            title={photo.filename}
                            className="block truncate text-sm font-bold text-[#6B1B3D]"
                          >
                            {photo.filename}
                          </span>
                          <span className="flex items-center gap-1 text-xs font-medium tabular-nums text-[#6B1B3D]">
                            <span>{photoDate}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatBytes(photo.sizeBytes)}</span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-center text-sm font-bold text-[#6B1B3D]">
                  These photos are in this album. Load more to find older photos.
                </p>
              )}

              {libraryQuery.error ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 py-2.5 text-sm font-bold text-[#6B1B3D]"
                >
                  <span>{libraryQuery.error.message || 'Unable to load more photos'}</span>
                  <button
                    type="button"
                    disabled={libraryQuery.isFetchingNextPage}
                    onClick={() => libraryQuery.fetchNextPage()}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : null}

              {libraryQuery.hasNextPage ? (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={libraryQuery.isFetchingNextPage}
                    onClick={() => libraryQuery.fetchNextPage()}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
                  >
                    {libraryQuery.isFetchingNextPage ? (
                      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : null}
                    <span>{libraryQuery.isFetchingNextPage ? 'Loading more…' : 'Load more'}</span>
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t-2 border-[#C43670] bg-[#FBD9E5] px-5 py-3.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] disabled:opacity-50 ${FOCUS_RING}`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={count === 0 || isSubmitting}
            onClick={() => onConfirm(selectedIds)}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:cursor-not-allowed disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Adding…' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function DeleteAlbumDialog({
  isOpen,
  album,
  photoCount,
  isDeleting,
  error,
  returnFocusRef,
  onDismissError,
  onDeleteAlbumOnly,
  onDeleteWithPhotos,
  onClose,
}) {
  const headingId = useId();
  const descId = useId();
  const dialogRef = useRef(null);
  const cancelBtnRef = useRef(null);

  useDialogFocusTrap({
    isOpen: Boolean(isOpen && album),
    dialogRef,
    initialFocusRef: cancelBtnRef,
    returnFocusRef,
    onClose,
    isDisabled: isDeleting,
  });

  if (!isOpen || !album) {
    return null;
  }

  return (
    <div
      ref={dialogRef}
      data-motion-dialog=""
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      aria-describedby={descId}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#FBF4EB]/90 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div className="album-dialog w-full max-w-lg space-y-4 overflow-y-auto p-4 text-[#6B1B3D] sm:p-5">
        <div className="space-y-1.5">
          <h3 id={headingId} className="bs-font-display text-xl font-semibold break-words text-[#6B1B3D]">
            Delete &ldquo;{album.title}&rdquo;?
          </h3>
          <p id={descId} className="text-sm leading-relaxed font-semibold text-[#6B1B3D]">
            This album contains{' '}
            <span className="font-extrabold tabular-nums">
              {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
            </span>
            . Deleting only the album keeps every photo safely in your Library.
            {photoCount > 0
              ? ` If you move photos to Trash, you can recover them for ${TRASH_RETENTION_DAYS} days before permanent removal.`
              : ''}
          </p>
        </div>

        {error ? (
          <DismissibleAlert
            message={error.message || 'Unable to delete album'}
            onDismiss={onDismissError}
          />
        ) : null}

        <div className="space-y-3">
          <div className="grid gap-2 min-[380px]:grid-cols-2">
            <button
              ref={cancelBtnRef}
              type="button"
              disabled={isDeleting}
              onClick={onClose}
              className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={onDeleteAlbumOnly}
              className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-4 py-2 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              {isDeleting ? 'Deleting…' : 'Delete Album Only (Keep Photos)'}
            </button>
          </div>

          {photoCount > 0 ? (
            <div className="space-y-2 rounded-[16px] border-2 border-dashed border-[#6B1B3D] bg-[#FBF4EB] p-3">
              <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#6B1B3D]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                <span>Moves {photoCount} {photoCount === 1 ? 'photo' : 'photos'} to Trash</span>
              </p>
              <button
                type="button"
                disabled={isDeleting}
                onClick={onDeleteWithPhotos}
                className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#6B1B3D] bg-[#6B1B3D] px-4 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] hover:text-[#6B1B3D] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isDeleting ? 'Moving to Trash…' : 'Delete Album & Move Photos to Trash'}
                </span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}



function AlbumIndexControls({
  hasAlbums,
  indexSearch,
  setIndexSearch,
  indexSort,
  setIndexSort,
  isNewAlbumOpen,
  onToggleNew,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const toggleRef = useRef(null);
  const searchRef = useRef(null);
  const searchId = useId();

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus({ preventScroll: true });
  }, [searchOpen]);

  return (
    <div className="album-index-controls" data-search-open={searchOpen}>
      <h2 className="sr-only">Albums</h2>
      {hasAlbums ? (
        <div className="album-index-sort">
          <StationerySortSelect
            ariaLabel="Sort albums by"
            value={indexSort}
            options={ALBUM_INDEX_SORT_OPTIONS}
            onChange={setIndexSort}
            compactMobile
          />
        </div>
      ) : null}
      <button
        type="button"
        aria-expanded={isNewAlbumOpen}
        onClick={onToggleNew}
        className={`album-index-create inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-3 text-sm font-bold shadow-[0_2px_0_#6B1B3D] ${TACTILE_PRESS} ${FOCUS_RING} ${
          isNewAlbumOpen
            ? 'bg-[#F283AF] text-[#6B1B3D]'
            : 'bg-[#C43670] text-[#FBF4EB] hover:bg-[#F283AF] hover:text-[#6B1B3D]'
        }`}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        New Album
      </button>
      {hasAlbums ? (
        <>
          <div id={searchId} hidden={!searchOpen} className="album-search-inline min-w-0">
            {searchOpen ? (
              <input
                ref={searchRef}
                type="search"
                aria-label="Search albums"
                value={indexSearch}
                onChange={(event) => setIndexSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    changeSurface(
                      'album-search',
                      () => {
                        setSearchOpen(false);
                        toggleRef.current?.focus();
                      },
                      { backwards: true }
                    );
                  }
                }}
                placeholder="Search albums..."
                className={`min-h-11 w-full rounded-[12px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-base text-[#6B1B3D] ${FOCUS_RING}`}
              />
            ) : null}
          </div>
          <button
            ref={toggleRef}
            type="button"
            aria-label="Search albums"
            title="Search albums"
            aria-expanded={searchOpen}
            aria-controls={searchId}
            onClick={() => {
              if (searchOpen) {
                changeSurface('album-search', () => setSearchOpen(false), { backwards: true });
              } else {
                setSearchOpen(true);
              }
            }}
            className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#C43670] text-[#6B1B3D] ${searchOpen || indexSearch ? 'bg-[#F9C6D8]' : 'bg-[#FBF4EB]'} ${FOCUS_RING}`}
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>
        </>
      ) : null}
    </div>
  );
}

export function AlbumsView({
  selectedAlbumId: controlledAlbumId,
  onSelectAlbum,
  onSelectPhoto,
  onUploadToAlbum,
  onViewTrash,
  onActiveAlbumChange,
  onIndexSummaryChange,
}) {
  const { userId } = useAuth();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [isCompactSelection, setIsCompactSelection] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );

  useEffect(() => {
    const updateCompactSelection = () => setIsCompactSelection(window.innerWidth < 640);
    window.addEventListener('resize', updateCompactSelection);
    return () => window.removeEventListener('resize', updateCompactSelection);
  }, []);

  const isControlled = onSelectAlbum !== undefined;
  const [uncontrolledAlbumId, setUncontrolledAlbumId] = useState(null);
  const selectedAlbumId = isControlled ? controlledAlbumId ?? null : uncontrolledAlbumId;

  const setSelectedAlbumId = useCallback(
    (nextAlbumId) => {
      if (isControlled) {
        onSelectAlbum(nextAlbumId);
      } else {
        setUncontrolledAlbumId(nextAlbumId);
      }
    },
    [isControlled, onSelectAlbum]
  );

  const newTitleId = useId();
  const newDescId = useId();
  const newDateId = useId();
  const deleteTriggerRef = useRef(null);
  const addPhotosTriggerRef = useRef(null);
  const emptyAddPhotosTriggerRef = useRef(null);
  const activeAddPhotosReturnRef = useRef(null);
  const newAlbumPickerTriggerRef = useRef(null);

  // Index state
  const [newAlbumManualOpen, setNewAlbumManualOpen] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCustomDate, setNewCustomDate] = useState('');
  const [newPhotoIds, setNewPhotoIds] = useState([]);
  const [isNewAlbumPickerOpen, setIsNewAlbumPickerOpen] = useState(false);
  const [indexSearch, setIndexSearch] = useState('');
  const [indexSort, setIndexSort] = useState('newest');
  const [indexNotice, setIndexNotice] = useState(null);

  // Detail state
  const [isEditDetailsOpen, setIsEditDetailsOpen] = useState(false);
  const [expandedDescriptionAlbumId, setExpandedDescriptionAlbumId] = useState(null);
  const [isAddPhotosOpen, setIsAddPhotosOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [stripAlbumZipExif, setStripAlbumZipExif] = useState(true);
  const [detailNotice, setDetailNotice] = useState(null);
  const [undoRemoval, setUndoRemoval] = useState(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState([]);
  const [openMenu, setOpenMenu] = useState(null);
  const [shareLinkAlbum, setShareLinkAlbum] = useState(null);
  const [draggedPhotoId, setDraggedPhotoId] = useState(null);
  const [dragOverPhotoId, setDragOverPhotoId] = useState(null);
  const zipAbortControllerRef = useRef(null);

  const closeMenuAnimated = useCallback(() => {
    changeSurface('menu', () => setOpenMenu(null), { backwards: true });
  }, []);

  const toggleMenuAnimated = useCallback(
    (menuKey) => {
      const isClosing = openMenu === menuKey;
      changeSurface(
        'menu',
        () => setOpenMenu((prev) => (prev === menuKey ? null : menuKey)),
        { backwards: isClosing }
      );
    },
    [openMenu]
  );

  useEffect(() => {
    if (!openMenu) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closeMenuAnimated();
      }
    }

    function handlePointerDown(event) {
      if (!(event.target instanceof Element) || !event.target.closest('[data-album-menu-root]')) {
        closeMenuAnimated();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [openMenu, closeMenuAnimated]);

  // Escape exits in-album Select mode cleanly when no modal, menu, or Edit Details panel is open.
  useEffect(() => {
    if (!isSelecting) {
      return undefined;
    }

    function handleSelectEscape(event) {
      if (event.key !== 'Escape') {
        return;
      }
      if (openMenu || isEditDetailsOpen || document.querySelector('[role="dialog"]')) {
        return;
      }
      event.preventDefault();
      setIsSelecting(false);
      setSelectedPhotoIds([]);
    }

    window.addEventListener('keydown', handleSelectEscape);
    return () => {
      window.removeEventListener('keydown', handleSelectEscape);
    };
  }, [isSelecting, openMenu, isEditDetailsOpen]);

  const albumsQuery = useQuery({
    queryKey: ['albums', userId],
    queryFn: () => api.albums.list(),
    enabled: Boolean(userId),
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ['album', userId, selectedAlbumId],
    queryFn: () => api.albums.getById(selectedAlbumId),
    enabled: Boolean(userId && selectedAlbumId),
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: (payload) => api.albums.create(payload),
    onSuccess: async (data, variables) => {
      const createdAlbum = data?.album;
      const createdTitle = createdAlbum?.title ?? variables.title;
      setNewTitle('');
      setNewDescription('');
      setNewCustomDate('');
      setNewPhotoIds([]);
      setNewAlbumManualOpen(false);
      setIndexNotice({
        message: `Created album "${createdTitle}".`,
        actionLabel: createdAlbum?.id ? 'Open Album' : null,
        actionIcon: 'arrow',
        onAction: createdAlbum?.id
          ? () => {
              setIndexNotice(null);
              setSelectedAlbumId(createdAlbum.id);
            }
          : null,
      });
      await queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ albumId, patch }) => api.albums.update(albumId, patch),
    onSuccess: async (_data, variables) => {
      if (variables.statusMessage) {
        setUndoRemoval(null);
        setDetailNotice(variables.statusMessage);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, variables.albumId] }),
      ]);
    },
  });

  const addPhotosMutation = useMutation({
    mutationFn: ({ albumId, photoIds }) => api.albums.addPhotos(albumId, photoIds),
    onSuccess: async (_data, variables) => {
      setIsAddPhotosOpen(false);
      setUndoRemoval(null);
      setDetailNotice(
        variables.statusMessage ??
          `Added ${variables.photoIds.length} ${
            variables.photoIds.length === 1 ? 'photo' : 'photos'
          } to album.`
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, variables.albumId] }),
      ]);
    },
  });

  const removePhotoMutation = useMutation({
    mutationFn: ({ albumId, photoId }) => api.albums.removePhoto(albumId, photoId),
    onSuccess: async (_data, variables) => {
      setDetailNotice(null);
      setUndoRemoval({
        albumId: variables.albumId,
        photoIds: [variables.photoId],
        message: 'Removed from the album. The photo is still in your Library.',
      });
      setSelectedPhotoIds((prev) => prev.filter((id) => id !== variables.photoId));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, variables.albumId] }),
      ]);
    },
  });

  const reorderPhotosMutation = useMutation({
    mutationFn: ({ albumId, photoIds }) => api.albums.reorderPhotos(albumId, photoIds),
    onSuccess: async (data, variables) => {
      setDraggedPhotoId(null);
      setDragOverPhotoId(null);
      setUndoRemoval(null);
      setDetailNotice('Saved custom photo order.');
      queryClient.setQueryData(['album', userId, variables.albumId], data);
      await queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
  });

  const batchRemoveMutation = useMutation({
    mutationFn: async ({ albumId, photoIds }) => {
      const results = await Promise.allSettled(
        photoIds.map((photoId) => api.albums.removePhoto(albumId, photoId))
      );
      const removedIds = [];
      let firstError = null;
      results.forEach((result, idx) => {
        if (result.status === 'fulfilled') {
          removedIds.push(photoIds[idx]);
        } else if (!firstError) {
          firstError = result.reason;
        }
      });
      if (removedIds.length === 0 && firstError) {
        throw firstError;
      }
      return {
        albumId,
        removedIds,
        failedCount: photoIds.length - removedIds.length,
      };
    },
    onSuccess: async ({ albumId, removedIds, failedCount }) => {
      const removedSet = new Set(removedIds);
      setSelectedPhotoIds((prev) => prev.filter((id) => !removedSet.has(id)));
      setDetailNotice(null);
      const count = removedIds.length;
      const pluralNoun = count === 1 ? 'photo' : 'photos';
      setUndoRemoval({
        albumId,
        photoIds: removedIds,
        message:
          failedCount > 0
            ? `Removed ${count} ${pluralNoun} from album (${failedCount} failed) — originals stay in Library`
            : count === 1
              ? 'Removed from the album. The photo is still in your Library.'
              : `Removed ${count} photos from album — originals stay in Library`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, albumId] }),
      ]);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ albumId, mode }) => api.albums.remove(albumId, { mode }),
    onSuccess: async (data, variables) => {
      const deletedTitle = variables.albumTitle ?? 'album';
      const trashedCount = data?.trashedPhotosCount ?? 0;
      setConfirmDelete(false);
      setNewAlbumManualOpen(null);
      const movedToTrash = variables.mode === 'with_photos_trash' && trashedCount > 0;
      setIndexNotice({
        message: movedToTrash
          ? `Deleted album "${deletedTitle}" and moved ${trashedCount} ${
              trashedCount === 1 ? 'photo' : 'photos'
            } to Trash.`
          : `Deleted album "${deletedTitle}".`,
        actionLabel: movedToTrash && onViewTrash ? 'View Trash' : null,
        actionIcon: 'trash',
        onAction:
          movedToTrash && onViewTrash
            ? () => {
                setIndexNotice(null);
                onViewTrash();
              }
            : null,
      });
      setSelectedAlbumId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
      ]);
    },
  });

  const downloadAlbumZipMutation = useMutation({
    mutationFn: async ({ albumId, photoIds, stripExif }) => {
      zipAbortControllerRef.current?.abort();
      const controller = new AbortController();
      zipAbortControllerRef.current = controller;
      try {
        const blob = photoIds
          ? await api.exports.downloadZip({ photoIds, stripExif }, { signal: controller.signal })
          : await api.exports.downloadZip({ albumId, stripExif }, { signal: controller.signal });
        return { blob, cancelled: false };
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) {
          return { blob: null, cancelled: true };
        }
        throw err;
      } finally {
        if (zipAbortControllerRef.current === controller) {
          zipAbortControllerRef.current = null;
        }
      }
    },
    onSuccess: (result, { albumTitle, photoIds }) => {
      if (result?.cancelled || !result?.blob) {
        setUndoRemoval(null);
        setDetailNotice('ZIP export cancelled.');
        return;
      }
      const safeTitle = sanitizeZipFilename(albumTitle, 'album');
      const filename = photoIds ? `${safeTitle}-selected.zip` : `${safeTitle}.zip`;
      triggerBlobDownload(result.blob, filename);
      setUndoRemoval(null);
      setDetailNotice(`Downloaded "${filename}".`);
    },
  });

  const resetDetailState = useCallback(() => {
    zipAbortControllerRef.current?.abort();
    zipAbortControllerRef.current = null;
    setConfirmDelete(false);
    setIsEditDetailsOpen(false);
    setIsAddPhotosOpen(false);
    setStripAlbumZipExif(true);
    setDetailNotice(null);
    setUndoRemoval(null);
    setIsSelecting(false);
    setSelectedPhotoIds([]);
    setOpenMenu(null);
    setDraggedPhotoId(null);
    setDragOverPhotoId(null);
    updateMutation.reset();
    addPhotosMutation.reset();
    removePhotoMutation.reset();
    reorderPhotosMutation.reset();
    batchRemoveMutation.reset();
    deleteMutation.reset();
    downloadAlbumZipMutation.reset();
    // Mutation reset functions are stable per TanStack Query lifecycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset detail state and all mutation errors when switching or exiting albums.
  const prevAlbumIdRef = useRef(selectedAlbumId);
  useEffect(() => {
    if (prevAlbumIdRef.current !== selectedAlbumId) {
      prevAlbumIdRef.current = selectedAlbumId;
      resetDetailState();
    }
  }, [selectedAlbumId, resetDetailState]);

  // Report active album metadata back to HomePage for toolbar pill & upload targeting.
  const loadedAlbum = detailQuery.data?.album ?? null;
  const loadedPhotos = detailQuery.data?.photos ?? [];
  useEffect(() => {
    if (!onActiveAlbumChange) {
      return;
    }
    if (!selectedAlbumId) {
      onActiveAlbumChange(null);
      return;
    }
    if (loadedAlbum) {
      onActiveAlbumChange({
        id: loadedAlbum.id,
        title: loadedAlbum.title,
        photoCount: loadedPhotos.length,
        status: 'ready',
      });
      return;
    }
    if (detailQuery.error) {
      onActiveAlbumChange({
        id: selectedAlbumId,
        title: null,
        photoCount: null,
        status: 'error',
      });
      return;
    }
    onActiveAlbumChange({
      id: selectedAlbumId,
      title: null,
      photoCount: null,
      status: 'loading',
    });
  }, [onActiveAlbumChange, selectedAlbumId, loadedAlbum, loadedPhotos.length, detailQuery.error]);

  useEffect(() => {
    return () => {
      onActiveAlbumChange?.(null);
      onIndexSummaryChange?.(null);
    };
  }, [onActiveAlbumChange, onIndexSummaryChange]);

  function handleCreateAlbum(event) {
    event.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed || createMutation.isPending) {
      return;
    }

    createMutation.mutate({
      title: trimmed,
      description: newDescription.trim() || null,
      customDate: newCustomDate ? new Date(`${newCustomDate}T00:00:00.000Z`).toISOString() : null,
      ...(newPhotoIds.length > 0 ? { photoIds: newPhotoIds } : {}),
    });
  }

  function handleBackToAlbums() {
    resetDetailState();
    setSelectedAlbumId(null);
  }

  function togglePhotoSelection(photoId) {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  }

  function handleSelectAllAlbumPhotos(photos) {
    setSelectedPhotoIds(photos.map((photo) => photo.id));
  }

  const albums = useMemo(() => albumsQuery.data?.albums ?? [], [albumsQuery.data?.albums]);

  const filteredAndSortedAlbums = useMemo(() => {
    const q = indexSearch.trim().toLowerCase();
    const filtered = q
      ? albums.filter(
          (album) =>
            album.title?.toLowerCase().includes(q) ||
            album.description?.toLowerCase().includes(q)
        )
      : albums;

    return [...filtered].sort((a, b) => {
      if (indexSort === 'name_asc') {
        return String(a.title ?? '').localeCompare(String(b.title ?? ''), undefined, {
          sensitivity: 'base',
        });
      }
      if (indexSort === 'most_photos') {
        const diff = (b.photoCount ?? 0) - (a.photoCount ?? 0);
        if (diff !== 0) {
          return diff;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (indexSort === 'event_date') {
        const aHas = Boolean(a.customDate);
        const bHas = Boolean(b.customDate);
        if (aHas && !bHas) {
          return -1;
        }
        if (!aHas && bHas) {
          return 1;
        }
        if (aHas && bHas) {
          const diff = new Date(b.customDate).getTime() - new Date(a.customDate).getTime();
          if (diff !== 0) {
            return diff;
          }
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      // newest
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [albums, indexSearch, indexSort]);

  useEffect(() => {
    if (!onIndexSummaryChange) {
      return;
    }
    if (selectedAlbumId) {
      onIndexSummaryChange(null);
      return;
    }
    onIndexSummaryChange({
      visibleCount: filteredAndSortedAlbums.length,
      totalCount: albums.length,
      isFiltered: Boolean(indexSearch.trim()),
      isLoading: albumsQuery.isLoading,
      isError: Boolean(albumsQuery.error),
    });
  }, [
    onIndexSummaryChange,
    selectedAlbumId,
    filteredAndSortedAlbums.length,
    albums.length,
    indexSearch,
    albumsQuery.isLoading,
    albumsQuery.error,
  ]);

  if (selectedAlbumId) {
    const album = loadedAlbum;
    const photos = loadedPhotos;
    const effectiveCoverPhotoId = album?.coverPhotoId ?? photos[0]?.id ?? null;

    const isSavingDetails =
      updateMutation.isPending && updateMutation.variables?.kind === 'details';
    const isUpdatingSort = updateMutation.isPending && updateMutation.variables?.kind === 'sort';
    const updatingCoverPhotoId =
      updateMutation.isPending && updateMutation.variables?.kind === 'cover'
        ? updateMutation.variables?.patch?.coverPhotoId
        : null;

    const detailUpdateError =
      updateMutation.error && updateMutation.variables?.kind !== 'details'
        ? updateMutation.error
        : null;
    const inlineDetailsError =
      updateMutation.error && updateMutation.variables?.kind === 'details'
        ? updateMutation.error
        : null;
    const isBatchBusy = downloadAlbumZipMutation.isPending || batchRemoveMutation.isPending;
    const dateStampLabel = album?.customDate
      ? `Event: ${formatCalendarDate(album.customDate)}`
      : album
        ? `Created: ${formatShortDate(album.createdAt)}`
        : '';
    const totalAlbumBytes = photos.reduce((sum, photo) => sum + (Number(photo.sizeBytes) || 0), 0);
    const selectedIdSet = new Set(selectedPhotoIds);
    const selectedBytes = photos.reduce(
      (sum, photo) => sum + (selectedIdSet.has(photo.id) ? Number(photo.sizeBytes) || 0 : 0),
      0
    );
    const exceedsZipLimit = selectedPhotoIds.length > MAX_BATCH_FILES;
    const removingPhotoId = removePhotoMutation.isPending
      ? removePhotoMutation.variables?.photoId ?? null
      : null;
    const batchRemovingIdSet = batchRemoveMutation.isPending
      ? new Set(batchRemoveMutation.variables?.photoIds ?? [])
      : null;
    const activeZipSummary = downloadAlbumZipMutation.isPending
      ? {
          count: downloadAlbumZipMutation.variables?.itemCount ?? photos.length,
          bytes: downloadAlbumZipMutation.variables?.totalBytes ?? totalAlbumBytes,
        }
      : null;

    const handleSortChange = (nextSort) => {
      if (!album || nextSort === (album.sortPreference ?? 'date_taken_desc')) {
        return;
      }
      const option = PHOTO_SORT_OPTIONS.find((item) => item.value === nextSort);
      updateMutation.mutate({
        albumId: album.id,
        patch: { sortPreference: nextSort },
        kind: 'sort',
        statusMessage: `Sorted photos by ${option?.label ?? nextSort}.`,
      });
    };

    const commitPhotoReorder = (nextPhotoIds) => {
      if (!album || nextPhotoIds.length === 0) {
        return;
      }
      const currentIds = photos.map((p) => p.id);
      const changed = nextPhotoIds.some((id, idx) => id !== currentIds[idx]);
      if (!changed) {
        return;
      }
      reorderPhotosMutation.mutate({
        albumId: album.id,
        photoIds: nextPhotoIds,
      });
    };

    const movePhotoInOrder = (sourceId, targetId) => {
      if (!sourceId || !targetId || sourceId === targetId) {
        return;
      }
      const ids = photos.map((p) => p.id);
      const fromIndex = ids.indexOf(sourceId);
      const toIndex = ids.indexOf(targetId);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
        return;
      }
      const nextIds = [...ids];
      const [moved] = nextIds.splice(fromIndex, 1);
      nextIds.splice(toIndex, 0, moved);
      commitPhotoReorder(nextIds);
    };

    const movePhotoByOffset = (photoIndex, delta) => {
      const targetIndex = photoIndex + delta;
      if (photoIndex < 0 || targetIndex < 0 || targetIndex >= photos.length) {
        return;
      }
      const nextIds = photos.map((p) => p.id);
      const [moved] = nextIds.splice(photoIndex, 1);
      nextIds.splice(targetIndex, 0, moved);
      commitPhotoReorder(nextIds);
    };

    const renderThreeActionControls = (compact = false) =>
      album ? (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {/* 1. Unified Add Photos menu (From Library + Upload from Device) */}
          <div className="relative" data-album-menu-root="add">
            <button
              ref={addPhotosTriggerRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'add'}
              onClick={() => toggleMenuAnimated('add')}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] max-sm:w-[104px] max-sm:justify-center max-sm:gap-0 max-sm:px-2 max-sm:text-[13px] ${
                compact ? 'px-3 py-2' : 'px-3.5 py-2'
              } text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              <ImagePlus className="h-4 w-4 max-sm:hidden" aria-hidden="true" />
              <span>Add Photos</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-150 max-sm:hidden motion-reduce:transition-none ${
                  openMenu === 'add' ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {openMenu === 'add' ? (
              <div
                role="menu"
                aria-label="Add photos options"
                className="absolute left-0 z-30 mt-2 w-56 space-y-1 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-1.5 shadow-[0_3px_0_#6B1B3D] sm:right-0 sm:left-auto"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    activeAddPhotosReturnRef.current = addPhotosTriggerRef.current;
                    addPhotosMutation.reset();
                    changeSurface('dialog', () => {
                      setOpenMenu(null);
                      setIsAddPhotosOpen(true);
                    });
                  }}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] ${FOCUS_RING}`}
                >
                  <Images className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  <span>From Library</span>
                </button>
                {onUploadToAlbum ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenuAnimated();
                      onUploadToAlbum();
                    }}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] ${FOCUS_RING}`}
                  >
                    <Upload className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                    <span>Upload from Device</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* 2. Select toggle */}
          {photos.length > 0 ? (
            <button
              type="button"
              aria-pressed={isSelecting}
              onClick={() => {
                if (openMenu) {
                  closeMenuAnimated();
                }
                if (isSelecting) {
                  setIsSelecting(false);
                  setSelectedPhotoIds([]);
                } else {
                  setIsSelecting(true);
                }
              }}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] max-sm:w-[64px] max-sm:justify-center max-sm:gap-0 max-sm:px-2 max-sm:text-[13px] ${
                compact ? 'px-3 py-2' : 'px-3.5 py-2'
              } text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${TACTILE_PRESS} ${FOCUS_RING} ${
                isSelecting ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
              }`}
            >
              <CheckSquare className="h-4 w-4 max-sm:hidden" aria-hidden="true" />
              <span>{isSelecting ? 'Done' : 'Select'}</span>
            </button>
          ) : null}

          {photos.length > 0 && !isSelecting ? (
            <div className="min-w-0">
              <StationerySortSelect
                ariaLabel="Sort photos by"
                value={album.sortPreference ?? 'date_taken_desc'}
                options={PHOTO_SORT_OPTIONS}
                disabled={isUpdatingSort}
                onChange={handleSortChange}
                compactMobile
              />
            </div>
          ) : null}

          {/* 3. Album overflow menu (Edit Details, Download All + EXIF toggle, Delete Album) */}
          <div className="relative max-sm:absolute max-sm:top-0 max-sm:right-0" data-album-menu-root="album">
            <button
              ref={deleteTriggerRef}
              type="button"
              aria-label="Album menu"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'album'}
              onClick={() => toggleMenuAnimated('album')}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[16px] border-2 border-[#C43670] px-2.5 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${TACTILE_PRESS} ${FOCUS_RING} ${
                openMenu === 'album' ? 'bg-[#F283AF]' : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {openMenu === 'album' ? (
              <div
                role="menu"
                aria-label="Album actions"
                className="absolute right-0 z-30 mt-2 max-h-[70dvh] w-[min(18rem,calc(100vw-2rem))] space-y-1.5 overflow-y-auto rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-2 shadow-[0_3px_0_#6B1B3D]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    changeSurface('album-form', () => {
                      setOpenMenu(null);
                      setIsEditDetailsOpen((prev) => !prev);
                    });
                  }}
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] ${FOCUS_RING}`}
                >
                  <Pencil className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  <span>{isEditDetailsOpen ? 'Hide Edit Details' : 'Edit Details'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    changeSurface('dialog', () => {
                      setOpenMenu(null);
                      setShareLinkAlbum(album);
                    });
                  }}
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] ${FOCUS_RING}`}
                >
                  <Link2 className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  <span>Share Link</span>
                </button>

                {photos.length > 0 ? (
                  <div className="space-y-1.5 bg-[#FBD9E5] p-2.5">
                    <p className="px-1 text-xs font-bold tabular-nums text-[#6B1B3D]">
                      {photos.length} {photos.length === 1 ? 'photo' : 'photos'} · {formatBytes(totalAlbumBytes)}
                    </p>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-sm font-semibold text-[#6B1B3D]">
                      <input
                        type="checkbox"
                        aria-label="Remove location and camera details"
                        checked={stripAlbumZipExif}
                        onChange={(event) => setStripAlbumZipExif(event.target.checked)}
                        disabled={downloadAlbumZipMutation.isPending}
                        className={`h-5 w-5 shrink-0 rounded accent-[#C43670] ${FOCUS_RING}`}
                      />
                      <span>Remove location and camera details</span>
                    </label>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={downloadAlbumZipMutation.isPending}
                      onClick={() => {
                        closeMenuAnimated();
                        downloadAlbumZipMutation.mutate({
                          albumId: album.id,
                          albumTitle: album.title,
                          stripExif: stripAlbumZipExif,
                          itemCount: photos.length,
                          totalBytes: totalAlbumBytes,
                        });
                      }}
                      className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {downloadAlbumZipMutation.isPending &&
                        !downloadAlbumZipMutation.variables?.photoIds
                          ? 'Zipping…'
                          : 'Download All (.zip)'}
                      </span>
                    </button>
                  </div>
                ) : null}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    deleteMutation.reset();
                    changeSurface('dialog', () => {
                      setOpenMenu(null);
                      setConfirmDelete(true);
                    });
                  }}
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#C43670] transition-colors hover:bg-[#FBC2D6] hover:text-[#6B1B3D] ${FOCUS_RING}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete Album</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null;

    const renderPhotoOverflowMenu = (
      photo,
      isCover,
      isRemoving = false,
      placement = 'inline',
      alignLeftOnMobile = false,
      photoIndex = 0,
      totalPhotos = photos.length
    ) => {
      const menuKey = `photo:${photo.id}`;
      const isMenuOpen = openMenu === menuKey && !isRemoving;
      return (
        <div
          className={placement === 'corner' ? 'absolute top-2 right-2 z-20' : 'relative shrink-0'}
          data-album-menu-root={menuKey}
        >
          <button
            type="button"
            disabled={isRemoving}
            aria-label={`Photo actions for ${photo.filename}`}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            onClick={(event) => {
              event.stopPropagation();
              toggleMenuAnimated(menuKey);
            }}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] text-[#6B1B3D] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING} ${
              isMenuOpen
                ? 'bg-[#F283AF] shadow-[0_2px_0_#C43670]'
                : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
            }`}
          >
            {isRemoving ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {isMenuOpen ? (
            <div
              role="menu"
              aria-label={`Actions for ${photo.filename}`}
              className={`absolute right-0 z-30 mt-1.5 w-52 space-y-1 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-1.5 shadow-[0_3px_0_#6B1B3D] ${alignLeftOnMobile ? 'max-sm:left-0 max-sm:right-auto' : ''}`}
            >
              {!isCover ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={updateMutation.isPending}
                  onClick={() => {
                    closeMenuAnimated();
                    updateMutation.mutate({
                      albumId: album.id,
                      patch: { coverPhotoId: photo.id },
                      kind: 'cover',
                      statusMessage: `Updated cover photo to "${photo.filename}".`,
                    });
                  }}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#F3CC97] disabled:opacity-50 ${FOCUS_RING}`}
                >
                  <Star className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  <span>{updatingCoverPhotoId === photo.id ? 'Setting…' : 'Set as Cover'}</span>
                </button>
              ) : (
                <div className="flex min-h-11 items-center gap-2 px-3 py-2 text-sm font-bold text-[#9B5672]">
                  <Star className="h-4 w-4 fill-current text-[#C43670]" aria-hidden="true" />
                  <span>Current Cover</span>
                </div>
              )}

              {totalPhotos > 1 ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={photoIndex <= 0 || reorderPhotosMutation.isPending}
                    onClick={() => {
                      closeMenuAnimated();
                      movePhotoByOffset(photoIndex, -1);
                    }}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#F3CC97] disabled:cursor-not-allowed disabled:opacity-45 ${FOCUS_RING}`}
                  >
                    <ArrowLeft className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                    <span>Move Earlier</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={photoIndex >= totalPhotos - 1 || reorderPhotosMutation.isPending}
                    onClick={() => {
                      closeMenuAnimated();
                      movePhotoByOffset(photoIndex, 1);
                    }}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#F3CC97] disabled:cursor-not-allowed disabled:opacity-45 ${FOCUS_RING}`}
                  >
                    <ArrowRight className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                    <span>Move Later</span>
                  </button>
                </>
              ) : null}

              <button
                type="button"
                role="menuitem"
                disabled={removePhotoMutation.isPending}
                onClick={() => {
                  closeMenuAnimated();
                  removePhotoMutation.mutate({
                    albumId: album.id,
                    photoId: photo.id,
                  });
                }}
                className={`flex min-h-11 w-full items-center gap-2 rounded-[16px] px-3 py-2 text-left text-sm font-bold text-[#C43670] transition-colors hover:bg-[#FBC2D6] hover:text-[#6B1B3D] disabled:opacity-50 ${FOCUS_RING}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Remove from Album</span>
              </button>
            </div>
          ) : null}
        </div>
      );
    };

    const renderPinnedBatchBar = () =>
      isSelecting ? (
        <div
          role="region"
          aria-label="Album batch selection actions"
          className="space-y-2.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBD9E5] p-3 text-sm text-[#6B1B3D] sm:rounded-[20px] sm:p-3.5"
        >
          {isCompactSelection ? <details>
            <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-[12px] font-bold ${FOCUS_RING}`}>
              <span className="tabular-nums">{selectedPhotoIds.length} selected</span>
              <span className="inline-flex min-h-11 items-center gap-1 rounded-[12px] border-2 border-[#C43670] bg-[#FBF4EB] px-3">
                Actions <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </span>
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-2 border-t-2 border-[#C43670]/25 pt-2">
              <button
                type="button"
                disabled={isBatchBusy}
                onClick={() => handleSelectAllAlbumPhotos(photos)}
                className={`min-h-11 rounded-[12px] border-2 border-[#C43670] bg-[#FBF4EB] px-2 text-sm font-bold ${FOCUS_RING}`}
              >
                Select All ({photos.length})
              </button>
              <button
                type="button"
                disabled={selectedPhotoIds.length === 0 || isBatchBusy}
                onClick={() => setSelectedPhotoIds([])}
                className={`min-h-11 rounded-[12px] border-2 border-[#C43670] bg-[#FBF4EB] px-2 text-sm font-bold ${FOCUS_RING}`}
              >
                Clear
              </button>
              <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  aria-label="Remove location and camera details"
                  checked={stripAlbumZipExif}
                  onChange={(event) => setStripAlbumZipExif(event.target.checked)}
                  disabled={isBatchBusy}
                  className={`h-5 w-5 shrink-0 accent-[#C43670] ${FOCUS_RING}`}
                />
                <span>Remove location and camera details</span>
              </label>
              <button
                type="button"
                disabled={selectedPhotoIds.length === 0 || exceedsZipLimit || isBatchBusy}
                onClick={() => downloadAlbumZipMutation.mutate({
                  albumTitle: album.title,
                  photoIds: selectedPhotoIds,
                  stripExif: stripAlbumZipExif,
                  itemCount: selectedPhotoIds.length,
                  totalBytes: selectedBytes,
                })}
                className={`min-h-11 rounded-[12px] border-2 border-[#C43670] bg-[#FBF4EB] px-2 text-xs font-bold disabled:opacity-50 ${FOCUS_RING}`}
              >
                Download Selected (.zip)
              </button>
              <button
                type="button"
                disabled={selectedPhotoIds.length === 0 || isBatchBusy}
                onClick={() => batchRemoveMutation.mutate({ albumId: album.id, photoIds: selectedPhotoIds })}
                className={`min-h-11 rounded-[12px] border-2 border-[#6B1B3D] bg-[#6B1B3D] px-2 text-xs font-bold text-[#FBF4EB] disabled:opacity-50 ${FOCUS_RING}`}
              >
                {batchRemoveMutation.isPending ? 'Removing…' : 'Remove Selected'}
              </button>
            </div>
          </details> : null}
          {!isCompactSelection ? <div className="mx-auto flex max-w-7xl flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 md:justify-start">
              <span className="rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D]">
                {selectedPhotoIds.length} selected
                {selectedPhotoIds.length > 0 ? ` · ${formatBytes(selectedBytes)}` : ''}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isBatchBusy}
                  onClick={() => handleSelectAllAlbumPhotos(photos)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] disabled:opacity-50 ${FOCUS_RING}`}
                >
                  <CheckSquare className="h-4 w-4" aria-hidden="true" />
                  <span>Select All ({photos.length})</span>
                </button>
                {selectedPhotoIds.length > 0 ? (
                  <button
                    type="button"
                    disabled={isBatchBusy}
                    onClick={() => setSelectedPhotoIds([])}
                    className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-sm font-semibold text-[#6B1B3D]">
                <input
                  type="checkbox"
                  aria-label="Remove location and camera details"
                  checked={stripAlbumZipExif}
                  onChange={(event) => setStripAlbumZipExif(event.target.checked)}
                  disabled={isBatchBusy}
                  className={`h-5 w-5 rounded accent-[#C43670] ${FOCUS_RING}`}
                />
                <span>Remove location and camera details</span>
              </label>

              <button
                type="button"
                disabled={selectedPhotoIds.length === 0 || exceedsZipLimit || isBatchBusy}
                onClick={() =>
                  downloadAlbumZipMutation.mutate({
                    albumTitle: album.title,
                    photoIds: selectedPhotoIds,
                    stripExif: stripAlbumZipExif,
                    itemCount: selectedPhotoIds.length,
                    totalBytes: selectedBytes,
                  })
                }
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:cursor-not-allowed disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {downloadAlbumZipMutation.isPending &&
                  downloadAlbumZipMutation.variables?.photoIds
                    ? 'Zipping…'
                    : 'Download Selected (.zip)'}
                </span>
              </button>

              <button
                type="button"
                disabled={selectedPhotoIds.length === 0 || isBatchBusy}
                onClick={() =>
                  batchRemoveMutation.mutate({
                    albumId: album.id,
                    photoIds: selectedPhotoIds,
                  })
                }
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#6B1B3D] bg-[#6B1B3D] px-3.5 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] hover:text-[#6B1B3D] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>{batchRemoveMutation.isPending ? 'Removing…' : 'Remove Selected'}</span>
              </button>
            </div>
          </div> : null}

          {exceedsZipLimit ? (
            <p
              role="status"
              aria-live="polite"
              className="mx-auto max-w-7xl rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-sm font-semibold tabular-nums text-[#6B1B3D]"
            >
              ZIP export supports up to {MAX_BATCH_FILES} photos at a time — deselect{' '}
              {selectedPhotoIds.length - MAX_BATCH_FILES} to download, or remove all{' '}
              {selectedPhotoIds.length} photos now.
            </p>
          ) : null}
        </div>
      ) : null;

    const renderFeedbackBanners = () => (
      <>
        {detailUpdateError ? (
          <DismissibleAlert
            message={detailUpdateError.message || 'Unable to update album'}
            onDismiss={() => updateMutation.reset()}
          />
        ) : null}
        {removePhotoMutation.error ? (
          <DismissibleAlert
            message={removePhotoMutation.error.message || 'Unable to remove photo from album'}
            onDismiss={() => removePhotoMutation.reset()}
          />
        ) : null}
        {reorderPhotosMutation.error ? (
          <DismissibleAlert
            message={reorderPhotosMutation.error.message || 'Unable to save album photo order'}
            onDismiss={() => reorderPhotosMutation.reset()}
          />
        ) : null}
        {batchRemoveMutation.error ? (
          <DismissibleAlert
            message={batchRemoveMutation.error.message || 'Unable to remove selected photos'}
            onDismiss={() => batchRemoveMutation.reset()}
          />
        ) : null}
        {deleteMutation.error && !confirmDelete ? (
          <DismissibleAlert
            message={deleteMutation.error.message || 'Unable to delete album'}
            onDismiss={() => deleteMutation.reset()}
          />
        ) : null}
        {addPhotosMutation.error && !isAddPhotosOpen ? (
          <DismissibleAlert
            message={addPhotosMutation.error.message || 'Unable to add photos to album'}
            onDismiss={() => addPhotosMutation.reset()}
          />
        ) : null}
        {downloadAlbumZipMutation.error ? (
          <DismissibleAlert
            message={downloadAlbumZipMutation.error.message || 'Unable to export album ZIP'}
            onDismiss={() => downloadAlbumZipMutation.reset()}
          />
        ) : null}
        {activeZipSummary ? (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-4 py-2.5 text-sm font-bold text-[#6B1B3D]"
          >
            <div className="flex min-w-0 items-center gap-2 tabular-nums">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#6B1B3D] motion-reduce:animate-none" aria-hidden="true" />
              <span>
                Zipping {activeZipSummary.count}{' '}
                {activeZipSummary.count === 1 ? 'photo' : 'photos'} (
                {formatBytes(activeZipSummary.bytes)})…
              </span>
            </div>
            <button
              type="button"
              onClick={() => zipAbortControllerRef.current?.abort()}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#6B1B3D] bg-[#6B1B3D] px-3.5 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#C43670] hover:bg-[#FBF4EB] hover:text-[#6B1B3D] ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Cancel ZIP</span>
            </button>
          </div>
        ) : null}
        {undoRemoval ? (
          <DismissibleStatus
            message={undoRemoval.message}
            actionLabel="Undo"
            isActionPending={addPhotosMutation.isPending}
            onAction={() =>
              addPhotosMutation.mutate({
                albumId: undoRemoval.albumId,
                photoIds: undoRemoval.photoIds,
                statusMessage:
                  undoRemoval.photoIds.length === 1
                    ? 'Restored photo to album.'
                    : `Restored ${undoRemoval.photoIds.length} photos to album.`,
              })
            }
            onDismiss={() => setUndoRemoval(null)}
          />
        ) : detailNotice ? (
          <DismissibleStatus message={detailNotice} onDismiss={() => setDetailNotice(null)} />
        ) : null}
      </>
    );

    const renderEmptyAlbumCard = () => (
      <div className="flex flex-col items-center justify-center rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] px-6 py-10 text-center">
        <StationeryAlbumIllustration variant="empty-album" />
        <h3 className="mt-2 text-lg font-extrabold text-[#6B1B3D]">
          This album has no photos yet
        </h3>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            ref={emptyAddPhotosTriggerRef}
            type="button"
            onClick={() => {
              activeAddPhotosReturnRef.current = emptyAddPhotosTriggerRef.current;
              addPhotosMutation.reset();
              changeSurface('dialog', () => setIsAddPhotosOpen(true));
            }}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${TACTILE_PRESS} ${FOCUS_RING}`}
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            <span>Add from Library</span>
          </button>
          {onUploadToAlbum ? (
            <button
              type="button"
              onClick={onUploadToAlbum}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload to Album</span>
            </button>
          ) : null}
        </div>
      </div>
    );

    const renderEditAndModals = () => (
      <>
        {isEditDetailsOpen ? (
          <AlbumSettingsForm
            key={album.id}
            album={album}
            isSaving={isSavingDetails}
            error={inlineDetailsError}
            onDismissError={() => updateMutation.reset()}
            onClose={() => changeSurface('album-form', () => setIsEditDetailsOpen(false))}
            onSave={(patch) =>
              updateMutation.mutateAsync({
                albumId: album.id,
                patch,
                kind: 'details',
                statusMessage: `Saved changes to "${patch.title}".`,
              })
            }
          />
        ) : null}

        <AddPhotosModal
          isOpen={isAddPhotosOpen}
          title={`Add Photos to "${album.title}"`}
          confirmVerb="Add"
          excludePhotoIds={photos.map((photo) => photo.id)}
          isSubmitting={addPhotosMutation.isPending}
          submitError={addPhotosMutation.error}
          returnFocusRef={activeAddPhotosReturnRef}
          onUploadPhotos={onUploadToAlbum}
          onDismissError={() => addPhotosMutation.reset()}
          onConfirm={(photoIds) =>
            addPhotosMutation.mutate({
              albumId: album.id,
              photoIds,
              statusMessage: `Added ${photoIds.length} ${
                photoIds.length === 1 ? 'photo' : 'photos'
              } to "${album.title}".`,
            })
          }
          onClose={() => changeSurface('dialog', () => setIsAddPhotosOpen(false))}
        />

        <DeleteAlbumDialog
          isOpen={confirmDelete}
          album={album}
          photoCount={photos.length}
          isDeleting={deleteMutation.isPending}
          error={deleteMutation.error}
          returnFocusRef={deleteTriggerRef}
          onDismissError={() => deleteMutation.reset()}
          onDeleteAlbumOnly={() =>
            deleteMutation.mutate({
              albumId: album.id,
              albumTitle: album.title,
              mode: 'album_only',
            })
          }
          onDeleteWithPhotos={() =>
            deleteMutation.mutate({
              albumId: album.id,
              albumTitle: album.title,
              mode: 'with_photos_trash',
            })
          }
          onClose={() => changeSurface('dialog', () => setConfirmDelete(false))}
        />

        <ShareLinkModal
          isOpen={Boolean(shareLinkAlbum)}
          targetType="album"
          targetId={shareLinkAlbum?.id ?? null}
          targetLabel={shareLinkAlbum?.title ?? ''}
          returnFocusRef={deleteTriggerRef}
          onClose={() => changeSurface('dialog', () => setShareLinkAlbum(null))}
        />
      </>
    );

    const renderLoadingOrError = () =>
      detailQuery.isLoading ? (
        <div role="status" aria-label="Loading album details" className="space-y-4">
          <div aria-hidden="true" className="space-y-2 py-1">
            <div className="bs-skeleton h-7 w-48 max-w-full rounded-lg" />
            <div className="bs-skeleton h-4 w-32 rounded" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {Array.from({ length: 4 }, (_, idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="album-print bg-blush p-1.5"
              >
                <div className="bs-skeleton aspect-[4/3] rounded-[10px]" />
                <div className="mx-1 my-3 h-4 w-2/3 rounded bg-paper" />
              </div>
            ))}
          </div>
        </div>
      ) : detailQuery.error ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBC2D6] p-6 text-center"
        >
          <AlertCircle className="h-6 w-6 text-[#C43670]" aria-hidden="true" />
          <p className="text-sm font-bold text-[#6B1B3D]">
            {detailQuery.error.message || 'Unable to load album details'}
          </p>
          <button
            type="button"
            disabled={detailQuery.isFetching}
            onClick={() => detailQuery.refetch()}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{detailQuery.isFetching ? 'Retrying…' : 'Retry'}</span>
          </button>
        </div>
      ) : null;

    return (
      <div className="space-y-3 sm:space-y-4">
        <div className="relative flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleBackToAlbums}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${TACTILE_PRESS} ${FOCUS_RING}`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Albums</span>
          </button>

          {renderThreeActionControls()}
        </div>

        {renderFeedbackBanners()}

        {detailQuery.isLoading || detailQuery.error ? (
          renderLoadingOrError()
        ) : album ? (
          <>
            <header className="album-detail-heading min-w-0 space-y-1.5">
              <h2 className="bs-font-display text-[26px] leading-8 font-semibold break-words text-[#6B1B3D] sm:text-[28px] sm:leading-[34px]">
                {album.title}
              </h2>
              <p className="flex flex-wrap items-center gap-x-2 text-[13px] leading-[18px] font-semibold tabular-nums text-[#6B1B3D]">
                <span>{photos.length} {photos.length === 1 ? 'photo' : 'photos'}</span>
                <span className="album-date-stamp">{dateStampLabel}</span>
              </p>
              {album.description ? (
                <div>
                  <p className={`max-w-[70ch] text-sm leading-5 font-semibold break-words text-[#6B1B3D] ${album.description.length > 80 && expandedDescriptionAlbumId !== album.id ? 'max-sm:line-clamp-2' : ''}`}>
                    {album.description}
                  </p>
                  {album.description.length > 80 ? (
                    <button
                      type="button"
                      aria-expanded={expandedDescriptionAlbumId === album.id}
                      onClick={() => setExpandedDescriptionAlbumId((current) => current === album.id ? null : album.id)}
                      className={`min-h-11 text-sm font-bold text-[#6B1B3D] underline underline-offset-2 sm:hidden ${FOCUS_RING}`}
                    >
                      {expandedDescriptionAlbumId === album.id ? 'Show less' : 'Show more'}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </header>

            {renderEditAndModals()}

            {photos.length === 0 ? (
              renderEmptyAlbumCard()
            ) : (
              <>
                {renderPinnedBatchBar()}

                <div className="bs-stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                  {photos.map((photo, photoIndex) => {
                    const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
                    const isCover = photo.id === effectiveCoverPhotoId;
                    const isEdited = (photo.editedBytes ?? 0) > 0;
                    const isSelected = selectedPhotoIds.includes(photo.id);
                    const isRemoving =
                      removingPhotoId === photo.id || Boolean(batchRemovingIdSet?.has(photo.id));
                    const photoDate = formatShortDate(photo.capturedAt ?? photo.createdAt);
                    const canDragReorder =
                      !isSelecting &&
                      !isRemoving &&
                      photos.length > 1 &&
                      !reorderPhotosMutation.isPending;

                    return (
                      <article
                        key={photo.id}
                        aria-busy={isRemoving || undefined}
                        draggable={canDragReorder}
                        onDragStart={(event) => {
                          if (!canDragReorder) {
                            return;
                          }
                          setDraggedPhotoId(photo.id);
                          event.dataTransfer?.setData?.('text/plain', photo.id);
                          if (event.dataTransfer) {
                            event.dataTransfer.effectAllowed = 'move';
                          }
                        }}
                        onDragOver={(event) => {
                          if (!canDragReorder) {
                            return;
                          }
                          event.preventDefault();
                          if (draggedPhotoId && draggedPhotoId !== photo.id) {
                            setDragOverPhotoId(photo.id);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverPhotoId === photo.id) {
                            setDragOverPhotoId(null);
                          }
                        }}
                        onDrop={(event) => {
                          if (!canDragReorder) {
                            return;
                          }
                          event.preventDefault();
                          const sourceId =
                            draggedPhotoId || event.dataTransfer?.getData?.('text/plain');
                          setDraggedPhotoId(null);
                          setDragOverPhotoId(null);
                          if (sourceId && sourceId !== photo.id) {
                            movePhotoInOrder(sourceId, photo.id);
                          }
                        }}
                        onDragEnd={() => {
                          setDraggedPhotoId(null);
                          setDragOverPhotoId(null);
                        }}
                        className={`album-print group relative flex min-w-0 flex-col p-1.5 transition-colors ${
                          isRemoving ? 'opacity-70' : ''
                        } ${
                          dragOverPhotoId === photo.id
                            ? 'ring-2 ring-[#C43670]'
                            : ''
                        } ${
                          isSelecting && isSelected
                            ? 'bg-[#F3CC97] shadow-[0_2px_0_#6B1B3D]'
                            : 'bg-[#FBD9E5]'
                        }`}
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-[#1E1E20] p-1.5">
                          <button
                            type="button"
                            disabled={isRemoving}
                            aria-pressed={isSelecting ? isSelected : undefined}
                            data-print-id={photo.id}
                            onClick={(event) => {
                              if (isSelecting) {
                                togglePhotoSelection(photo.id);
                              } else {
                                onSelectPhoto?.(photo, event.currentTarget);
                              }
                            }}
                            className={`block h-full w-full overflow-hidden rounded-[6px] text-left ${FOCUS_RING}`}
                          >
                            <Thumbnail
                              key={previewSrc}
                              src={previewSrc}
                              alt={photo.filename}
                              crossOrigin="anonymous"
                              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03] motion-reduce:transform-none"
                            />
                          </button>

                          <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap items-center gap-1.5">
                            {isRemoving ? (
                              <span
                                role="status"
                                className="inline-flex items-center gap-1 rounded-full border-2 border-[#6B1B3D] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]"
                              >
                                <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                                <span>Removing…</span>
                              </span>
                            ) : null}
                          </div>

                          {isSelecting ? (
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#C43670] ${
                                isSelected
                                  ? 'bg-[#C43670] text-[#FBF4EB]'
                                  : 'bg-[#FBF4EB] text-transparent'
                              }`}
                            >
                              <Check className="h-4 w-4" />
                            </span>
                          ) : null}
                        </div>

                        <div className="flex min-w-0 items-start justify-between gap-1 px-1.5 py-2 sm:px-2">
                          <div className="min-w-0 flex-1">
                            <p
                              title={photo.filename}
                              className="truncate text-sm font-extrabold text-[#6B1B3D]"
                            >
                              {photo.filename}
                            </p>
                            <p className="flex flex-wrap items-center gap-x-1 text-xs font-medium tabular-nums text-[#6B1B3D]">
                              <span>{photoDate}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatBytes(photo.sizeBytes)}</span>
                            </p>
                            {isCover || isEdited ? (
                              <p className="mt-1 flex flex-wrap gap-1 text-xs font-bold text-[#6B1B3D]">
                                {isCover ? <span className="album-date-stamp">Cover</span> : null}
                                {isEdited ? <span className="rounded-full bg-[#FBD9E5] px-2 py-0.5">Edited</span> : null}
                              </p>
                            ) : null}
                          </div>
                          {!isSelecting
                            ? renderPhotoOverflowMenu(
                                photo,
                                isCover,
                                isRemoving,
                                'inline',
                                photoIndex % 2 === 0,
                                photoIndex,
                                photos.length
                              )
                            : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </>
        ) : null}
      </div>
    );
  }

  const isEmptyIndex = !albumsQuery.isLoading && !albumsQuery.error && albums.length === 0;
  const isNewAlbumOpen = newAlbumManualOpen ?? isEmptyIndex;

  return (
    <div className="space-y-4">
      <AlbumIndexControls
        hasAlbums={albums.length > 0}
        indexSearch={indexSearch}
        setIndexSearch={setIndexSearch}
        indexSort={indexSort}
        setIndexSort={setIndexSort}
        isNewAlbumOpen={isNewAlbumOpen}
        onToggleNew={() => {
          createMutation.reset();
          changeSurface('album-form', () => setNewAlbumManualOpen(!isNewAlbumOpen));
        }}
      />

      {indexNotice ? (
        <DismissibleStatus
          message={typeof indexNotice === 'string' ? indexNotice : indexNotice.message}
          actionLabel={typeof indexNotice === 'string' ? undefined : indexNotice.actionLabel}
          actionIcon={typeof indexNotice === 'string' ? undefined : indexNotice.actionIcon}
          onAction={typeof indexNotice === 'string' ? undefined : indexNotice.onAction}
          onDismiss={() => setIndexNotice(null)}
        />
      ) : null}

      {isNewAlbumOpen ? (
        <form
          onSubmit={handleCreateAlbum}
          aria-label="Create album"
          className={`album-form ${isEmptyIndex ? 'mx-auto' : 'sm:ml-auto'} w-full max-w-[480px] space-y-4 p-4 sm:p-5`}
        >
          {isEmptyIndex ? (
            <div className="flex flex-col items-center gap-2 border-b-2 border-[#C43670]/25 pb-4 text-center sm:flex-row sm:text-left">
              <StationeryAlbumIllustration variant="index" />
              <div className="space-y-1">
                <h3 className="bs-font-display text-xl font-semibold text-[#6B1B3D]">No albums yet</h3>
                <p className="max-w-md text-sm font-semibold text-[#6B1B3D]">
                  Make an album for a trip or event.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#F3CC97]">
                  <FolderPlus className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                </span>
                <h3 className="bs-font-display text-xl font-semibold text-[#6B1B3D]">New Album</h3>
              </div>
              <button
                type="button"
                aria-label="Close new album form"
                onClick={() => changeSurface('album-form', () => setNewAlbumManualOpen(false))}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {createMutation.error ? (
            <DismissibleAlert
              message={createMutation.error.message || 'Unable to create album'}
              onDismiss={() => createMutation.reset()}
            />
          ) : null}

          <div className="grid grid-cols-1 gap-3">
            <div className="space-y-1">
              <label htmlFor={newTitleId} className="block text-sm font-bold text-[#6B1B3D]">
                Album Title
              </label>
              <input
                id={newTitleId}
                type="text"
                required
                maxLength={120}
                value={newTitle}
                placeholder="e.g. Palawan Trip"
                onChange={(event) => setNewTitle(event.target.value)}
                className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-sm ${FOCUS_RING}`}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={newDescId} className="block text-sm font-bold text-[#6B1B3D]">
                Description (optional)
              </label>
              <input
                id={newDescId}
                type="text"
                maxLength={500}
                value={newDescription}
                placeholder="Notes or location..."
                onChange={(event) => setNewDescription(event.target.value)}
                className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-sm ${FOCUS_RING}`}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={newDateId} className="block text-sm font-bold text-[#6B1B3D]">
                Event Date (optional)
              </label>
              <input
                id={newDateId}
                type="date"
                value={newCustomDate}
                onChange={(event) => setNewCustomDate(event.target.value)}
                className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold tabular-nums text-[#6B1B3D] sm:text-sm ${FOCUS_RING}`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              ref={newAlbumPickerTriggerRef}
              type="button"
              onClick={() => changeSurface('dialog', () => setIsNewAlbumPickerOpen(true))}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              <span>
                {newPhotoIds.length > 0
                  ? `Selected Photos (${newPhotoIds.length})`
                  : 'Choose Photos (optional)'}
              </span>
            </button>
            {newPhotoIds.length > 0 ? (
              <button
                type="button"
                onClick={() => setNewPhotoIds([])}
                className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-sm font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] ${FOCUS_RING}`}
              >
                Clear selected
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t-2 border-[#C43670]/25 pt-3">
            <button
              type="submit"
              disabled={createMutation.isPending || !newTitle.trim()}
              className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-5 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              <span>{createMutation.isPending ? 'Creating…' : 'Create Album'}</span>
            </button>
          </div>
        </form>
      ) : null}

      {albumsQuery.isLoading ? (
        <div
          key="albums-loading"
          role="status"
          aria-label="Loading albums"
          className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
        >
          {Array.from({ length: 3 }, (_, idx) => (
            <div key={idx} aria-hidden="true" className="album-folder flex flex-col">
              <span className="album-date-tab h-6 w-24" />
              <div className="album-folder-paper">
                <div className="bs-skeleton aspect-[4/3] rounded-[10px] border-2 border-paper" />
                <div className="m-2 h-4 w-3/4 rounded bg-paper" />
                <div className="m-2 h-3 w-1/2 rounded bg-paper" />
              </div>
            </div>
          ))}
        </div>
      ) : albumsQuery.error ? (
        <div
          key="albums-error"
          role="alert"
          className="flex flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBC2D6] p-6 text-center"
        >
          <AlertCircle className="h-6 w-6 text-[#C43670]" aria-hidden="true" />
          <p className="text-sm font-bold text-[#6B1B3D]">
            {albumsQuery.error.message || 'Unable to load albums'}
          </p>
          <button
            type="button"
            disabled={albumsQuery.isFetching}
            onClick={() => albumsQuery.refetch()}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:opacity-50 ${TACTILE_PRESS} ${FOCUS_RING}`}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{albumsQuery.isFetching ? 'Retrying…' : 'Retry'}</span>
          </button>
        </div>
      ) : albums.length === 0 ? (
        !isNewAlbumOpen ? (
          <div
            key="albums-empty"
            className="flex flex-col items-center justify-center rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] px-6 py-10 text-center"
          >
            <StationeryAlbumIllustration variant="index" />
            <h3 className="mt-2 text-lg font-extrabold text-[#6B1B3D]">No albums yet</h3>
            <p className="mt-1 max-w-sm text-sm font-semibold text-[#6B1B3D]">
              Group photos from a trip or event.
            </p>
            <button
              type="button"
              onClick={() => changeSurface('album-form', () => setNewAlbumManualOpen(true))}
              className={`mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create First Album</span>
            </button>
          </div>
        ) : null
      ) : filteredAndSortedAlbums.length === 0 ? (
        <div
          key="albums-no-match"
          className="flex flex-col items-center justify-center rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] px-6 py-10 text-center"
        >
          <h3 className="text-lg font-extrabold text-[#6B1B3D]">No matching albums</h3>
          <p className="mt-1 text-sm font-semibold text-[#6B1B3D]">
            Try another word from the album name or description.
          </p>
          <button
            type="button"
            onClick={() => setIndexSearch('')}
            className={`mt-4 inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${TACTILE_PRESS} ${FOCUS_RING}`}
          >
            Clear search
          </button>
        </div>
      ) : (
        <div
          key="albums-grid"
          className="bs-stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
        >
          {filteredAndSortedAlbums.map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => setSelectedAlbumId(album.id)}
              className={`album-folder group flex min-w-0 flex-col text-left ${TACTILE_PRESS} ${FOCUS_RING}`}
            >
              <span className="album-date-tab">
                {album.customDate
                  ? `Event: ${formatCalendarDate(album.customDate)}`
                  : `Created: ${formatShortDate(album.createdAt)}`}
              </span>
              <div className="album-folder-paper flex w-full flex-1 flex-col">
                <div className={`relative aspect-[4/3] w-full overflow-hidden rounded-[10px] p-1.5 ${album.coverThumbnailUrl ? 'bg-[#1E1E20]' : 'album-cover-placeholder'}`}>
                  {album.coverThumbnailUrl ? (
                    <Thumbnail
                      key={album.coverThumbnailUrl}
                      src={album.coverThumbnailUrl}
                      alt={album.title}
                      crossOrigin="anonymous"
                      className="h-full w-full rounded-[6px] object-cover transition duration-200 group-hover:scale-[1.03] motion-reduce:transform-none"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1">
                      <AlbumFolderIcon className="h-10 w-10" />
                      <span className="text-xs font-bold">No cover yet</span>
                    </div>
                  )}
                </div>

                <div className="flex w-full flex-1 flex-col gap-1 px-1.5 py-2 sm:px-2 sm:py-2.5">
                  <h3 title={album.title} className="bs-font-display line-clamp-2 text-[15px] leading-5 font-semibold break-words text-[#6B1B3D] sm:text-base sm:leading-[22px]">
                    {album.title}
                  </h3>
                  {album.description ? (
                    <p title={album.description} className="hidden line-clamp-2 text-sm leading-5 font-medium break-words text-[#6B1B3D] sm:block">
                      {album.description}
                    </p>
                  ) : null}
                  <p className="mt-auto pt-1 text-[13px] leading-[18px] font-semibold tabular-nums text-[#6B1B3D]">
                    {album.photoCount} {album.photoCount === 1 ? 'photo' : 'photos'}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <AddPhotosModal
        isOpen={isNewAlbumPickerOpen}
        title="Choose Photos for New Album"
        confirmVerb="Select"
        initialSelectedIds={newPhotoIds}
        returnFocusRef={newAlbumPickerTriggerRef}
        onUploadPhotos={onUploadToAlbum}
        onConfirm={(pickedIds) => {
          setNewPhotoIds(pickedIds);
          setIsNewAlbumPickerOpen(false);
        }}
        onClose={() => changeSurface('dialog', () => setIsNewAlbumPickerOpen(false))}
      />
    </div>
  );
}
