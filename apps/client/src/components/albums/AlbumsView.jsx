import { useAuth } from '@clerk/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, Download, FolderPlus, Images, Save, Trash2, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { triggerBlobDownload } from '../../lib/download';
import { formatBytes, formatShortDate } from '../../lib/format';

function toDateInputValue(isoValue) {
  if (!isoValue) {
    return '';
  }
  const match = String(isoValue).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function AlbumSettingsForm({ album, photos, isSaving, error, onSave }) {
  const titleId = useId();
  const descId = useId();
  const dateId = useId();
  const sortId = useId();
  const coverId = useId();

  const [title, setTitle] = useState(album.title ?? '');
  const [description, setDescription] = useState(album.description ?? '');
  const [customDate, setCustomDate] = useState(toDateInputValue(album.customDate));
  const [sortPreference, setSortPreference] = useState(album.sortPreference ?? 'date_taken_desc');
  const [coverPhotoId, setCoverPhotoId] = useState(album.coverPhotoId ?? '');

  function handleSubmit(event) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || isSaving) {
      return;
    }

    onSave({
      title: trimmedTitle,
      description: description.trim() || null,
      customDate: customDate ? new Date(`${customDate}T00:00:00.000Z`).toISOString() : null,
      sortPreference,
      coverPhotoId: coverPhotoId || null,
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold tracking-wide text-zinc-300 uppercase">
          Customize Album
        </h3>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-900/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200"
        >
          {error.message || 'Unable to update album'}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <label htmlFor={titleId} className="block text-[11px] font-medium text-zinc-400">
            Album Title
          </label>
          <input
            id={titleId}
            type="text"
            value={title}
            maxLength={120}
            required
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={dateId} className="block text-[11px] font-medium text-zinc-400">
            Event Date
          </label>
          <input
            id={dateId}
            type="date"
            value={customDate}
            onChange={(event) => setCustomDate(event.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor={sortId} className="block text-[11px] font-medium text-zinc-400">
            Sort Photos By
          </label>
          <select
            id={sortId}
            value={sortPreference}
            onChange={(event) => setSortPreference(event.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
          >
            <option value="date_taken_desc">Date Taken (Newest)</option>
            <option value="date_added_desc">Date Added (Newest)</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="size_desc">File Size (Largest)</option>
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor={coverId} className="block text-[11px] font-medium text-zinc-400">
            Cover Photo
          </label>
          <select
            id={coverId}
            value={coverPhotoId}
            onChange={(event) => setCoverPhotoId(event.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
          >
            <option value="">Auto (First Photo)</option>
            {photos.map((photo) => (
              <option key={photo.id} value={photo.id}>
                {photo.filename}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <label htmlFor={descId} className="block text-[11px] font-medium text-zinc-400">
            Album Description
          </label>
          <input
            id={descId}
            type="text"
            maxLength={500}
            value={description}
            placeholder="Optional trip or event notes..."
            onChange={(event) => setDescription(event.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={isSaving || !title.trim()}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isSaving ? 'Saving...' : 'Save Album'}</span>
        </button>
      </div>
    </form>
  );
}

export function AlbumsView({ onSelectPhoto }) {
  const { userId } = useAuth();
  const api = useApiClient();
  const queryClient = useQueryClient();

  const newTitleId = useId();
  const newDescId = useId();
  const newDateId = useId();

  const [selectedAlbumId, setSelectedAlbumId] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCustomDate, setNewCustomDate] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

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
    onSuccess: async () => {
      setNewTitle('');
      setNewDescription('');
      setNewCustomDate('');
      await queryClient.invalidateQueries({ queryKey: ['albums'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ albumId, patch }) => api.albums.update(albumId, patch),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, selectedAlbumId] }),
      ]);
    },
  });

  const removePhotoMutation = useMutation({
    mutationFn: ({ albumId, photoId }) => api.albums.removePhoto(albumId, photoId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, selectedAlbumId] }),
      ]);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ albumId, mode }) => api.albums.remove(albumId, { mode }),
    onSuccess: async () => {
      setConfirmDelete(false);
      setSelectedAlbumId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
      ]);
    },
  });

  const [stripAlbumZipExif, setStripAlbumZipExif] = useState(true);
  const downloadAlbumZipMutation = useMutation({
    mutationFn: ({ albumId, stripExif }) =>
      api.exports.downloadZip({ albumId, stripExif }),
    onSuccess: (blob, { albumTitle }) => {
      const safeTitle =
        String(albumTitle || 'album')
          .replace(/[^\w.\- ()]/g, '_')
          .replace(/\s+/g, '-')
          .replace(/^[._-]+|[._-]+$/g, '')
          .slice(0, 80) || 'album';
      triggerBlobDownload(blob, `${safeTitle}.zip`);
    },
  });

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
    });
  }

  if (selectedAlbumId) {
    const album = detailQuery.data?.album;
    const photos = detailQuery.data?.photos ?? [];

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              downloadAlbumZipMutation.reset();
              setStripAlbumZipExif(true);
              setSelectedAlbumId(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Albums</span>
          </button>

          {album ? (
            <div className="flex flex-wrap items-center gap-2">
              {photos.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-1">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-1 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      aria-label="Remove location (GPS) & camera info"
                      checked={stripAlbumZipExif}
                      onChange={(event) => setStripAlbumZipExif(event.target.checked)}
                      disabled={downloadAlbumZipMutation.isPending}
                      className="h-5 w-5 rounded border-zinc-700 bg-zinc-950 text-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/70 bg-emerald-950/60 px-2.5 py-1 text-xs font-medium text-emerald-200 transition hover:bg-emerald-900/70 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {downloadAlbumZipMutation.isPending ? 'Zipping…' : 'Download All (.zip)'}
                    </span>
                  </button>
                </div>
              ) : null}

              {confirmDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate({ albumId: album.id, mode: 'album_only' })}
                    className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-zinc-800 disabled:opacity-60"
                  >
                    Delete Album Only (Keep Photos)
                  </button>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() =>
                      deleteMutation.mutate({ albumId: album.id, mode: 'with_photos_trash' })
                    }
                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60"
                  >
                    Delete Album &amp; Move Photos to Trash
                  </button>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-xl border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-800/70 bg-rose-950/60 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-900/70"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete Album</span>
                </button>
              )}
            </div>
          ) : null}
        </div>

        {downloadAlbumZipMutation.error ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-900/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
          >
            {downloadAlbumZipMutation.error.message || 'Unable to export album ZIP'}
          </div>
        ) : null}

        {detailQuery.isLoading ? (
          <div className="h-40 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/60" />
        ) : detailQuery.error ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-900/60 bg-rose-950/40 p-4 text-xs text-rose-200"
          >
            {detailQuery.error.message || 'Unable to load album details'}
          </div>
        ) : album ? (
          <>
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-white">{album.title}</h3>
              <p className="text-xs text-zinc-400">
                {album.photoCount} {album.photoCount === 1 ? 'photo' : 'photos'}
                {album.customDate ? ` · Event: ${formatShortDate(album.customDate)}` : ''}
                {album.description ? ` · ${album.description}` : ''}
              </p>
            </div>

            <AlbumSettingsForm
              key={`${album.id}-${album.updatedAt}`}
              album={album}
              photos={photos}
              isSaving={updateMutation.isPending}
              error={updateMutation.error}
              onSave={(patch) => updateMutation.mutate({ albumId: album.id, patch })}
            />

            {photos.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-12 text-center">
                <Images className="mb-2 h-9 w-9 text-zinc-600" aria-hidden="true" />
                <p className="text-sm font-medium text-zinc-200">This album has no photos yet</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Open any photo in your Library and select this album in its Info panel to add it.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {photos.map((photo) => {
                  const previewSrc = photo.thumbnailUrl ?? photo.viewUrl;
                  return (
                    <div
                      key={photo.id}
                      className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPhoto?.(photo)}
                        className="relative aspect-square w-full overflow-hidden bg-zinc-950 text-left focus-visible:outline-2 focus-visible:outline-sky-400"
                      >
                        {previewSrc ? (
                          <img
                            src={previewSrc}
                            alt={photo.filename}
                            crossOrigin="anonymous"
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                          />
                        ) : null}
                      </button>
                      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <span className="truncate font-medium text-zinc-200">{photo.filename}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${photo.filename} from album`}
                          disabled={removePhotoMutation.isPending}
                          onClick={() =>
                            removePhotoMutation.mutate({ albumId: album.id, photoId: photo.id })
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-300 transition hover:bg-zinc-800"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                      <span className="sr-only">{formatBytes(photo.sizeBytes)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : null}
      </div>
    );
  }

  const albums = albumsQuery.data?.albums ?? [];

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleCreateAlbum}
        aria-label="Create album"
        className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4"
      >
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
          <FolderPlus className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <span>New Album</span>
        </div>

        {createMutation.error ? (
          <div
            role="alert"
            className="rounded-lg border border-rose-900/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200"
          >
            {createMutation.error.message || 'Unable to create album'}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor={newTitleId} className="block text-[11px] font-medium text-zinc-400">
              Album Name
            </label>
            <input
              id={newTitleId}
              type="text"
              required
              maxLength={120}
              value={newTitle}
              placeholder="e.g. Palawan Trip"
              onChange={(event) => setNewTitle(event.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={newDescId} className="block text-[11px] font-medium text-zinc-400">
              Description (optional)
            </label>
            <input
              id={newDescId}
              type="text"
              maxLength={500}
              value={newDescription}
              placeholder="Notes or location..."
              onChange={(event) => setNewDescription(event.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={newDateId} className="block text-[11px] font-medium text-zinc-400">
              Event Date (optional)
            </label>
            <div className="flex gap-2">
              <input
                id={newDateId}
                type="date"
                value={newCustomDate}
                onChange={(event) => setNewCustomDate(event.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={createMutation.isPending || !newTitle.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:opacity-60"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{createMutation.isPending ? 'Creating...' : 'Create Album'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {albumsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900"
            />
          ))}
        </div>
      ) : albumsQuery.error ? (
        <div
          role="status"
          className="rounded-2xl border border-amber-900/50 bg-amber-950/30 p-4 text-xs text-amber-200"
        >
          {albumsQuery.error.message || 'Unable to load albums'}
        </div>
      ) : albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-12 text-center">
          <Images className="mb-3 h-10 w-10 text-zinc-600" aria-hidden="true" />
          <h3 className="text-base font-semibold text-zinc-200">No albums yet</h3>
          <p className="mt-1 max-w-sm text-xs text-zinc-400">
            Create an album above to group photos by trip, event, or custom date.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {albums.map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => setSelectedAlbumId(album.id)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 text-left transition hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
                {album.coverThumbnailUrl ? (
                  <img
                    src={album.coverThumbnailUrl}
                    alt={album.title}
                    crossOrigin="anonymous"
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-zinc-700">
                    <Images className="h-9 w-9" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-100">{album.title}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{formatShortDate(album.customDate ?? album.createdAt)}</span>
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                  {album.photoCount} {album.photoCount === 1 ? 'photo' : 'photos'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
