import { Camera, Image as ImageIcon, RotateCw, Upload } from 'lucide-react';
import { useState } from 'react';
import { formatBytes, formatTrashDaysRemaining } from '../../lib/format';
import {
  CapybaraMascot,
  CheckmarkSvg,
  MeterCapybaraCamera,
  TrashBinIcon,
  VaultFrameIcon,
} from '../landing/StorybookIllustrations';

function isUrgentTrashExpiry(daysLabel) {
  const match = String(daysLabel ?? '').match(/\d+/);
  return match ? Number(match[0]) <= 3 : false;
}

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
      <div role="status" aria-label="Loading photos" className="bs-photo-grid">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="bs-photo-skeleton">
            <div className="bs-photo-skeleton-inner animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] p-5 text-sm font-bold text-[#6B1B3D]"
        style={{ boxShadow: '0 2px 0 #C43670' }}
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
      <div className="bs-empty-stage">
        <div
          className="bs-empty-card flex flex-col items-center justify-center px-6 py-10 text-center sm:px-10 sm:py-12"
          data-wave={isTrash ? 'sunset' : 'blush'}
        >
          <div className="mb-4 flex items-end justify-center" aria-hidden="true">
            {hasActiveFilters ? (
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBD9E5]">
                <VaultFrameIcon className="bs-sticker-svg h-9 w-9" />
              </span>
            ) : isTrash ? (
              <div className="flex items-end gap-2.5">
                <CapybaraMascot className="bs-sticker-svg h-16 w-auto" />
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] border-[2.5px] border-[#C43670] bg-[#F3CC97]">
                  <TrashBinIcon className="bs-sticker-svg h-6 w-6" />
                </span>
              </div>
            ) : (
              <MeterCapybaraCamera className="bs-sticker-svg h-28 w-auto" />
            )}
          </div>
          <h3 className="bs-font-display text-balance text-xl font-bold text-[#6B1B3D]">
            {hasActiveFilters
              ? 'No photos match your filters'
              : isTrash
                ? 'Trash is empty'
                : 'Your gallery is empty'}
          </h3>
          <p className="mt-2 max-w-sm text-sm font-semibold leading-relaxed text-[#6B1B3D]">
            {hasActiveFilters
              ? 'Try adjusting or clearing your search and filter criteria.'
              : isTrash
                ? 'Photos moved to Trash stay here for 30 days before permanent deletion.'
                : 'Upload your first photo or take a live shot in Photo Booth to start your contact sheet.'}
          </p>
          {hasActiveFilters && onClearFilters ? (
            <button
              type="button"
              onClick={onClearFilters}
              className="bs-press-pill bs-focus mt-6 min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-5 py-2.5 text-sm font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97]"
            >
              Clear Filters
            </button>
          ) : !hasActiveFilters && !isTrash && (onUploadClick || onOpenBooth) ? (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {onUploadClick ? (
                <button
                  type="button"
                  onClick={onUploadClick}
                  className="bs-press-pill bs-btn-primary-shadow bs-focus inline-flex min-h-11 items-center gap-2 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-5 py-2.5 text-sm font-extrabold text-[#FBF4EB] hover:border-[#6B1B3D] hover:bg-[#6B1B3D]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload Photos</span>
                </button>
              ) : null}
              {onOpenBooth ? (
                <button
                  type="button"
                  onClick={onOpenBooth}
                  className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-2 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-5 py-2.5 text-sm font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97]"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>Open Photo Booth</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="bs-photo-grid">
      {photos.map((photo) => {
        const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
        const showImage = Boolean(previewSrc && !failedThumbSrcs.has(previewSrc));
        const isSelected = selectionMode && selectedPhotoIds.includes(photo.id);
        const isEdited = Number(photo.editedBytes) > 0;
        const trashDaysLabel = photo.isTrashed ? formatTrashDaysRemaining(photo.trashedAt) : null;
        const urgentTrash = isUrgentTrashExpiry(trashDaysLabel);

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
            className="bs-photo-card bs-focus group text-left"
          >
            <div className="bs-photo-stage">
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
                  className="h-full w-full object-cover object-[center_20%] transition-transform duration-200 ease-out group-hover:scale-[1.02] motion-reduce:transform-none"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#FBD9E5] text-[#6B1B3D]">
                  <ImageIcon className="h-8 w-8" aria-hidden="true" />
                </div>
              )}

              {selectionMode ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-2 right-2 z-[3] flex h-[26px] w-[26px] items-center justify-center rounded-[8px] border-2 border-[#C43670] transition-colors ${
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
                  className={`pointer-events-none absolute top-2 left-2 z-[3] flex flex-wrap items-center gap-1 ${
                    selectionMode ? 'max-w-[calc(100%-3rem)]' : 'max-w-[calc(100%-1rem)]'
                  }`}
                >
                  {photo.isTrashed ? (
                    <span
                      className={`rounded-full border-[1.5px] border-[#C43670] px-2 py-0.5 text-[11px] font-extrabold leading-tight tabular-nums ${
                        urgentTrash
                          ? 'bg-[#C43670] text-[#FBF4EB]'
                          : 'bg-[#F3CC97] text-[#6B1B3D]'
                      }`}
                    >
                      {trashDaysLabel}
                    </span>
                  ) : null}
                  {isEdited ? (
                    <span className="rounded-full border-[1.5px] border-[#C43670] bg-[#FBF4EB] px-2 py-0.5 text-[11px] font-extrabold leading-tight text-[#6B1B3D]">
                      Edited
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="bs-photo-meta">
                <span title={photo.filename} className="min-w-0 flex-1 truncate font-bold text-[#6B1B3D]">
                  {photo.filename}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-[#9B5672]">
                  {formatBytes(photo.sizeBytes)}
                </span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
