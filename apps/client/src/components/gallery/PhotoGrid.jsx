import { Check, Image as ImageIcon, Trash2 } from 'lucide-react';
import { formatBytes, formatTrashDaysRemaining } from '../../lib/format';

export function PhotoGrid({
  photos,
  isLoading,
  error,
  onSelectPhoto,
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
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="aspect-square animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-amber-900/50 bg-amber-950/30 p-5 text-sm text-amber-200"
      >
        {error.message || 'Unable to load photos right now.'}
      </div>
    );
  }

  if (!photos || photos.length === 0) {
    const isTrash = mode === 'trash';
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-14 text-center">
        {isTrash ? (
          <Trash2 className="mb-3 h-10 w-10 text-zinc-600" aria-hidden="true" />
        ) : (
          <ImageIcon className="mb-3 h-10 w-10 text-zinc-600" aria-hidden="true" />
        )}
        <h2 className="text-base font-semibold text-zinc-200">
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
              : 'Upload your first photo above to generate fast thumbnails and store originals securely.'}
        </p>
        {hasActiveFilters && onClearFilters ? (
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-4 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            Clear Filters
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {photos.map((photo) => {
        const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
        const isSelected = selectionMode && selectedPhotoIds.includes(photo.id);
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
            className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-zinc-900 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              isSelected
                ? 'border-sky-400 ring-2 ring-sky-500/40'
                : 'border-zinc-800 hover:border-sky-500/60'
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
                <div className="flex h-full w-full items-center justify-center text-zinc-600">
                  <ImageIcon className="h-8 w-8" aria-hidden="true" />
                </div>
              )}
              {selectionMode ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full border text-xs transition ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500 text-zinc-950'
                      : 'border-zinc-500/80 bg-zinc-950/80 text-transparent'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
              ) : null}
              {photo.isTrashed ? (
                <span className="absolute top-2 left-2 rounded-full bg-zinc-950/85 px-2 py-0.5 text-[11px] font-medium text-amber-300 backdrop-blur-xs">
                  {formatTrashDaysRemaining(photo.trashedAt)}
                </span>
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
              <span className="truncate font-medium text-zinc-200">{photo.filename}</span>
              <span className="shrink-0 tabular-nums text-zinc-400">
                {formatBytes(photo.sizeBytes)}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
