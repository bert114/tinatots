import { Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatBytes } from '../../lib/format';

export function PhotoLightbox({ photo, isDeleting, deleteError, onClose, onDelete }) {
  const [fallbackToThumb, setFallbackToThumb] = useState(false);

  useEffect(() => {
    if (!photo) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [photo, onClose]);

  if (!photo) {
    return null;
  }

  const imageSrc =
    fallbackToThumb || !photo.viewUrl ? photo.thumbnailUrl : photo.viewUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.filename}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-zinc-100">{photo.filename}</h2>
            <p className="text-xs text-zinc-400">
              {photo.width} × {photo.height} px · {formatBytes(photo.sizeBytes)} · {photo.mimeType}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => onDelete(photo)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-800/70 bg-rose-950/60 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-900/70 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isDeleting ? 'Moving...' : 'Move to Trash'}</span>
            </button>
            <button
              type="button"
              aria-label="Close preview"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {deleteError ? (
          <div
            role="alert"
            className="border-b border-rose-900/60 bg-rose-950/50 px-4 py-2 text-xs text-rose-200"
          >
            {deleteError.message || 'Unable to move photo to Trash'}
          </div>
        ) : null}

        <div className="flex min-h-[240px] flex-1 items-center justify-center overflow-auto bg-zinc-950 p-4">
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={photo.filename}
              crossOrigin="anonymous"
              onError={() => {
                if (!fallbackToThumb && photo.thumbnailUrl) {
                  setFallbackToThumb(true);
                }
              }}
              className="max-h-[70vh] w-auto rounded-lg object-contain"
            />
          ) : (
            <p className="text-sm text-zinc-400">Preview unavailable</p>
          )}
        </div>
      </div>
    </div>
  );
}
