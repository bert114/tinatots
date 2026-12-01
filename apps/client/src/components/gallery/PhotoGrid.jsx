import { Camera, Check, Image as ImageIcon, RotateCw, Trash2, Upload } from 'lucide-react';
import { formatBytes, formatTrashDaysRemaining } from '../../lib/format';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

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
            className="flex flex-col overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5]"
          >
            <div className="aspect-square w-full animate-pulse bg-[#FBC2D6] motion-reduce:animate-none" />
            <div className="flex items-center justify-between gap-2 px-3 py-2.5" aria-hidden="true">
              <span className="h-3 w-2/3 animate-pulse rounded-full bg-[#FBF4EB] motion-reduce:animate-none" />
              <span className="h-3 w-10 animate-pulse rounded-full bg-[#FBF4EB] motion-reduce:animate-none" />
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
        className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBC2D6] p-5 text-sm font-bold text-[#6B1B3D]"
      >
        <p className="min-w-0 flex-1">
          {error.message || 'Unable to load photos right now.'}
        </p>
        {onRetry ? (
          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] disabled:opacity-60 ${FOCUS_RING}`}
          >
            <RotateCw
              className={`h-3.5 w-3.5 ${isRetrying ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>{isRetrying ? 'Retrying...' : 'Retry'}</span>
          </button>
        ) : null}
      </div>
    );
  }

  if (!photos || photos.length === 0) {
    const isTrash = mode === 'trash';
    return (
      <div className="flex flex-col items-center justify-center rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] px-6 py-14 text-center">
        <span className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] text-[#6B1B3D]">
          {isTrash ? (
            <Trash2 className="h-7 w-7" aria-hidden="true" />
          ) : (
            <ImageIcon className="h-7 w-7" aria-hidden="true" />
          )}
        </span>
        <h2 className="text-balance text-base font-extrabold tracking-tight text-[#6B1B3D]">
          {hasActiveFilters
            ? 'No photos match your filters'
            : isTrash
              ? 'Trash is empty'
              : 'Your gallery is empty'}
        </h2>
        <p className="mt-1 max-w-sm text-xs font-semibold text-[#6B1B3D]">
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
            className={`mt-4 min-h-11 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#F283AF] ${FOCUS_RING}`}
          >
            Clear Filters
          </button>
        ) : !hasActiveFilters && !isTrash && (onUploadClick || onOpenBooth) ? (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {onUploadClick ? (
              <button
                type="button"
                onClick={onUploadClick}
                className={`inline-flex min-h-11 items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2.5 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] transition-colors hover:bg-[#F283AF] hover:text-[#6B1B3D] ${FOCUS_RING}`}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Upload Photos</span>
              </button>
            ) : null}
            {onOpenBooth ? (
              <button
                type="button"
                onClick={onOpenBooth}
                className={`inline-flex min-h-11 items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2.5 text-sm font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-colors hover:bg-[#FBC2D6] ${FOCUS_RING}`}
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
        const isSelected = selectionMode && selectedPhotoIds.includes(photo.id);
        const isEdited = Number(photo.editedBytes) > 0;
        return (
          <button
            key={photo.id}
            type="button"
            aria-pressed={selectionMode ? isSelected : undefined}
            onClick={() =>
              selectionMode && onToggleSelectPhoto
                ? onToggleSelectPhoto(photo.id)
                : onSelectPhoto(photo)
            }
            className={`group relative flex min-w-0 flex-col overflow-hidden rounded-[24px] border-2 border-[#C43670] text-left transition-colors ${FOCUS_RING} ${
              isSelected
                ? 'bg-[#F3CC97] shadow-[0_2px_0_#6B1B3D]'
                : 'bg-[#FBD9E5] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6]'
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
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#FBC2D6]">
                  <ImageIcon className="h-8 w-8" aria-hidden="true" />
                </div>
              )}

              {selectionMode ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#C43670] text-xs transition-colors ${
                    isSelected
                      ? 'bg-[#F3CC97] text-[#6B1B3D]'
                      : 'bg-[#FBF4EB] text-transparent'
                  }`}
                >
                  <Check className="h-4 w-4" />
                </span>
              ) : null}

              {photo.isTrashed || isEdited ? (
                <div className="pointer-events-none absolute top-2 left-2 flex max-w-[calc(100%-3rem)] flex-wrap items-center gap-1.5">
                  {photo.isTrashed ? (
                    <span className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]">
                      {formatTrashDaysRemaining(photo.trashedAt)}
                    </span>
                  ) : null}
                  {isEdited ? (
                    <span className="rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-bold text-[#6B1B3D]">
                      Edited
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="flex w-full min-w-0 items-center justify-between gap-2 px-3 py-2.5 text-xs">
              <span title={photo.filename} className="min-w-0 truncate font-extrabold text-[#6B1B3D]">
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
