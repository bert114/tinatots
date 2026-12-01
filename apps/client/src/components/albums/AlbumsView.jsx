import { useAuth } from '@clerk/react';
import { MAX_BATCH_FILES, TRASH_RETENTION_DAYS } from '@photostudio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  Download,
  FolderPlus,
  ImagePlus,
  Images,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { triggerBlobDownload } from '../../lib/download';
import { formatBytes, formatCalendarDate, formatShortDate } from '../../lib/format';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

const EMPTY_IDS = [];

const PHOTO_SORT_OPTIONS = [
  { value: 'date_taken_desc', label: 'Date Taken' },
  { value: 'date_added_desc', label: 'Date Added' },
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'size_desc', label: 'File Size' },
];

const ALBUM_INDEX_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'event_date', label: 'Event Date' },
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'most_photos', label: 'Most Photos' },
];

function toDateInputValue(isoValue) {
  if (!isoValue) {
    return '';
  }
  const match = String(isoValue).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

/** Sanitizes a ZIP filename while preserving Unicode and emoji characters safely. */
export function sanitizeZipFilename(name, fallback = 'album') {
  const cleaned = String(name || fallback)
    .replace(/[/\\:*?"<>|\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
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
      className="flex items-center justify-between gap-3 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-4 py-2.5 text-xs font-semibold text-[#6B1B3D]"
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

function DismissibleStatus({ message, actionLabel, onAction, isActionPending = false, onDismiss }) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2.5 text-xs font-semibold text-[#6B1B3D]"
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
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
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

  const [synced, setSynced] = useState(() => ({
    title: album.title ?? '',
    description: album.description ?? '',
    customDate: toDateInputValue(album.customDate),
  }));
  const [title, setTitle] = useState(synced.title);
  const [description, setDescription] = useState(synced.description);
  const [customDate, setCustomDate] = useState(synced.customDate);

  const isDirty =
    title !== synced.title ||
    description !== synced.description ||
    customDate !== synced.customDate;

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  // Keep form synced with server changes only when the user has no unsaved edits.
  useEffect(() => {
    const nextSynced = {
      title: album.title ?? '',
      description: album.description ?? '',
      customDate: toDateInputValue(album.customDate),
    };
    if (!isDirtyRef.current) {
      setSynced(nextSynced);
      setTitle(nextSynced.title);
      setDescription(nextSynced.description);
      setCustomDate(nextSynced.customDate);
    }
  }, [album.title, album.description, album.customDate]);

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
    } catch {
      // Error is surfaced through the dismissible alert banner.
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Edit album details"
      className="space-y-4 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold tracking-wide text-[#6B1B3D]">Edit Details</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close edit details"
          className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <DismissibleAlert
          message={error.message || 'Unable to update album details'}
          onDismiss={onDismissError}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={titleId} className="block text-xs font-bold text-[#6B1B3D]">
            Album Title
          </label>
          <input
            id={titleId}
            type="text"
            value={title}
            maxLength={120}
            required
            onChange={(event) => setTitle(event.target.value)}
            className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-xs ${FOCUS_RING}`}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={dateId} className="block text-xs font-bold text-[#6B1B3D]">
            Event Date
          </label>
          <input
            id={dateId}
            type="date"
            value={customDate}
            onChange={(event) => setCustomDate(event.target.value)}
            className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold tabular-nums text-[#6B1B3D] sm:text-xs ${FOCUS_RING}`}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <label htmlFor={descId} className="block text-xs font-bold text-[#6B1B3D]">
            Album Description
          </label>
          <input
            id={descId}
            type="text"
            maxLength={500}
            value={description}
            placeholder="Optional trip or event notes..."
            onChange={(event) => setDescription(event.target.value)}
            className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-xs ${FOCUS_RING}`}
          />
        </div>

        <button
          type="submit"
          disabled={isSaving || !isDirty || !title.trim()}
          className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] transition-colors hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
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
  onDismissError,
  onConfirm,
  onClose,
}) {
  const { userId } = useAuth();
  const api = useApiClient();
  const headingId = useId();
  const searchInputRef = useRef(null);
  const initialSelectedIdsRef = useRef(initialSelectedIds);
  initialSelectedIdsRef.current = initialSelectedIds;

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState(initialSelectedIds);

  const excludeSet = useMemo(() => new Set(excludePhotoIds), [excludePhotoIds]);

  const libraryQuery = useQuery({
    queryKey: ['photos', userId, 'album-picker'],
    queryFn: () => api.photos.list({ trashed: false, limit: 100 }),
    enabled: Boolean(userId && isOpen),
    retry: false,
  });

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    setSearchTerm('');
    setSelectedIds([...initialSelectedIdsRef.current]);
    const frameId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus?.();
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isSubmitting) {
        event.preventDefault();
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  const availablePhotos = useMemo(() => {
    const allPhotos = libraryQuery.data?.photos ?? [];
    return allPhotos.filter((photo) => !excludeSet.has(photo.id));
  }, [libraryQuery.data?.photos, excludeSet]);

  const filteredPhotos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) {
      return availablePhotos;
    }
    return availablePhotos.filter((photo) => {
      const filenameMatch = photo.filename?.toLowerCase().includes(q);
      const captionMatch = photo.caption?.toLowerCase().includes(q);
      const tagMatch = Array.isArray(photo.tags)
        ? photo.tags.some((tag) => String(tag).toLowerCase().includes(q))
        : false;
      return Boolean(filenameMatch || captionMatch || tagMatch);
    });
  }, [availablePhotos, searchTerm]);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#FBF4EB]/90 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] text-[#6B1B3D] shadow-[0_2px_0_#6B1B3D]">
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#C43670] px-5 py-3.5">
          <div className="min-w-0">
            <h3 id={headingId} className="text-base font-extrabold text-[#6B1B3D]">
              {title}
            </h3>
            <p className="text-xs font-semibold tabular-nums text-[#9B5672]">
              {count} selected · {availablePhotos.length} available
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
              placeholder="Search by filename, caption, or tag..."
              className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] py-2 pr-3.5 pl-10 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-xs ${FOCUS_RING}`}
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
                  className="aspect-square animate-pulse rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] motion-reduce:animate-none"
                />
              ))}
            </div>
          ) : libraryQuery.error ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBC2D6] p-6 text-center"
            >
              <p className="text-xs font-bold text-[#6B1B3D]">
                {libraryQuery.error.message || 'Unable to load Library photos'}
              </p>
              <button
                type="button"
                onClick={() => libraryQuery.refetch()}
                disabled={libraryQuery.isFetching}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : availablePhotos.length === 0 ? (
            <div className="rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] px-5 py-8 text-center">
              <p className="text-sm font-extrabold text-[#6B1B3D]">
                All Library photos are already in this album
              </p>
              <p className="mt-1 text-xs font-semibold text-[#9B5672]">
                Upload new photos to add them straight to this album.
              </p>
            </div>
          ) : filteredPhotos.length === 0 ? (
            <div className="rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] px-5 py-8 text-center">
              <p className="text-sm font-extrabold text-[#6B1B3D]">No matching photos</p>
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className={`mt-3 inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBD9E5] px-4 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {filteredPhotos.map((photo) => {
                const isSelected = selectedIds.includes(photo.id);
                const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
                return (
                  <button
                    key={photo.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleSelection(photo.id)}
                    className={`group relative flex min-h-11 flex-col overflow-hidden rounded-[16px] border-2 border-[#C43670] text-left transition-colors ${FOCUS_RING} ${
                      isSelected
                        ? 'bg-[#F3CC97] shadow-[0_2px_0_#6B1B3D]'
                        : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    <div className="relative aspect-square w-full overflow-hidden bg-[#1E1E20]">
                      {previewSrc ? (
                        <img
                          src={previewSrc}
                          alt={photo.filename}
                          crossOrigin="anonymous"
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03] motion-reduce:transform-none"
                        />
                      ) : null}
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
                    <span className="truncate px-2.5 py-2 text-xs font-bold text-[#6B1B3D]">
                      {photo.filename}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t-2 border-[#C43670] bg-[#FBD9E5] px-5 py-3.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] disabled:opacity-50 ${FOCUS_RING}`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={count === 0 || isSubmitting}
            onClick={() => onConfirm(selectedIds)}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] transition-colors hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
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
  onDismissError,
  onDeleteAlbumOnly,
  onDeleteWithPhotos,
  onClose,
}) {
  const headingId = useId();
  const descId = useId();
  const cancelBtnRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    cancelBtnRef.current?.focus?.();

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isDeleting) {
        event.preventDefault();
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen || !album) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      aria-describedby={descId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#FBF4EB]/90 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg space-y-4 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-5 text-[#6B1B3D] shadow-[0_2px_0_#6B1B3D]">
        <div className="space-y-1.5">
          <h3 id={headingId} className="text-base font-extrabold text-[#6B1B3D]">
            Delete &ldquo;{album.title}&rdquo;?
          </h3>
          <p id={descId} className="text-xs font-semibold text-[#6B1B3D]">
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

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              ref={cancelBtnRef}
              type="button"
              disabled={isDeleting}
              onClick={onClose}
              className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F3CC97] disabled:opacity-50 ${FOCUS_RING}`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={onDeleteAlbumOnly}
              className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
            >
              {isDeleting ? 'Deleting…' : 'Delete Album Only (Keep Photos)'}
            </button>
          </div>

          {photoCount > 0 ? (
            <button
              type="button"
              disabled={isDeleting}
              onClick={onDeleteWithPhotos}
              className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] transition-colors hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:opacity-50 ${FOCUS_RING}`}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {isDeleting ? 'Moving to Trash…' : 'Delete Album & Move Photos to Trash'}
              </span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function AlbumsView({
  selectedAlbumId: controlledAlbumId,
  onSelectAlbum,
  onSelectPhoto,
  onUploadToAlbum,
  onActiveAlbumChange,
}) {
  const { userId } = useAuth();
  const api = useApiClient();
  const queryClient = useQueryClient();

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
  const [isAddPhotosOpen, setIsAddPhotosOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [stripAlbumZipExif, setStripAlbumZipExif] = useState(true);
  const [detailNotice, setDetailNotice] = useState(null);
  const [undoRemoval, setUndoRemoval] = useState(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState([]);
  const [selectionLimitNotice, setSelectionLimitNotice] = useState(null);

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
      const createdTitle = data?.album?.title ?? variables.title;
      setNewTitle('');
      setNewDescription('');
      setNewCustomDate('');
      setNewPhotoIds([]);
      setNewAlbumManualOpen(false);
      setIndexNotice(`Created album "${createdTitle}".`);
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
        message: 'Removed from album — original stays in Library',
      });
      setSelectedPhotoIds((prev) => prev.filter((id) => id !== variables.photoId));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, variables.albumId] }),
      ]);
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
      setSelectionLimitNotice(null);
      setDetailNotice(null);
      setUndoRemoval({
        albumId,
        photoIds: removedIds,
        message:
          failedCount > 0
            ? `Removed ${removedIds.length} from album (${failedCount} failed) — originals stay in Library`
            : 'Removed from album — original stays in Library',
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
      setIndexNotice(
        variables.mode === 'with_photos_trash' && trashedCount > 0
          ? `Deleted album "${deletedTitle}" and moved ${trashedCount} ${
              trashedCount === 1 ? 'photo' : 'photos'
            } to Trash.`
          : `Deleted album "${deletedTitle}".`
      );
      setSelectedAlbumId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
      ]);
    },
  });

  const downloadAlbumZipMutation = useMutation({
    mutationFn: ({ albumId, photoIds, stripExif }) =>
      photoIds
        ? api.exports.downloadZip({ photoIds, stripExif })
        : api.exports.downloadZip({ albumId, stripExif }),
    onSuccess: (blob, { albumTitle, photoIds }) => {
      const safeTitle = sanitizeZipFilename(albumTitle, 'album');
      const filename = photoIds ? `${safeTitle}-selected.zip` : `${safeTitle}.zip`;
      triggerBlobDownload(blob, filename);
      setUndoRemoval(null);
      setDetailNotice(`Downloaded "${filename}".`);
    },
  });

  const resetDetailState = useCallback(() => {
    setConfirmDelete(false);
    setIsEditDetailsOpen(false);
    setIsAddPhotosOpen(false);
    setStripAlbumZipExif(true);
    setDetailNotice(null);
    setUndoRemoval(null);
    setIsSelecting(false);
    setSelectedPhotoIds([]);
    setSelectionLimitNotice(null);
    updateMutation.reset();
    addPhotosMutation.reset();
    removePhotoMutation.reset();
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
    if (!selectedAlbumId || !loadedAlbum) {
      onActiveAlbumChange(null);
      return;
    }
    onActiveAlbumChange({
      id: loadedAlbum.id,
      title: loadedAlbum.title,
      photoCount: loadedPhotos.length,
    });
  }, [onActiveAlbumChange, selectedAlbumId, loadedAlbum, loadedPhotos.length]);

  useEffect(() => {
    return () => {
      onActiveAlbumChange?.(null);
    };
  }, [onActiveAlbumChange]);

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
    if (selectedPhotoIds.includes(photoId)) {
      setSelectionLimitNotice(null);
      setSelectedPhotoIds((prev) => prev.filter((id) => id !== photoId));
      return;
    }
    if (selectedPhotoIds.length >= MAX_BATCH_FILES) {
      setSelectionLimitNotice(
        `Selection limit reached (${MAX_BATCH_FILES} photos per ZIP export). Deselect a photo to pick another.`
      );
      return;
    }
    setSelectionLimitNotice(null);
    setSelectedPhotoIds((prev) => [...prev, photoId]);
  }

  function handleSelectAllAlbumPhotos(photos) {
    const nextIds = photos.slice(0, MAX_BATCH_FILES).map((photo) => photo.id);
    setSelectedPhotoIds(nextIds);
    if (photos.length > MAX_BATCH_FILES) {
      setSelectionLimitNotice(
        `Selected the first ${MAX_BATCH_FILES} photos (maximum per batch).`
      );
    } else {
      setSelectionLimitNotice(null);
    }
  }

  const albums = albumsQuery.data?.albums ?? [];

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

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleBackToAlbums}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#FBC2D6] ${FOCUS_RING}`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Albums</span>
          </button>

          {album ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                ref={addPhotosTriggerRef}
                type="button"
                onClick={() => {
                  addPhotosMutation.reset();
                  setIsAddPhotosOpen(true);
                }}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-3.5 py-2 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] transition-colors hover:bg-[#F283AF] hover:text-[#6B1B3D] ${FOCUS_RING}`}
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>Add Photos</span>
              </button>

              <button
                type="button"
                aria-expanded={isEditDetailsOpen}
                onClick={() => setIsEditDetailsOpen((prev) => !prev)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] transition-colors ${FOCUS_RING} ${
                  isEditDetailsOpen
                    ? 'bg-[#F283AF] shadow-[0_2px_0_#C43670]'
                    : 'bg-[#FBF4EB] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6]'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit Details</span>
              </button>

              {photos.length > 0 ? (
                <button
                  type="button"
                  aria-pressed={isSelecting}
                  onClick={() => {
                    if (isSelecting) {
                      setIsSelecting(false);
                      setSelectedPhotoIds([]);
                      setSelectionLimitNotice(null);
                    } else {
                      setIsSelecting(true);
                    }
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] transition-colors ${FOCUS_RING} ${
                    isSelecting
                      ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                      : 'bg-[#FBF4EB] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6]'
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isSelecting ? 'Done' : 'Select'}</span>
                </button>
              ) : null}

              <button
                ref={deleteTriggerRef}
                type="button"
                onClick={() => {
                  deleteMutation.reset();
                  setConfirmDelete(true);
                }}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete Album</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Dismissible mutation error alerts */}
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

        {/* Completion notices & Remove Undo */}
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

        {detailQuery.isLoading ? (
          <div
            role="status"
            aria-label="Loading album details"
            className="space-y-4"
          >
            <div className="h-20 animate-pulse rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] motion-reduce:animate-none" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, idx) => (
                <div
                  key={idx}
                  className="aspect-square animate-pulse rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] motion-reduce:animate-none"
                />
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
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{detailQuery.isFetching ? 'Retrying…' : 'Retry'}</span>
            </button>
          </div>
        ) : album ? (
          <>
            <div className="space-y-1">
              <h2 className="text-xl font-extrabold tracking-tight text-[#6B1B3D]">
                {album.title}
              </h2>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#9B5672]">
                <span className="tabular-nums font-bold text-[#6B1B3D]">
                  {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {album.customDate
                    ? `Event: ${formatCalendarDate(album.customDate)}`
                    : `Created: ${formatShortDate(album.createdAt)}`}
                </span>
                {album.description ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#6B1B3D]">{album.description}</span>
                  </>
                ) : null}
              </p>
            </div>

            {isEditDetailsOpen ? (
              <AlbumSettingsForm
                key={album.id}
                album={album}
                isSaving={isSavingDetails}
                error={inlineDetailsError}
                onDismissError={() => updateMutation.reset()}
                onClose={() => setIsEditDetailsOpen(false)}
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

            {photos.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] px-6 py-10 text-center">
                <StationeryAlbumIllustration variant="empty-album" />
                <h3 className="mt-2 text-base font-extrabold text-[#6B1B3D]">
                  This album has no photos yet
                </h3>
                <p className="mt-1 max-w-md text-xs font-semibold text-[#9B5672]">
                  Pick photos from your Library or upload new ones directly into &ldquo;
                  {album.title}&rdquo;.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      addPhotosMutation.reset();
                      setIsAddPhotosOpen(true);
                    }}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] transition-colors hover:bg-[#F283AF] hover:text-[#6B1B3D] ${FOCUS_RING}`}
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>Add from Library</span>
                  </button>
                  {onUploadToAlbum ? (
                    <button
                      type="button"
                      onClick={onUploadToAlbum}
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#FBC2D6] ${FOCUS_RING}`}
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>Upload to Album</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                {/* Instant sort chips & ZIP export bar directly above the photo grid */}
                <div className="flex flex-col gap-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-3.5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#6B1B3D]">Sort:</span>
                    <div
                      role="group"
                      aria-label="Sort photos by"
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      {PHOTO_SORT_OPTIONS.map((option) => {
                        const isActive = (album.sortPreference ?? 'date_taken_desc') === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={isActive}
                            disabled={isUpdatingSort}
                            onClick={() => {
                              if (isActive) {
                                return;
                              }
                              updateMutation.mutate({
                                albumId: album.id,
                                patch: { sortPreference: option.value },
                                kind: 'sort',
                                statusMessage: `Sorted photos by ${option.label}.`,
                              });
                            }}
                            className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] px-3.5 py-2 text-xs transition-colors disabled:opacity-60 ${FOCUS_RING} ${
                              isActive
                                ? 'bg-[#F283AF] font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670]'
                                : 'bg-[#FBF4EB] font-semibold text-[#6B1B3D] hover:bg-[#FBC2D6]'
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-semibold text-[#6B1B3D]">
                      <input
                        type="checkbox"
                        aria-label="Remove location (GPS) & camera info"
                        checked={stripAlbumZipExif}
                        onChange={(event) => setStripAlbumZipExif(event.target.checked)}
                        disabled={downloadAlbumZipMutation.isPending}
                        className={`h-5 w-5 rounded accent-[#C43670] ${FOCUS_RING}`}
                      />
                      <span>Remove location (GPS) &amp; camera info</span>
                    </label>

                    <button
                      type="button"
                      disabled={downloadAlbumZipMutation.isPending}
                      onClick={() =>
                        downloadAlbumZipMutation.mutate({
                          albumId: album.id,
                          albumTitle: album.title,
                          stripExif: stripAlbumZipExif,
                        })
                      }
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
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
                </div>

                {/* In-album batch selection bar */}
                {isSelecting ? (
                  <div
                    role="region"
                    aria-label="Album batch selection actions"
                    className="space-y-2 rounded-[24px] border-2 border-[#C43670] bg-[#F3CC97] p-3.5 text-xs text-[#6B1B3D]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 font-extrabold tabular-nums text-[#6B1B3D]">
                          {selectedPhotoIds.length} / {MAX_BATCH_FILES} selected
                        </span>
                        <button
                          type="button"
                          disabled={isBatchBusy}
                          onClick={() => handleSelectAllAlbumPhotos(photos)}
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] disabled:opacity-50 ${FOCUS_RING}`}
                        >
                          <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Select All</span>
                        </button>
                        {selectedPhotoIds.length > 0 ? (
                          <button
                            type="button"
                            disabled={isBatchBusy}
                            onClick={() => {
                              setSelectedPhotoIds([]);
                              setSelectionLimitNotice(null);
                            }}
                            className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] disabled:opacity-50 ${FOCUS_RING}`}
                          >
                            Clear
                          </button>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={selectedPhotoIds.length === 0 || isBatchBusy}
                          onClick={() =>
                            downloadAlbumZipMutation.mutate({
                              albumTitle: album.title,
                              photoIds: selectedPhotoIds,
                              stripExif: stripAlbumZipExif,
                            })
                          }
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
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
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-3.5 py-2 font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] transition-colors hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:opacity-50 ${FOCUS_RING}`}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {batchRemoveMutation.isPending ? 'Removing…' : 'Remove Selected'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {selectionLimitNotice ? (
                      <p
                        role="status"
                        aria-live="polite"
                        className="rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-semibold text-[#6B1B3D]"
                      >
                        {selectionLimitNotice}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* Album photos grid */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {photos.map((photo) => {
                    const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
                    const isCover = photo.id === effectiveCoverPhotoId;
                    const isEdited = (photo.editedBytes ?? 0) > 0;
                    const isSelected = selectedPhotoIds.includes(photo.id);
                    const photoDate = formatShortDate(photo.capturedAt ?? photo.createdAt);

                    return (
                      <article
                        key={photo.id}
                        className={`group flex flex-col overflow-hidden rounded-[24px] border-2 border-[#C43670] transition-colors ${
                          isSelecting && isSelected
                            ? 'bg-[#F3CC97] shadow-[0_2px_0_#6B1B3D]'
                            : 'bg-[#FBD9E5]'
                        }`}
                      >
                        <button
                          type="button"
                          aria-pressed={isSelecting ? isSelected : undefined}
                          onClick={() => {
                            if (isSelecting) {
                              togglePhotoSelection(photo.id);
                            } else {
                              onSelectPhoto?.(photo);
                            }
                          }}
                          className={`relative aspect-square w-full overflow-hidden bg-[#1E1E20] text-left ${FOCUS_RING}`}
                        >
                          {previewSrc ? (
                            <img
                              src={previewSrc}
                              alt={photo.filename}
                              crossOrigin="anonymous"
                              loading="lazy"
                              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03] motion-reduce:transform-none"
                            />
                          ) : null}

                          <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap items-center gap-1.5">
                            {isCover ? (
                              <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
                                <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                                <span>Cover</span>
                              </span>
                            ) : null}
                            {isEdited ? (
                              <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-bold text-[#6B1B3D]">
                                <Sparkles className="h-3 w-3 text-[#C43670]" aria-hidden="true" />
                                <span>Edited</span>
                              </span>
                            ) : null}
                          </div>

                          {isSelecting ? (
                            <span
                              aria-hidden="true"
                              className={`absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#C43670] ${
                                isSelected
                                  ? 'bg-[#F3CC97] text-[#6B1B3D]'
                                  : 'bg-[#FBF4EB] text-transparent'
                              }`}
                            >
                              <Check className="h-4 w-4" />
                            </span>
                          ) : null}
                        </button>

                        <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                          <div className="min-w-0 space-y-0.5">
                            <p className="truncate text-xs font-extrabold text-[#6B1B3D]">
                              {photo.filename}
                            </p>
                            <p className="flex flex-wrap items-center gap-x-1.5 text-xs font-semibold tabular-nums text-[#9B5672]">
                              <span>{photoDate}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatBytes(photo.sizeBytes)}</span>
                            </p>
                          </div>

                          {!isSelecting ? (
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                              {!isCover ? (
                                <button
                                  type="button"
                                  aria-label={`Set ${photo.filename} as album cover`}
                                  disabled={updateMutation.isPending}
                                  onClick={() =>
                                    updateMutation.mutate({
                                      albumId: album.id,
                                      patch: { coverPhotoId: photo.id },
                                      kind: 'cover',
                                      statusMessage: `Updated cover photo to "${photo.filename}".`,
                                    })
                                  }
                                  className={`inline-flex min-h-11 items-center gap-1 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#F3CC97] disabled:opacity-50 ${FOCUS_RING}`}
                                >
                                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>
                                    {updatingCoverPhotoId === photo.id
                                      ? 'Setting…'
                                      : 'Set as Cover'}
                                  </span>
                                </button>
                              ) : (
                                <span className="text-xs font-bold text-[#9B5672]">
                                  Album cover
                                </span>
                              )}

                              <button
                                type="button"
                                aria-label={`Remove ${photo.filename} from album`}
                                disabled={removePhotoMutation.isPending}
                                onClick={() =>
                                  removePhotoMutation.mutate({
                                    albumId: album.id,
                                    photoId: photo.id,
                                  })
                                }
                                className={`inline-flex min-h-11 items-center gap-1 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] disabled:opacity-50 ${FOCUS_RING}`}
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            <AddPhotosModal
              isOpen={isAddPhotosOpen}
              title={`Add Photos to "${album.title}"`}
              confirmVerb="Add"
              excludePhotoIds={photos.map((photo) => photo.id)}
              isSubmitting={addPhotosMutation.isPending}
              submitError={addPhotosMutation.error}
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
              onClose={() => {
                setIsAddPhotosOpen(false);
                addPhotosTriggerRef.current?.focus?.();
              }}
            />

            <DeleteAlbumDialog
              isOpen={confirmDelete}
              album={album}
              photoCount={photos.length}
              isDeleting={deleteMutation.isPending}
              error={deleteMutation.error}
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
              onClose={() => {
                setConfirmDelete(false);
                deleteTriggerRef.current?.focus?.();
              }}
            />
          </>
        ) : null}
      </div>
    );
  }

  const isEmptyIndex = !albumsQuery.isLoading && !albumsQuery.error && albums.length === 0;
  const isNewAlbumOpen = newAlbumManualOpen ?? isEmptyIndex;

  return (
    <div className="space-y-5">
      {/* Index header + New Album trigger + Search/Sort controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold tracking-tight text-[#6B1B3D]">Albums</h2>
          <button
            type="button"
            aria-expanded={isNewAlbumOpen}
            onClick={() => {
              createMutation.reset();
              setNewAlbumManualOpen(!isNewAlbumOpen);
            }}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-4 py-2 text-xs font-bold shadow-[0_2px_0_#6B1B3D] transition-colors ${FOCUS_RING} ${
              isNewAlbumOpen
                ? 'bg-[#F283AF] text-[#6B1B3D]'
                : 'bg-[#C43670] text-[#FBF4EB] hover:bg-[#F283AF] hover:text-[#6B1B3D]'
            }`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Album</span>
          </button>
        </div>

        {albums.length > 0 ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:w-56">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9B5672]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search albums"
                value={indexSearch}
                onChange={(event) => setIndexSearch(event.target.value)}
                placeholder="Search albums..."
                className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] py-2 pr-3.5 pl-10 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-xs ${FOCUS_RING}`}
              />
            </div>

            <select
              aria-label="Sort albums by"
              value={indexSort}
              onChange={(event) => setIndexSort(event.target.value)}
              className={`min-h-11 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-bold text-[#6B1B3D] sm:text-xs ${FOCUS_RING}`}
            >
              {ALBUM_INDEX_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {indexNotice ? (
        <DismissibleStatus message={indexNotice} onDismiss={() => setIndexNotice(null)} />
      ) : null}

      {isNewAlbumOpen ? (
        <form
          onSubmit={handleCreateAlbum}
          aria-label="Create album"
          className="space-y-4 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FolderPlus className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-[#6B1B3D]">New Album</h3>
            </div>
            {albums.length > 0 ? (
              <button
                type="button"
                aria-label="Close new album form"
                onClick={() => setNewAlbumManualOpen(false)}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {createMutation.error ? (
            <DismissibleAlert
              message={createMutation.error.message || 'Unable to create album'}
              onDismiss={() => createMutation.reset()}
            />
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor={newTitleId} className="block text-xs font-bold text-[#6B1B3D]">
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
                className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-xs ${FOCUS_RING}`}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={newDescId} className="block text-xs font-bold text-[#6B1B3D]">
                Description (optional)
              </label>
              <input
                id={newDescId}
                type="text"
                maxLength={500}
                value={newDescription}
                placeholder="Notes or location..."
                onChange={(event) => setNewDescription(event.target.value)}
                className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] sm:text-xs ${FOCUS_RING}`}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <label htmlFor={newDateId} className="block text-xs font-bold text-[#6B1B3D]">
                Event Date (optional)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id={newDateId}
                  type="date"
                  value={newCustomDate}
                  onChange={(event) => setNewCustomDate(event.target.value)}
                  className={`min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-semibold tabular-nums text-[#6B1B3D] sm:text-xs ${FOCUS_RING}`}
                />
                <button
                  type="submit"
                  disabled={createMutation.isPending || !newTitle.trim()}
                  className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] transition-colors hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{createMutation.isPending ? 'Creating…' : 'Create Album'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsNewAlbumPickerOpen(true)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#FBC2D6] ${FOCUS_RING}`}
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
                className={`inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] ${FOCUS_RING}`}
              >
                Clear selected
              </button>
            ) : null}
          </div>
        </form>
      ) : null}

      {albumsQuery.isLoading ? (
        <div
          role="status"
          aria-label="Loading albums"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 3 }, (_, idx) => (
            <div
              key={idx}
              className="h-52 animate-pulse rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : albumsQuery.error ? (
        <div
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
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{albumsQuery.isFetching ? 'Retrying…' : 'Retry'}</span>
          </button>
        </div>
      ) : albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] px-6 py-10 text-center">
          <StationeryAlbumIllustration variant="index" />
          <h3 className="mt-2 text-base font-extrabold text-[#6B1B3D]">No albums yet</h3>
          <p className="mt-1 max-w-sm text-xs font-semibold text-[#9B5672]">
            Create an album above to group photos by trip, event, or custom date.
          </p>
        </div>
      ) : filteredAndSortedAlbums.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] px-6 py-10 text-center">
          <h3 className="text-base font-extrabold text-[#6B1B3D]">No matching albums</h3>
          <p className="mt-1 text-xs font-semibold text-[#9B5672]">
            Try a different title or description keyword.
          </p>
          <button
            type="button"
            onClick={() => setIndexSearch('')}
            className={`mt-4 inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredAndSortedAlbums.map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => setSelectedAlbumId(album.id)}
              className={`group flex flex-col overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] text-left shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#FBC2D6] ${FOCUS_RING}`}
            >
              <div className="relative aspect-video w-full overflow-hidden bg-[#1E1E20]">
                {album.coverThumbnailUrl ? (
                  <img
                    src={album.coverThumbnailUrl}
                    alt={album.title}
                    crossOrigin="anonymous"
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03] motion-reduce:transform-none"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#FBC2D6]">
                    <Images className="h-9 w-9" aria-hidden="true" />
                  </div>
                )}
              </div>

              <div className="flex w-full flex-1 flex-col justify-between gap-2 px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="truncate text-sm font-extrabold text-[#6B1B3D]">
                      {album.title}
                    </h3>
                    {album.description ? (
                      <p className="line-clamp-2 text-xs font-semibold text-[#9B5672]">
                        {album.description}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-1 text-xs font-bold tabular-nums text-[#6B1B3D]">
                    {album.photoCount} {album.photoCount === 1 ? 'photo' : 'photos'}
                  </span>
                </div>

                <p className="flex items-center gap-1.5 text-xs font-semibold tabular-nums text-[#9B5672]">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                  <span>
                    {album.customDate
                      ? `Event: ${formatCalendarDate(album.customDate)}`
                      : `Created: ${formatShortDate(album.createdAt)}`}
                  </span>
                </p>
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
        onConfirm={(pickedIds) => {
          setNewPhotoIds(pickedIds);
          setIsNewAlbumPickerOpen(false);
        }}
        onClose={() => setIsNewAlbumPickerOpen(false)}
      />
    </div>
  );
}
