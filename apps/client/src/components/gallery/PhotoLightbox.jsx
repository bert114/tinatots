import { changeSurface } from '../../lib/surface-motion';
import { isBoothPrint } from '../../lib/booth-print';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ImageOff,
  Info,
  Link2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Share2,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  formatAspectRatio,
  formatBytes,
  formatCalendarDate,
  formatMimeLabel,
  formatShortDate,
  formatTrashDaysRemaining,
} from '../../lib/format';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';
import { CheckmarkSvg, PeekingChecklistCritters } from '../landing/StorybookIllustrations';

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 32;
const UTC_MIDNIGHT_PATTERN = /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.0+)?Z$/i;

function isUtcMidnightIso(isoValue) {
  return UTC_MIDNIGHT_PATTERN.test(String(isoValue ?? '').trim());
}

function extractUniqueTags(rawValue) {
  const seen = new Set();
  const tags = [];
  for (const part of String(rawValue ?? '').split(',')) {
    const cleaned = part.trim();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      tags.push(cleaned);
    }
  }
  return tags;
}

function parseTagsInput(rawValue) {
  return extractUniqueTags(rawValue).slice(0, MAX_TAGS);
}

function toDateInputValue(isoValue) {
  if (!isoValue) {
    return '';
  }
  const raw = String(isoValue).trim();
  if (isUtcMidnightIso(raw)) {
    return raw.slice(0, 10);
  }
  const date = new Date(raw);
  if (!Number.isNaN(date.getTime())) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function formatCapturedDateDisplay(isoValue) {
  if (!isoValue) {
    return '—';
  }
  return isUtcMidnightIso(isoValue) ? formatCalendarDate(isoValue) : formatShortDate(isoValue);
}

function isEditableElement(target) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

const INPUT_CLASS =
  'bs-input min-h-11 w-full rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B2656] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#6B1B3D] sm:text-xs';

function MetadataEditForm({
  photo,
  isUpdating,
  updateError,
  updateSuccess,
  onDirtyChange,
  onUpdateMetadata,
}) {
  const filenameId = useId();
  const filenameErrorId = useId();
  const captionId = useId();
  const tagsId = useId();
  const tagsErrorId = useId();
  const tagsOverflowId = useId();
  const capturedDateId = useId();

  const initialFilename = photo.filename ?? '';
  const initialCaption = photo.caption ?? '';
  const initialTagsKey = (photo.tags ?? []).join(',');
  const initialCapturedDate = toDateInputValue(photo.capturedAt);

  const [filename, setFilename] = useState(initialFilename);
  const [caption, setCaption] = useState(initialCaption);
  const [tagsInput, setTagsInput] = useState((photo.tags ?? []).join(', '));
  const [capturedDate, setCapturedDate] = useState(initialCapturedDate);

  function computeIsDirty(nextFilename, nextCaption, nextTagsInput, nextCapturedDate) {
    return (
      nextFilename.trim() !== initialFilename.trim() ||
      nextCaption.trim() !== initialCaption.trim() ||
      parseTagsInput(nextTagsInput).join(',') !== initialTagsKey ||
      nextCapturedDate !== initialCapturedDate
    );
  }

  const isDirty = computeIsDirty(filename, caption, tagsInput, capturedDate);
  const uniqueTags = extractUniqueTags(tagsInput);
  const uniqueTagCount = uniqueTags.length;
  const parsedTags = uniqueTags.slice(0, MAX_TAGS);
  const parsedTagCount = parsedTags.length;
  const tooLongTags = parsedTags.filter((tag) => tag.length > MAX_TAG_LENGTH);
  const isFilenameBlank = filename.trim().length === 0;
  const hasTagLengthError = tooLongTags.length > 0;
  const tagsDescribedBy = [
    hasTagLengthError ? tagsErrorId : null,
    uniqueTagCount > MAX_TAGS ? tagsOverflowId : null,
  ]
    .filter(Boolean)
    .join(' ');

  function handleFieldUpdate(nextValues) {
    const nextFilename = nextValues.filename ?? filename;
    const nextCaption = nextValues.caption ?? caption;
    const nextTagsInput = nextValues.tagsInput ?? tagsInput;
    const nextCapturedDate = nextValues.capturedDate ?? capturedDate;

    if (nextValues.filename !== undefined) setFilename(nextValues.filename);
    if (nextValues.caption !== undefined) setCaption(nextValues.caption);
    if (nextValues.tagsInput !== undefined) setTagsInput(nextValues.tagsInput);
    if (nextValues.capturedDate !== undefined) setCapturedDate(nextValues.capturedDate);

    onDirtyChange?.(computeIsDirty(nextFilename, nextCaption, nextTagsInput, nextCapturedDate));
  }

  function handleSubmit(event) {
    event.preventDefault();
    const trimmedName = filename.trim();
    if (!trimmedName || isUpdating || !isDirty || hasTagLengthError) {
      return;
    }

    const patch = {};
    if (trimmedName !== initialFilename.trim()) {
      patch.filename = trimmedName;
    }
    const trimmedCaption = caption.trim();
    if (trimmedCaption !== initialCaption.trim()) {
      patch.caption = trimmedCaption || null;
    }
    if (parsedTags.join(',') !== initialTagsKey) {
      patch.tags = parsedTags;
    }
    if (capturedDate !== initialCapturedDate) {
      patch.capturedAt = capturedDate
        ? new Date(`${capturedDate}T00:00:00.000Z`).toISOString()
        : null;
    }

    if (Object.keys(patch).length === 0) {
      return;
    }

    onUpdateMetadata?.(photo.id, patch);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 border-t-[2.5px] border-[#C43670] pt-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="bs-font-display text-sm font-semibold text-[#6B1B3D]">Edit details</h3>
        {updateSuccess && !isDirty && !isUpdating && !updateError ? (
          <span
            role="status"
            className="inline-flex items-center gap-1 rounded-full border-[2.5px] border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5 text-xs font-bold text-[#6B1B3D]"
          >
            <Check className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
            <span>Saved</span>
          </span>
        ) : isDirty ? (
          <span className="rounded-full border-[2.5px] border-[#C43670] bg-[#FBD9E5] px-2.5 py-0.5 text-xs font-bold text-[#6B1B3D]">
            Unsaved changes
          </span>
        ) : null}
      </div>

      {updateError ? (
        <div
          role="alert"
          className="rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-3 py-2 text-xs font-bold text-[#6B1B3D]"
        >
          {updateError.message || 'Unable to save details'}
        </div>
      ) : null}

      <div className="space-y-1">
        <label htmlFor={filenameId} className="block text-xs font-bold text-[#6B1B3D]">
          Filename
        </label>
        <input
          id={filenameId}
          type="text"
          value={filename}
          maxLength={255}
          required
          aria-invalid={isFilenameBlank || undefined}
          aria-describedby={isFilenameBlank ? filenameErrorId : undefined}
          onChange={(event) => handleFieldUpdate({ filename: event.target.value })}
          className={INPUT_CLASS}
        />
        {isFilenameBlank ? (
          <p id={filenameErrorId} role="alert" className="text-xs font-bold text-[#9B2656]">
            Enter a filename before saving.
          </p>
        ) : null}
      </div>

      <div className="space-y-1">
        <label htmlFor={captionId} className="block text-xs font-bold text-[#6B1B3D]">
          Caption
        </label>
        <textarea
          id={captionId}
          rows={2}
          maxLength={500}
          value={caption}
          placeholder="Add a note or story..."
          onChange={(event) => handleFieldUpdate({ caption: event.target.value })}
          className={`${INPUT_CLASS} resize-none`}
        />
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={tagsId} className="block text-xs font-bold text-[#6B1B3D]">
            Tags (comma-separated)
          </label>
          <span className="text-xs font-semibold tabular-nums text-[#9B2656]">
            {parsedTagCount}/20
          </span>
        </div>
        <input
          id={tagsId}
          type="text"
          value={tagsInput}
          placeholder="e.g. travel, beach, sunset"
          aria-invalid={hasTagLengthError || undefined}
          aria-describedby={tagsDescribedBy || undefined}
          onChange={(event) => handleFieldUpdate({ tagsInput: event.target.value })}
          className={INPUT_CLASS}
        />
        {hasTagLengthError ? (
          <p id={tagsErrorId} role="alert" className="text-xs font-bold text-[#9B2656]">
            Each tag must be {MAX_TAG_LENGTH} characters or fewer ({tooLongTags.length} too long).
          </p>
        ) : null}
        {uniqueTagCount > MAX_TAGS ? (
          <p id={tagsOverflowId} role="note" className="text-xs font-bold text-[#9B2656]">
            Only the first {MAX_TAGS} tags will be saved ({uniqueTagCount - MAX_TAGS} extra ignored).
          </p>
        ) : null}
      </div>

      <div className="space-y-1">
        <label htmlFor={capturedDateId} className="block text-xs font-bold text-[#6B1B3D]">
          Capture date
        </label>
        <input
          id={capturedDateId}
          type="date"
          value={capturedDate}
          onChange={(event) => handleFieldUpdate({ capturedDate: event.target.value })}
          className={`${INPUT_CLASS} tabular-nums`}
        />
      </div>

      <button
        type="submit"
        disabled={isUpdating || isFilenameBlank || hasTagLengthError || !isDirty}
        className="bs-press-pill bs-focus inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-4 py-2.5 text-xs font-bold text-[#FBF4EB] hover:bg-[#9B2656] disabled:cursor-not-allowed disabled:opacity-45"
      >
        <Save className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isUpdating ? 'Saving...' : 'Save Details'}</span>
      </button>
    </form>
  );
}

const DISCARD_PROMPTS = {
  close: 'You have unsaved detail changes. Discard them and close?',
  editor: 'You have unsaved detail changes. Discard them and open Studio Editor?',
  delete: 'You have unsaved detail changes. Discard them and move this photo to Trash?',
  navigate: 'You have unsaved detail changes. Discard them and switch photos?',
  albums: 'You have unsaved detail changes. Discard them and open Albums?',
};

export function PhotoLightbox({
  photo,
  photos = [],
  activeIndex = -1,
  onNavigate,
  slideshowEnabled = false,
  onOpenAlbums,
  isDeleting = false,
  deleteError = null,
  onClose,
  onDelete,
  isRestoring = false,
  restoreError = null,
  onRestore,
  isPermanentDeleting = false,
  permanentDeleteError = null,
  onPermanentDelete,
  isUpdating = false,
  updateError = null,
  updateSuccess = false,
  onUpdateMetadata,
  albums = [],
  isAddingToAlbum = false,
  addToAlbumError = null,
  addToAlbumStatus = null,
  onAddToAlbum,
  onOpenEditor,
  returnFocusRef = null,
  isDownloading = false,
  downloadError = null,
  downloadStatus = null,
  onDownload,
  isSharing = false,
  shareError = null,
  shareStatus = null,
  onShare,
  onOpenShareLink = null,
  isShareLinkOpen = false,
}) {
  const albumSelectId = useId();
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const cancelPermanentDeleteRef = useRef(null);
  const permanentDeleteBtnRef = useRef(null);
  const keepEditingBtnRef = useRef(null);
  const pendingActionReturnFocusRef = useRef(null);
  const prevBtnRef = useRef(null);
  const nextBtnRef = useRef(null);
  const lastNavDirectionRef = useRef(null);
  const infoAsideRef = useRef(null);
  const previewImgRef = useRef(null);
  const touchStartRef = useRef(null);
  const slideshowButtonRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trackedPhotoId, setTrackedPhotoId] = useState(photo?.id ?? null);
  const [fallbackToThumb, setFallbackToThumb] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [isImageLoading, setIsImageLoading] = useState(Boolean(photo?.viewUrl || photo?.thumbnailUrl));
  const [imageRetryKey, setImageRetryKey] = useState(0);
  const [confirmPermanentDelete, setConfirmPermanentDelete] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [dirtyVersionKey, setDirtyVersionKey] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [selectedAlbumId, setSelectedAlbumId] = useState('');
  const hasEditedVersion = Boolean(photo?.editedBytes > 0);
  const [stripExif, setStripExif] = useState(true);
  const [downloadVersion, setDownloadVersion] = useState(() =>
    photo?.editedBytes > 0 ? 'edited' : 'original'
  );

  // Preserve Info drawer, selected album, stripExif, and button focus across Prev/Next
  // while resetting per-photo preview/confirm state whenever photo.id changes.
  if (photo && photo.id !== trackedPhotoId) {
    setTrackedPhotoId(photo.id);
    setFallbackToThumb(false);
    setImageLoadFailed(false);
    setIsImageLoading(Boolean(photo.viewUrl || photo.thumbnailUrl));
    setImageRetryKey(0);
    setConfirmPermanentDelete(false);
    setPendingAction(null);
    setDirtyVersionKey(null);
    setDownloadVersion(photo.editedBytes > 0 ? 'edited' : 'original');
  }

  const photoVersionKey = photo ? `${photo.id}-${photo.updatedAt ?? ''}` : null;
  const hasUnsavedMetadata = Boolean(photoVersionKey && dirtyVersionKey === photoVersionKey);
  const isMutationPending = Boolean(
    isDeleting || isRestoring || isPermanentDeleting || isUpdating || isAddingToAlbum
  );

  const canTraverse = Boolean(onNavigate && photos.length > 1 && activeIndex >= 0);
  const prevPhoto = canTraverse && activeIndex > 0 ? photos[activeIndex - 1] : null;
  const nextPhoto = canTraverse && activeIndex < photos.length - 1 ? photos[activeIndex + 1] : null;
  const canSlideshow = slideshowEnabled && canTraverse && !photo?.isTrashed;
  const slideshowBlocked = showInfo || hasUnsavedMetadata || isMutationPending ||
    isDownloading || isSharing || isShareLinkOpen || imageLoadFailed || !canSlideshow;
  const slideshowPlaying = isPlaying && !slideshowBlocked;

  useEffect(() => {
    if (!slideshowPlaying || isImageLoading || !nextPhoto || document.hidden) {
      return undefined;
    }
    const timer = window.setTimeout(() => onNavigate(nextPhoto), 5000);
    return () => window.clearTimeout(timer);
  }, [slideshowPlaying, isImageLoading, nextPhoto, onNavigate, photo?.id]);

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) setIsPlaying(false);
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);

  // Stop at the final image and whenever another operation interrupts playback.
  useEffect(() => {
    if (slideshowBlocked || !nextPhoto) setIsPlaying(false);
  }, [slideshowBlocked, nextPhoto]);

  useEffect(() => {
    if (confirmPermanentDelete) {
      cancelPermanentDeleteRef.current?.focus?.();
    }
  }, [confirmPermanentDelete]);

  useEffect(() => {
    if (pendingAction && hasUnsavedMetadata) {
      keepEditingBtnRef.current?.focus?.();
    }
  }, [pendingAction, hasUnsavedMetadata]);

  useEffect(() => {
    const dir = lastNavDirectionRef.current;
    if (!dir || !canTraverse) {
      return;
    }
    lastNavDirectionRef.current = null;
    if (dir === 'prev' && !prevPhoto) {
      (nextBtnRef.current && !nextBtnRef.current.disabled
        ? nextBtnRef.current
        : closeBtnRef.current
      )?.focus?.();
    } else if (dir === 'next' && !nextPhoto) {
      (prevBtnRef.current && !prevBtnRef.current.disabled
        ? prevBtnRef.current
        : closeBtnRef.current
      )?.focus?.();
    }
  }, [activeIndex, canTraverse, prevPhoto, nextPhoto]);

  useEffect(() => {
    const imgEl = previewImgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setIsImageLoading(false);
    }
  }, [photo?.id, fallbackToThumb, imageRetryKey]);

  const runOrGuard = useCallback(
    (actionType, execute, payload = null) => {
      if (hasUnsavedMetadata) {
        pendingActionReturnFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setPendingAction({ type: actionType, payload });
        return;
      }
      execute();
    },
    [hasUnsavedMetadata]
  );

  const navigateWithDirection = useCallback(
    (direction, targetPhoto) => {
      setIsPlaying(false);
      if (!targetPhoto) {
        return;
      }
      runOrGuard(
        'navigate',
        () => {
          lastNavDirectionRef.current = direction;
          onNavigate?.(targetPhoto);
        },
        { photo: targetPhoto, direction }
      );
    },
    [onNavigate, runOrGuard]
  );

  const dismissPendingActionWithFocus = useCallback(() => {
    const priorNode = pendingActionReturnFocusRef.current;
    pendingActionReturnFocusRef.current = null;
    setPendingAction(null);
    window.requestAnimationFrame(() => {
      if (
        priorNode &&
        priorNode.isConnected &&
        dialogRef.current?.contains(priorNode) &&
        !priorNode.hasAttribute('disabled')
      ) {
        priorNode.focus?.();
      } else {
        closeBtnRef.current?.focus?.();
      }
    });
  }, []);

  const cancelPermanentDeleteWithFocus = useCallback(() => {
    setConfirmPermanentDelete(false);
    window.requestAnimationFrame(() => {
      permanentDeleteBtnRef.current?.focus?.();
    });
  }, []);

  const handleRequestClose = useCallback(() => {
    if (isMutationPending) {
      return;
    }
    if (pendingAction && hasUnsavedMetadata) {
      dismissPendingActionWithFocus();
      return;
    }
    if (confirmPermanentDelete) {
      cancelPermanentDeleteWithFocus();
      return;
    }
    runOrGuard('close', () => onClose?.());
  }, [
    isMutationPending,
    pendingAction,
    hasUnsavedMetadata,
    dismissPendingActionWithFocus,
    confirmPermanentDelete,
    cancelPermanentDeleteWithFocus,
    runOrGuard,
    onClose,
  ]);

  const handleConfirmDiscard = useCallback(() => {
    const action = pendingAction;
    pendingActionReturnFocusRef.current = null;
    setPendingAction(null);
    setDirtyVersionKey(null);
    if (!action || action.type === 'close') {
      onClose?.();
      return;
    }
    if (action.type === 'editor' && photo) {
      onOpenEditor?.(photo);
      return;
    }
    if (action.type === 'delete' && photo) {
      onDelete?.(photo);
      return;
    }
    if (action.type === 'albums') {
      onOpenAlbums?.();
      return;
    }
    if (action.type === 'navigate' && action.payload) {
      const targetPhoto = action.payload.photo ?? action.payload;
      lastNavDirectionRef.current = action.payload.direction ?? null;
      onNavigate?.(targetPhoto);
    }
  }, [pendingAction, onClose, onOpenEditor, onDelete, onOpenAlbums, onNavigate, photo]);

  useDialogFocusTrap({
    isOpen: Boolean(photo) && !isShareLinkOpen,
    dialogRef,
    initialFocusRef: closeBtnRef,
    returnFocusRef,
    onClose: handleRequestClose,
    isDisabled: isMutationPending,
  });

  useLayoutEffect(() => {
    if (!photo) {
      return undefined;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [photo]);

  useEffect(() => {
    if (!photo) {
      return undefined;
    }
    function handleShortcutKey(event) {
      if (isShareLinkOpen || event.altKey || event.ctrlKey || event.metaKey || isEditableElement(event.target)) {
        return;
      }
      if (canTraverse && event.key === 'ArrowLeft' && prevPhoto) {
        event.preventDefault();
        navigateWithDirection('prev', prevPhoto);
      } else if (canTraverse && event.key === 'ArrowRight' && nextPhoto) {
        event.preventDefault();
        navigateWithDirection('next', nextPhoto);
      } else if (event.key === 'i' || event.key === 'I') {
        event.preventDefault();
        changeSurface('info', () => setShowInfo((prev) => !prev));
      }
    }
    window.addEventListener('keydown', handleShortcutKey);
    return () => window.removeEventListener('keydown', handleShortcutKey);
  }, [photo, canTraverse, prevPhoto, nextPhoto, navigateWithDirection, isShareLinkOpen]);

  function handleToggleInfo() {
    changeSurface('info', () => {
      setShowInfo(!showInfo);
      if (!showInfo) {
        window.requestAnimationFrame(() => infoAsideRef.current?.scrollIntoView?.({ behavior: 'auto', block: 'start' }));
      }
    });
  }

  if (!photo) {
    return null;
  }

  const imageSrc =
    fallbackToThumb || !photo.viewUrl ? photo.thumbnailUrl : photo.viewUrl;
  const formatLabel = formatMimeLabel(photo.mimeType);
  const hasValidDimensions = Number(photo.width) > 0 && Number(photo.height) > 0;
  const dimensionsLabel = hasValidDimensions ? `${photo.width} × ${photo.height} px` : '—';
  const totalPhotoBytes = Number(photo.sizeBytes ?? 0) + Number(photo.editedBytes ?? 0);
  const resolvedAlbumId = albums.some((album) => album.id === selectedAlbumId)
    ? selectedAlbumId
    : albums[0]?.id || '';
  const metadataRows = [
    { label: 'Dimensions', value: dimensionsLabel, tabular: true },
    { label: 'Aspect ratio', value: formatAspectRatio(photo.width, photo.height), tabular: true },
    { label: 'File size', value: formatBytes(photo.sizeBytes), tabular: true },
    ...(hasEditedVersion
      ? [{ label: 'Edited size', value: formatBytes(photo.editedBytes), tabular: true }]
      : []),
    { label: 'Format', value: formatLabel, tabular: false },
    { label: 'Captured', value: formatCapturedDateDisplay(photo.capturedAt), tabular: true },
    { label: 'Uploaded', value: formatShortDate(photo.createdAt), tabular: true },
  ];

  return (
    <div
      ref={dialogRef}
      data-print-viewer=""
      role="dialog"
      aria-modal="true"
      aria-label={photo.filename}
      tabIndex={-1}
      onClick={handleRequestClose}
      onClickCapture={(event) => {
        if (!slideshowButtonRef.current?.contains(event.target)) setIsPlaying(false);
      }}
      onKeyDownCapture={(event) => {
        if (event.key !== 'Tab' && !slideshowButtonRef.current?.contains(event.target)) {
          setIsPlaying(false);
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1620]/85 p-2.5 sm:p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-paper text-berry sm:max-h-[92dvh]"
      >
        {/* Screen-reader announcement when traversing between photos */}
        {canTraverse ? (
          <p role="status" aria-live="polite" className="sr-only">
            Photo {activeIndex + 1} of {photos.length}: {photo.filename}
          </p>
        ) : null}

        {/* Top bar: title/meta + <=4 primary actions */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b-[2.5px] border-[#C43670] bg-[#F3CC97] px-2.5 py-1.5 sm:gap-2.5 sm:px-4 sm:py-2.5">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="bs-font-display min-w-0 truncate text-sm font-bold text-[#6B1B3D] sm:text-base">
                {photo.filename}
              </h2>
              {canTraverse ? (
                <span className="shrink-0 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-2 py-0.5 text-xs font-bold tabular-nums text-[#6B1B3D]">
                  {activeIndex + 1} / {photos.length}
                </span>
              ) : null}
            </div>
            <p className="truncate text-xs font-semibold tabular-nums text-[#6B1B3D]">
              {hasValidDimensions ? `${dimensionsLabel} · ` : ''}
              {formatBytes(photo.sizeBytes)}
              {hasEditedVersion ? ` (edited ${formatBytes(photo.editedBytes)})` : ''} · {formatLabel}
              {photo.isTrashed ? ` · ${formatTrashDaysRemaining(photo.trashedAt)}` : ''}
            </p>
          </div>

          <div className="flex w-full max-w-full shrink-0 flex-wrap items-center gap-1.5 sm:w-auto sm:gap-2">
            {!photo.isTrashed && onOpenEditor ? (
              <button
                type="button"
                onClick={() => runOrGuard('editor', () => onOpenEditor(photo))}
                className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-3.5 py-2 text-xs font-bold text-[#FBF4EB] hover:bg-[#9B2656]"
              >
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isBoothPrint(photo.filename) ? 'Edit booth print' : 'Open in Studio'}</span>
              </button>
            ) : null}

            {canSlideshow ? (
              <button
                ref={slideshowButtonRef}
                type="button"
                aria-label={slideshowPlaying ? 'Pause slideshow' : nextPhoto ? 'Play slideshow' : 'Replay slideshow'}
                disabled={slideshowBlocked || isImageLoading}
                onClick={() => {
                  if (slideshowPlaying) {
                    setIsPlaying(false);
                  } else {
                    if (!nextPhoto) onNavigate(photos[0]);
                    setIsPlaying(true);
                  }
                }}
                className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] disabled:opacity-45 sm:px-3 sm:py-2"
              >
                {slideshowPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{slideshowPlaying ? 'Pause' : nextPhoto ? 'Play' : 'Replay'}</span>
              </button>
            ) : null}
            <button
              type="button"
              aria-expanded={showInfo}
              title="Toggle photo info (I)"
              onClick={handleToggleInfo}
              className={`bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-[2.5px] border-[#C43670] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] sm:px-3 sm:py-2 ${
                showInfo
                  ? 'bg-[#F283AF] shadow-[inset_0_0_0_2.5px_#FBF4EB]'
                  : 'bg-[#FBF4EB] hover:bg-[#FBD9E5]'
              }`}
            >
              <Info className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
              <span>Info</span>
            </button>

            {photo.isTrashed ? (
              confirmPermanentDelete ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    ref={cancelPermanentDeleteRef}
                    type="button"
                    disabled={isPermanentDeleting}
                    onClick={cancelPermanentDeleteWithFocus}
                    className="bs-press bs-focus min-h-11 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] disabled:opacity-45 sm:py-2"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isPermanentDeleting || isRestoring}
                    onClick={() => onPermanentDelete?.(photo)}
                    className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#9B2656] px-3 py-1.5 text-xs font-bold text-[#FBF4EB] hover:bg-[#C43670] disabled:opacity-45 sm:px-3.5 sm:py-2"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isPermanentDeleting ? 'Deleting…' : 'Delete Forever'}</span>
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isRestoring || isPermanentDeleting}
                    onClick={() => onRestore?.(photo)}
                    className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] disabled:opacity-45 sm:px-3.5 sm:py-2"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                    <span>{isRestoring ? 'Restoring…' : 'Restore'}</span>
                  </button>
                  <button
                    ref={permanentDeleteBtnRef}
                    type="button"
                    disabled={isRestoring || isPermanentDeleting}
                    onClick={() => setConfirmPermanentDelete(true)}
                    className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#F283AF] disabled:opacity-45 sm:px-3.5 sm:py-2"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                    <span>Delete Permanently</span>
                  </button>
                </>
              )
            ) : (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => runOrGuard('delete', () => onDelete?.(photo))}
                className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#F283AF] disabled:opacity-45 sm:px-3 sm:py-2"
              >
                <Trash2 className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                <span>{isDeleting ? 'Moving…' : 'Move to Trash'}</span>
              </button>
            )}

            <button
              ref={closeBtnRef}
              type="button"
              aria-label="Close preview"
              disabled={isMutationPending}
              onClick={handleRequestClose}
              className="bs-press bs-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBD9E5] disabled:opacity-45"
            >
              <X className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {photo.isTrashed && confirmPermanentDelete ? (
          <div
            role="alert"
            className="border-b-[2.5px] border-[#C43670] bg-[#F9C6D8] px-4 py-2 text-xs font-bold tabular-nums text-[#6B1B3D]"
          >
            Cannot be undone — permanently deleting this photo
            {totalPhotoBytes > 0 ? ` frees ${formatBytes(totalPhotoBytes)} from your vault.` : ' removes it forever.'}
          </div>
        ) : null}

        {pendingAction && hasUnsavedMetadata ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b-[2.5px] border-[#C43670] bg-[#FBD9E5] px-4 py-2.5 text-xs font-bold text-[#6B1B3D]"
          >
            <span>{DISCARD_PROMPTS[pendingAction.type] ?? DISCARD_PROMPTS.close}</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                ref={keepEditingBtnRef}
                type="button"
                onClick={dismissPendingActionWithFocus}
                className="bs-press-pill bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                className="bs-press-pill bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#9B2656] px-3.5 py-2 text-xs font-bold text-[#FBF4EB] hover:bg-[#C43670]"
              >
                Discard Changes
              </button>
            </div>
          </div>
        ) : null}

        {deleteError || restoreError || permanentDeleteError || downloadError || shareError ? (
          <div
            role="alert"
            className="border-b-[2.5px] border-[#C43670] bg-[#F9C6D8] px-4 py-2 text-xs font-bold text-[#6B1B3D]"
          >
            {permanentDeleteError?.message ||
              restoreError?.message ||
              deleteError?.message ||
              downloadError?.message ||
              shareError?.message ||
              'Unable to update photo'}
          </div>
        ) : null}

        {shareStatus || downloadStatus ? (
          <div
            role="status"
            aria-live="polite"
            className="border-b-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-2 text-xs font-bold text-[#6B1B3D]"
          >
            {shareStatus || downloadStatus}
          </div>
        ) : null}

        {/* Photo stage (strict neutral matte #1E1E20 per DESIGN.md) + striped Info drawer.
            Below lg (<1024px), opening Info clamps the photo preview and scrolls the drawer into view
            so both preview and form controls stay immediately discoverable. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          <div
            onTouchStart={(event) => {
              if (!canTraverse || event.touches.length !== 1) {
                touchStartRef.current = null;
                return;
              }
              touchStartRef.current = {
                x: event.touches[0].clientX,
                y: event.touches[0].clientY,
              };
            }}
            onTouchEnd={(event) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              if (!start || !canTraverse || event.changedTouches.length !== 1) {
                return;
              }
              const dx = event.changedTouches[0].clientX - start.x;
              const dy = event.changedTouches[0].clientY - start.y;
              if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                if (dx > 0 && prevPhoto) {
                  navigateWithDirection('prev', prevPhoto);
                } else if (dx < 0 && nextPhoto) {
                  navigateWithDirection('next', nextPhoto);
                }
              }
            }}
            onTouchCancel={() => {
              touchStartRef.current = null;
            }}
            className={`relative flex shrink-0 flex-col items-center justify-center gap-2 overflow-auto bg-[#1E1E20] p-2.5 sm:py-5 lg:min-h-[240px] lg:flex-1 lg:shrink ${
              canTraverse ? 'touch-pan-y sm:px-16' : 'sm:px-6'
            } ${showInfo ? 'min-h-[140px]' : 'min-h-[200px]'}`}
          >
            <div className="relative flex w-full flex-1 items-center justify-center overflow-hidden">
              {imageSrc && !imageLoadFailed ? (
                <>
                  {isImageLoading ? (
                    <span
                      role="status"
                      aria-live="polite"
                      className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-bold text-[#6B1B3D]"
                    >
                      Loading photo…
                    </span>
                  ) : null}
                  <img
                    data-print-image=""
                    width={hasValidDimensions ? photo.width : undefined}
                    height={hasValidDimensions ? photo.height : undefined}
                    ref={previewImgRef}
                    key={`${photo.id}-${fallbackToThumb ? 'thumb' : 'full'}-${imageRetryKey}`}
                    src={imageSrc}
                    alt={photo.caption || photo.filename}
                    crossOrigin="anonymous"
                    onLoad={() => setIsImageLoading(false)}
                    onError={() => {
                      setIsPlaying(false);
                      if (!fallbackToThumb && photo.thumbnailUrl && photo.thumbnailUrl !== imageSrc) {
                        setFallbackToThumb(true);
                        setIsImageLoading(true);
                      } else {
                        setIsImageLoading(false);
                        setImageLoadFailed(true);
                      }
                    }}
                    className={`h-auto w-auto rounded-[16px] object-contain lg:max-h-[62dvh] ${
                      showInfo ? 'max-h-[28dvh]' : 'max-h-[54dvh]'
                    }`}
                  />
                </>
              ) : (
                <div className="flex flex-col items-center gap-2.5 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-6 py-5 text-center text-[#6B1B3D]">
                  <ImageOff className="h-6 w-6 text-[#C43670]" aria-hidden="true" />
                  <p className="text-sm font-bold">Preview unavailable</p>
                  {photo.viewUrl || photo.thumbnailUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFallbackToThumb(false);
                        setImageLoadFailed(false);
                        setIsImageLoading(true);
                        setImageRetryKey((prev) => prev + 1);
                      }}
                      className="bs-press bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#E5B678]"
                    >
                      Retry preview
                    </button>
                  ) : null}
                </div>
              )}
            </div>

            {photo.caption && !showInfo ? (
              <p className="max-w-xl truncate rounded-full bg-[#2A1620]/90 px-3 py-1 text-center text-xs font-semibold text-[#FBF4EB]">
                {photo.caption}
              </p>
            ) : null}

            {canTraverse ? (
              <div className="flex w-full items-center justify-between gap-2 sm:contents">
                <button
                  ref={prevBtnRef}
                  type="button"
                  aria-label="Previous photo"
                  disabled={!prevPhoto}
                  onClick={() => navigateWithDirection('prev', prevPhoto)}
                  className="bs-press bs-focus z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#F3CC97] focus-visible:outline-[#F3CC97] disabled:cursor-not-allowed disabled:opacity-35 sm:absolute sm:top-1/2 sm:left-2.5 sm:-translate-y-1/2"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <span className="text-xs font-semibold tabular-nums text-[#FBF4EB] sm:hidden">
                  Swipe or step · {activeIndex + 1} / {photos.length}
                </span>
                <button
                  ref={nextBtnRef}
                  type="button"
                  aria-label="Next photo"
                  disabled={!nextPhoto}
                  onClick={() => navigateWithDirection('next', nextPhoto)}
                  className="bs-press bs-focus z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#F3CC97] focus-visible:outline-[#F3CC97] disabled:cursor-not-allowed disabled:opacity-35 sm:absolute sm:top-1/2 sm:right-2.5 sm:-translate-y-1/2"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>

          {showInfo ? (
            <aside
              data-print-info=""
              ref={infoAsideRef}
              aria-label="Photo info and details"
              className="w-full space-y-4 border-t-[2.5px] border-[#C43670] bg-[#FBF4EB] p-4 lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-l-[2.5px]"
            >
              <div className="overflow-hidden rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB]">
                <h3 className="bs-font-display border-b-[2.5px] border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-sm font-semibold text-[#6B1B3D]">
                  File info
                </h3>
                <dl className="text-xs">
                  {metadataRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-3 px-3 py-2 odd:bg-[#FBD9E5] even:bg-[#FBF4EB]"
                    >
                      <dt className="font-semibold text-[#6B1B3D]">{row.label}</dt>
                      <dd
                        className={`text-right font-bold text-[#6B1B3D] ${
                          row.tabular ? 'tabular-nums' : ''
                        }`}
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="bs-striped-footer" aria-hidden="true">
                  <PeekingChecklistCritters className="bs-sticker-svg" />
                </div>
              </div>

              {!photo.isTrashed ? (
                <>
                  {albums.length > 0 ? (
                    <div className="space-y-2 border-t-[2.5px] border-[#C43670] pt-3.5">
                      <label
                        htmlFor={albumSelectId}
                        className="bs-font-display block text-sm font-semibold text-[#6B1B3D]"
                      >
                        Add to album
                      </label>
                      <div className="flex gap-2">
                        <select
                          id={albumSelectId}
                          aria-label="Select album"
                          value={resolvedAlbumId}
                          onChange={(event) => setSelectedAlbumId(event.target.value)}
                          className={`${INPUT_CLASS} min-w-0 flex-1`}
                        >
                          {albums.map((album) => (
                            <option key={album.id} value={album.id}>
                              {album.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isAddingToAlbum || !resolvedAlbumId}
                          onClick={() => {
                            if (resolvedAlbumId) {
                              onAddToAlbum?.(resolvedAlbumId, photo.id);
                            }
                          }}
                          className="bs-press bs-focus min-h-11 shrink-0 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#E5B678] disabled:opacity-45"
                        >
                          {isAddingToAlbum ? 'Adding...' : 'Add'}
                        </button>
                      </div>
                      {addToAlbumError ? (
                        <div
                          role="alert"
                          className="rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-3 py-2 text-xs font-bold text-[#6B1B3D]"
                        >
                          {addToAlbumError.message || 'Unable to add photo to album'}
                        </div>
                      ) : null}
                      {addToAlbumStatus ? (
                        <p
                          role="status"
                          className="rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-xs font-bold text-[#6B1B3D]"
                        >
                          {addToAlbumStatus}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] px-3 py-2.5 text-xs font-semibold text-[#6B1B3D]">
                      <span>No albums yet.</span>
                      {onOpenAlbums ? (
                        <button
                          type="button"
                          onClick={() => runOrGuard('albums', () => onOpenAlbums())}
                          className="bs-press bs-focus min-h-11 shrink-0 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
                        >
                          Create album
                        </button>
                      ) : null}
                    </div>
                  )}

                  <MetadataEditForm
                    key={photoVersionKey}
                    photo={photo}
                    isUpdating={isUpdating}
                    updateError={updateError}
                    updateSuccess={updateSuccess}
                    onDirtyChange={(dirty) => {
                      setDirtyVersionKey(dirty ? photoVersionKey : null);
                      if (!dirty) {
                        setPendingAction(null);
                      }
                    }}
                    onUpdateMetadata={onUpdateMetadata}
                  />
                </>
              ) : (
                <p className="rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-3 py-2.5 text-xs font-semibold text-[#6B1B3D]">
                  Restore this photo from Trash to edit its filename, caption, or tags.
                </p>
              )}
            </aside>
          ) : null}
        </div>

        {/* Dedicated bottom export bar: separates Download/Share/EXIF from top chrome */}
        {!photo.isTrashed && (onDownload || onShare || onOpenShareLink) ? (
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t-[2.5px] border-[#C43670] bg-[#FBD9E5] px-2.5 py-1.5 sm:gap-2 sm:px-4 sm:py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {hasEditedVersion ? (
                <select
                  aria-label="Download version"
                  value={downloadVersion}
                  onChange={(event) => setDownloadVersion(event.target.value)}
                  disabled={isDownloading || isSharing}
                  className="bs-input min-h-11 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-bold text-[#6B1B3D] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#6B1B3D] sm:text-xs"
                >
                  <option value="edited">Edited</option>
                  <option value="original">Original</option>
                </select>
              ) : null}

              <label
                title="Strips GPS and camera info from exported copies only; vault originals stay unchanged."
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D]"
              >
                <input
                  type="checkbox"
                  aria-label="Remove location (GPS) & camera info"
                  checked={stripExif}
                  onChange={(event) => setStripExif(event.target.checked)}
                  disabled={isDownloading || isSharing}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border-[2.5px] border-[#C43670] peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#6B1B3D] ${
                    stripExif ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
                  }`}
                >
                  {stripExif ? (
                    <CheckmarkSvg className="bs-sticker-svg bs-check-wiggle h-3.5 w-3.5" />
                  ) : null}
                </span>
                <span>
                  Remove location (GPS) &amp; camera info{' '}
                  <span className="font-semibold text-[#9B2656]">(export only)</span>
                </span>
              </label>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {onDownload ? (
                <button
                  type="button"
                  disabled={isDownloading || isSharing}
                  onClick={() =>
                    onDownload(photo, {
                      version: hasEditedVersion ? downloadVersion : 'original',
                      stripExif,
                    })
                  }
                  className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#E5B678] disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                  <span>{isDownloading ? 'Downloading…' : 'Download'}</span>
                </button>
              ) : null}

              {onShare ? (
                <button
                  type="button"
                  disabled={isDownloading || isSharing}
                  onClick={() =>
                    onShare(photo, {
                      version: hasEditedVersion ? downloadVersion : 'original',
                      stripExif,
                    })
                  }
                  className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97] disabled:opacity-45"
                >
                  <Share2 className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                  <span>{isSharing ? 'Sharing…' : 'Share'}</span>
                </button>
              ) : null}

              {onOpenShareLink ? (
                <button
                  type="button"
                  disabled={isDownloading || isSharing}
                  onClick={() => {
                    setIsPlaying(false);
                    onOpenShareLink(photo);
                  }}
                  className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97] disabled:opacity-45"
                >
                  <Link2 className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                  <span>Share Link</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
