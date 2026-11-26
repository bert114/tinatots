import { Download, Info, RotateCcw, Save, Share2, Sliders, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import {
  formatAspectRatio,
  formatBytes,
  formatShortDate,
  formatTrashDaysRemaining,
} from '../../lib/format';

function parseTagsInput(rawValue) {
  const seen = new Set();
  const tags = [];
  for (const part of String(rawValue ?? '').split(',')) {
    const cleaned = part.trim();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      tags.push(cleaned);
    }
  }
  return tags.slice(0, 20);
}

function toDateInputValue(isoValue) {
  if (!isoValue) {
    return '';
  }
  const match = String(isoValue).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function MetadataEditForm({ photo, isUpdating, updateError, onUpdateMetadata }) {
  const filenameId = useId();
  const captionId = useId();
  const tagsId = useId();
  const capturedDateId = useId();

  const [filename, setFilename] = useState(photo.filename ?? '');
  const [caption, setCaption] = useState(photo.caption ?? '');
  const [tagsInput, setTagsInput] = useState((photo.tags ?? []).join(', '));
  const [capturedDate, setCapturedDate] = useState(toDateInputValue(photo.capturedAt));

  function handleSubmit(event) {
    event.preventDefault();
    const trimmedName = filename.trim();
    if (!trimmedName || isUpdating) {
      return;
    }

    onUpdateMetadata?.(photo.id, {
      filename: trimmedName,
      caption: caption.trim() || null,
      tags: parseTagsInput(tagsInput),
      capturedAt: capturedDate ? new Date(`${capturedDate}T00:00:00.000Z`).toISOString() : null,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 border-t border-zinc-800 pt-3">
      <h3 className="text-xs font-semibold tracking-wide text-zinc-300 uppercase">Edit Details</h3>

      {updateError ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-900/60 bg-rose-950/50 px-2.5 py-1.5 text-xs text-rose-200"
        >
          {updateError.message || 'Unable to save details'}
        </div>
      ) : null}

      <div className="space-y-1">
        <label htmlFor={filenameId} className="block text-[11px] font-medium text-zinc-400">
          Filename
        </label>
        <input
          id={filenameId}
          type="text"
          value={filename}
          maxLength={255}
          required
          onChange={(event) => setFilename(event.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={captionId} className="block text-[11px] font-medium text-zinc-400">
          Caption
        </label>
        <textarea
          id={captionId}
          rows={2}
          maxLength={500}
          value={caption}
          placeholder="Add a note or story..."
          onChange={(event) => setCaption(event.target.value)}
          className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500 focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={tagsId} className="block text-[11px] font-medium text-zinc-400">
          Tags (comma-separated)
        </label>
        <input
          id={tagsId}
          type="text"
          value={tagsInput}
          placeholder="e.g. travel, beach, sunset"
          onChange={(event) => setTagsInput(event.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500 focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={capturedDateId} className="block text-[11px] font-medium text-zinc-400">
          Capture Date
        </label>
        <input
          id={capturedDateId}
          type="date"
          value={capturedDate}
          onChange={(event) => setCapturedDate(event.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={isUpdating || !filename.trim()}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Save className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isUpdating ? 'Saving...' : 'Save Details'}</span>
      </button>
    </form>
  );
}

export function PhotoLightbox({
  photo,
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
  onUpdateMetadata,
  albums = [],
  isAddingToAlbum = false,
  addToAlbumStatus = null,
  onAddToAlbum,
  onOpenEditor,
  isDownloading = false,
  downloadError = null,
  onDownload,
  isSharing = false,
  shareError = null,
  shareStatus = null,
  onShare,
}) {
  const albumSelectId = useId();
  const [fallbackToThumb, setFallbackToThumb] = useState(false);
  const [confirmPermanentDelete, setConfirmPermanentDelete] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [selectedAlbumId, setSelectedAlbumId] = useState('');
  const hasEditedVersion = Boolean(photo?.editedBytes > 0);
  const [stripExif, setStripExif] = useState(true);
  const [downloadVersion, setDownloadVersion] = useState(() =>
    photo?.editedBytes > 0 ? 'edited' : 'original'
  );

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
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-zinc-100">{photo.filename}</h2>
            <p className="text-xs text-zinc-400">
              {photo.width} × {photo.height} px · {formatBytes(photo.sizeBytes)} · {photo.mimeType}
              {photo.isTrashed ? ` · ${formatTrashDaysRemaining(photo.trashedAt)}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {!photo.isTrashed && (onDownload || onShare) ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 px-2.5 py-1">
                {hasEditedVersion ? (
                  <select
                    aria-label="Download version"
                    value={downloadVersion}
                    onChange={(event) => setDownloadVersion(event.target.value)}
                    disabled={isDownloading || isSharing}
                    className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 focus:border-sky-500 focus:outline-hidden"
                  >
                    <option value="edited">Edited</option>
                    <option value="original">Original</option>
                  </select>
                ) : null}

                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    aria-label="Strip GPS/EXIF"
                    checked={stripExif}
                    onChange={(event) => setStripExif(event.target.checked)}
                    disabled={isDownloading || isSharing}
                    className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950 text-sky-500 focus:ring-sky-500"
                  />
                  <span>Strip GPS/EXIF</span>
                </label>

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
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700/70 bg-emerald-950/60 px-2.5 py-1 text-xs font-medium text-emerald-200 transition hover:bg-emerald-900/70 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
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
                    className="inline-flex items-center gap-1.5 rounded-md border border-indigo-700/70 bg-indigo-950/60 px-2.5 py-1 text-xs font-medium text-indigo-200 transition hover:bg-indigo-900/70 disabled:opacity-50"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isSharing ? 'Sharing…' : 'Share'}</span>
                  </button>
                ) : null}
              </div>
            ) : null}

            {!photo.isTrashed && onOpenEditor ? (
              <button
                type="button"
                onClick={() => onOpenEditor(photo)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-700/70 bg-sky-950/60 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-900/70"
              >
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open in Studio</span>
              </button>
            ) : null}

            <button
              type="button"
              aria-expanded={showInfo}
              onClick={() => setShowInfo((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                showInfo
                  ? 'border-sky-500/70 bg-sky-950/60 text-sky-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Info</span>
            </button>

            {photo.isTrashed ? (
              <>
                <button
                  type="button"
                  disabled={isRestoring || isPermanentDeleting}
                  onClick={() => onRestore?.(photo)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-800/70 bg-sky-950/60 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-900/70 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isRestoring ? 'Restoring...' : 'Restore'}</span>
                </button>
                {confirmPermanentDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isPermanentDeleting || isRestoring}
                      onClick={() => onPermanentDelete?.(photo)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isPermanentDeleting ? 'Deleting...' : 'Delete Forever'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPermanentDeleting}
                      onClick={() => setConfirmPermanentDelete(false)}
                      className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isRestoring || isPermanentDeleting}
                    onClick={() => setConfirmPermanentDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-800/70 bg-rose-950/60 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-900/70 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete Permanently</span>
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => onDelete(photo)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-800/70 bg-rose-950/60 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-900/70 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isDeleting ? 'Moving...' : 'Move to Trash'}</span>
              </button>
            )}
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

        {deleteError || restoreError || permanentDeleteError || downloadError || shareError ? (
          <div
            role="alert"
            className="border-b border-rose-900/60 bg-rose-950/50 px-4 py-2 text-xs text-rose-200"
          >
            {permanentDeleteError?.message ||
              restoreError?.message ||
              deleteError?.message ||
              downloadError?.message ||
              shareError?.message ||
              'Unable to update photo'}
          </div>
        ) : null}

        {shareStatus ? (
          <div
            role="status"
            className="border-b border-emerald-900/60 bg-emerald-950/40 px-4 py-2 text-xs text-emerald-200"
          >
            {shareStatus}
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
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

          {showInfo ? (
            <aside
              aria-label="Photo info and details"
              className="w-full shrink-0 space-y-4 overflow-y-auto border-t border-zinc-800 bg-zinc-950/95 p-4 lg:w-80 lg:border-t-0 lg:border-l"
            >
              <div className="space-y-2">
                <h3 className="text-xs font-semibold tracking-wide text-zinc-300 uppercase">
                  File Info
                </h3>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                  <dt className="text-zinc-400">Dimensions</dt>
                  <dd className="text-right font-medium text-zinc-200">
                    {photo.width} × {photo.height} px
                  </dd>
                  <dt className="text-zinc-400">Aspect Ratio</dt>
                  <dd className="text-right font-medium text-zinc-200">
                    {formatAspectRatio(photo.width, photo.height)}
                  </dd>
                  <dt className="text-zinc-400">File Size</dt>
                  <dd className="text-right font-medium text-zinc-200">
                    {formatBytes(photo.sizeBytes)}
                  </dd>
                  <dt className="text-zinc-400">Format</dt>
                  <dd className="text-right font-medium text-zinc-200">{photo.mimeType}</dd>
                  <dt className="text-zinc-400">Captured</dt>
                  <dd className="text-right font-medium text-zinc-200">
                    {formatShortDate(photo.capturedAt)}
                  </dd>
                  <dt className="text-zinc-400">Uploaded</dt>
                  <dd className="text-right font-medium text-zinc-200">
                    {formatShortDate(photo.createdAt)}
                  </dd>
                </dl>
              </div>

              {!photo.isTrashed ? (
                <>
                  {albums.length > 0 ? (
                    <div className="space-y-2 border-t border-zinc-800 pt-3">
                      <label
                        htmlFor={albumSelectId}
                        className="block text-xs font-semibold tracking-wide text-zinc-300 uppercase"
                      >
                        Add to Album
                      </label>
                      <div className="flex gap-2">
                        <select
                          id={albumSelectId}
                          aria-label="Select album"
                          value={selectedAlbumId || albums[0]?.id || ''}
                          onChange={(event) => setSelectedAlbumId(event.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
                        >
                          {albums.map((album) => (
                            <option key={album.id} value={album.id}>
                              {album.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isAddingToAlbum}
                          onClick={() => {
                            const targetId = selectedAlbumId || albums[0]?.id;
                            if (targetId) {
                              onAddToAlbum?.(targetId, photo.id);
                            }
                          }}
                          className="shrink-0 rounded-lg border border-sky-700/70 bg-sky-950/60 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-900/70 disabled:opacity-60"
                        >
                          {isAddingToAlbum ? 'Adding...' : 'Add'}
                        </button>
                      </div>
                      {addToAlbumStatus ? (
                        <p className="text-[11px] text-emerald-400">{addToAlbumStatus}</p>
                      ) : null}
                    </div>
                  ) : null}

                  <MetadataEditForm
                    key={`${photo.id}-${photo.updatedAt ?? ''}`}
                    photo={photo}
                    isUpdating={isUpdating}
                    updateError={updateError}
                    onUpdateMetadata={onUpdateMetadata}
                  />
                </>
              ) : (
                <p className="border-t border-zinc-800 pt-3 text-xs text-zinc-400">
                  Restore this photo from Trash to edit its filename, caption, or tags.
                </p>
              )}
            </aside>
          ) : null}
        </div>
      </div>
    </div>
  );
}
