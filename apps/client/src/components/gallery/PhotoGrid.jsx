import { Camera, Check, Image as ImageIcon, RotateCw, Trash2, Upload } from 'lucide-react';
import { formatBytes, formatTrashDaysRemaining } from '../../lib/format';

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
        aria-label="Loading photos"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4"
      >
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="flex flex-col overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-900"
          >
            <div className="aspect-square w-full animate-pulse bg-zinc-900" />
            <div className="photo-card-skeleton-meta" aria-hidden="true">
              <span className="h-3 w-2/3 animate-pulse rounded bg-zinc-800" />
              <span className="h-3 w-10 animate-pulse rounded bg-zinc-800" />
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
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-900/60 bg-rose-950/35 p-5 text-sm text-rose-100"
      >
        <p className="min-w-0 flex-1">
          {error.message || 'Unable to load photos right now.'}
        </p>
        {onRetry ? (
          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-rose-700/70 bg-rose-950/70 px-3.5 py-2 text-xs font-medium text-rose-100 transition hover:bg-rose-900/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-60"
          >
            <RotateCw
              className={`h-3.5 w-3.5 ${isRetrying ? 'animate-spin' : ''}`}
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
      <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-14 text-center">
        {isTrash ? (
          <Trash2 className="mb-3 h-10 w-10 text-zinc-500" aria-hidden="true" />
        ) : (
          <ImageIcon className="mb-3 h-10 w-10 text-zinc-500" aria-hidden="true" />
        )}
        <h2 className="text-balance text-base font-semibold tracking-tight text-zinc-100">
          {hasActiveFilters
            ? 'No photos match your filters'
            : isTrash
              ? 'Trash is empty'
              : 'Your gallery is empty'}
        </h2>
        <p className="mt-1 max-w-sm text-xs text-zinc-400">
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
            className="mt-4 min-h-11 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            Clear Filters
          </button>
        ) : !hasActiveFilters && !isTrash && (onUploadClick || onOpenBooth) ? (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {onUploadClick ? (
              <button
                type="button"
                onClick={onUploadClick}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Upload Photos</span>
              </button>
            ) : null}
            {onOpenBooth ? (
              <button
                type="button"
                onClick={onOpenBooth}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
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
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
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
            className={`photo-card group relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-zinc-900 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${isSelected
              ? 'border-sky-400 ring-2 ring-sky-500/40'
              : 'border-zinc-800/80 hover:border-sky-500/60'
              }`}
          >
            <div className="relative aspect-square w-full overflow-hidden bg-zinc-950">
              {previewSrc ? (
                <img
                  src={previewSrc}
                  alt={photo.filename}
                  crossOrigin="anonymous"
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-zinc-500">
                  <ImageIcon className="h-8 w-8" aria-hidden="true" />
                </div>
              )}

              {selectionMode ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full border text-xs transition ${isSelected
                    ? 'border-sky-400 bg-sky-500 text-zinc-950'
                    : 'border-zinc-400/80 bg-zinc-950/80 text-transparent'
                    }`}
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
              ) : null}

              {photo.isTrashed || isEdited ? (
                <div className="absolute top-2 left-2 flex max-w-[calc(100%-3rem)] flex-wrap items-center gap-1.5">
                  {photo.isTrashed ? (
                    <span className="rounded-full bg-zinc-950/85 px-2 py-0.5 text-xs font-medium text-amber-300 backdrop-blur-xs">
                      {formatTrashDaysRemaining(photo.trashedAt)}
                    </span>
                  ) : null}
                  {isEdited ? (
                    <span className="rounded-full border border-sky-400/40 bg-zinc-950/85 px-2 py-0.5 text-xs font-medium text-sky-200 backdrop-blur-xs">
                      Edited
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="photo-card-meta min-w-0">
              <span title={photo.filename} className="min-w-0 truncate font-medium text-zinc-100">
                {photo.filename}
              </span>
              <span className="shrink-0 tabular-nums text-zinc-300">
                {formatBytes(photo.sizeBytes)}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
