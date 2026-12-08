import { Camera, Image as ImageIcon, RotateCw, Upload } from 'lucide-react';
import { useState } from 'react';
import { formatBytes, formatTrashDaysRemaining } from '../../lib/format';
import {
  CheckmarkSvg,
  ReadingBunnyScene,
  SquirrelMascot,
  TrashBinIcon,
  TwinBudsSticker,
} from '../landing/StorybookIllustrations';

export function PhotoGrid({
  photos,
  isLoading,
  error,
  onRetry,
  isRetrying = false,
  onSelectPhoto,
  onUploadClick,
  onOpenBooth,
  mode = 'library',
  hasActiveFilters = false,
  onClearFilters,
  selectionMode = false,
  selectedPhotoIds = [],
  onToggleSelectPhoto,
}) {
  const [failedThumbSrcs, setFailedThumbSrcs] = useState(() => new Set());

  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Loading photos"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
      >
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="flex flex-col overflow-hidden rounded-[22px] border-[2.5px] border-[#C43670] bg-[#FBF4EB]"
          >
            <div className="aspect-square w-full animate-pulse border-b-[2.5px] border-[#C43670] bg-[#FBD9E5] motion-reduce:animate-none" />
            <div className="flex items-center justify-between gap-2 px-3 py-2.5" aria-hidden="true">
              <span className="h-3 w-2/3 animate-pulse rounded-full bg-[#F9C6D8] motion-reduce:animate-none" />
              <span className="h-3 w-10 animate-pulse rounded-full bg-[#F3CC97] motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] p-5 text-sm font-bold text-[#6B1B3D]"
      >
        <p className="min-w-0 flex-1">
          {error.message || 'Unable to load photos right now.'}
        </p>
        {onRetry ? (
          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className="bs-press bs-focus inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97] disabled:opacity-50"
          >
            <RotateCw
              className={`h-3.5 w-3.5 ${isRetrying ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>{isRetrying ? 'Retrying…' : 'Retry'}</span>
          </button>
        ) : null}
      </div>
    );
  }

  if (!photos || photos.length === 0) {
    const isTrash = mode === 'trash';
    return (
      <div
        className="bs-empty-card flex flex-col items-center justify-center px-6 py-12 text-center sm:py-16"
        data-wave={isTrash ? 'sunset' : 'blush'}
      >
        <div className="mb-3 flex items-end justify-center" aria-hidden="true">
          {hasActiveFilters ? (
            <div className="flex items-end gap-2">
              <SquirrelMascot className="bs-sticker-svg h-16 w-auto" />
              <TwinBudsSticker className="bs-sticker-svg h-9 w-auto" />
            </div>
          ) : isTrash ? (
            <div className="flex items-end gap-2">
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97]">
                <TrashBinIcon className="bs-sticker-svg h-9 w-9" />
              </span>
              <TwinBudsSticker className="bs-sticker-svg h-9 w-auto" />
            </div>
          ) : (
            <ReadingBunnyScene className="bs-sticker-svg h-28 w-auto" />
          )}
        </div>
        <h3 className="bs-font-display text-balance text-base font-semibold text-[#6B1B3D] sm:text-lg">
          {hasActiveFilters
            ? 'No photos match your filters'
            : isTrash
              ? 'Trash is empty'
              : 'Your gallery is empty'}
        </h3>
        <p className="mt-1.5 max-w-sm text-sm font-medium leading-relaxed text-[#6B1B3D]">
          {hasActiveFilters
            ? 'Try adjusting or clearing your search and filter criteria.'
            : isTrash
              ? 'Photos moved to Trash stay here for 30 days before permanent deletion.'
              : 'Upload your first photo or take a live shot in Photo Booth to build your private vault.'}
        </p>
        {hasActiveFilters && onClearFilters ? (
          <button
            type="button"
            onClick={onClearFilters}
            className="bs-press-pill bs-focus mt-5 min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-5 py-2.5 text-sm font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
          >
            Clear Filters
          </button>
        ) : !hasActiveFilters && !isTrash && (onUploadClick || onOpenBooth) ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {onUploadClick ? (
              <button
                type="button"
                onClick={onUploadClick}
                className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-2 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-5 py-2.5 text-sm font-bold text-[#FBF4EB] hover:bg-[#9B2656]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Upload Photos</span>
              </button>
            ) : null}
            {onOpenBooth ? (
              <button
                type="button"
                onClick={onOpenBooth}
                className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-2 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-5 py-2.5 text-sm font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Open Photo Booth</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {photos.map((photo) => {
        const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
        const showImage = Boolean(previewSrc && !failedThumbSrcs.has(previewSrc));
        const isSelected = selectionMode && selectedPhotoIds.includes(photo.id);
        const isEdited = Number(photo.editedBytes) > 0;
        return (
          <button
            key={photo.id}
            type="button"
            aria-pressed={selectionMode ? isSelected : undefined}
            data-selected={isSelected ? 'true' : 'false'}
            onClick={() =>
              selectionMode && onToggleSelectPhoto
                ? onToggleSelectPhoto(photo.id)
                : onSelectPhoto(photo)
            }
            className="bs-photo-card bs-focus group relative flex min-w-0 flex-col overflow-hidden text-left"
          >
            <div className="relative aspect-square w-full overflow-hidden border-b-[2.5px] border-[#C43670] bg-[#1E1E20]">
              {showImage ? (
                <img
                  src={previewSrc}
                  alt={photo.caption || photo.filename}
                  crossOrigin="anonymous"
                  loading="lazy"
                  onError={() => {
                    setFailedThumbSrcs((prev) => {
                      if (prev.has(previewSrc)) {
                        return prev;
                      }
                      const next = new Set(prev);
                      next.add(previewSrc);
                      return next;
                    });
                  }}
                  className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#FBD9E5] text-[#6B1B3D]">
                  <ImageIcon className="h-8 w-8" aria-hidden="true" />
                </div>
              )}

              {selectionMode ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-[6px] border-[2.5px] border-[#C43670] transition-colors ${
                    isSelected ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
                  }`}
                >
                  {isSelected ? (
                    <CheckmarkSvg className="bs-sticker-svg bs-check-wiggle h-4 w-4" />
                  ) : null}
                </span>
              ) : null}

              {photo.isTrashed || isEdited ? (
                <div
                  className={`pointer-events-none absolute top-2 left-2 flex flex-wrap items-center gap-1 ${
                    selectionMode ? 'max-w-[calc(100%-3rem)]' : 'max-w-[calc(100%-1rem)]'
                  }`}
                >
                  {photo.isTrashed ? (
                    <span className="rounded-full border-[2.5px] border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-xs font-bold leading-tight tabular-nums text-[#6B1B3D]">
                      {formatTrashDaysRemaining(photo.trashedAt)}
                    </span>
                  ) : null}
                  {isEdited ? (
                    <span className="rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-2 py-0.5 text-xs font-bold leading-tight text-[#6B1B3D]">
                      Edited
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="flex w-full min-w-0 flex-col items-start gap-0.5 px-2.5 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-3 sm:py-2.5">
              <span
                title={photo.filename}
                className="w-full min-w-0 truncate font-bold text-[#6B1B3D] sm:w-auto"
              >
                {photo.filename}
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-[#6B1B3D]">
                {formatBytes(photo.sizeBytes)}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
