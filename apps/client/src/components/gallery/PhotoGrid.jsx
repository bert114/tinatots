import { Image as ImageIcon } from 'lucide-react';
import { formatBytes } from '../../lib/format';

export function PhotoGrid({ photos, isLoading, error, onSelectPhoto }) {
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
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-14 text-center">
        <ImageIcon className="mb-3 h-10 w-10 text-zinc-600" aria-hidden="true" />
        <h2 className="text-base font-semibold text-zinc-200">Your gallery is empty</h2>
        <p className="mt-1 max-w-sm text-xs text-zinc-400">
          Upload your first photo above to generate fast thumbnails and store originals securely.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {photos.map((photo) => {
        const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
        return (
          <button
            key={photo.id}
            type="button"
            onClick={() => onSelectPhoto(photo)}
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 text-left transition hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <div className="aspect-square w-full overflow-hidden bg-zinc-950">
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
