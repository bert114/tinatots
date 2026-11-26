import { UserButton, useAuth } from '@clerk/react';
import { MAX_BATCH_FILES, TRASH_RETENTION_DAYS } from '@photostudio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Download, FolderHeart, Images, Trash2, Camera } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { triggerBlobDownload } from '../../lib/download';
import { DEFAULT_PHOTO_FILTERS, hasActivePhotoFilters } from '../../lib/format';
import { resolvePhotoExportFilename, sharePhotoBlob } from '../../lib/web-share';
import { AlbumsView } from '../albums/AlbumsView';
import { PhotoBoothView } from '../booth/PhotoBoothView';
import { StudioEditorModal } from '../editor/StudioEditorModal';
import { PhotoFilterBar } from '../gallery/PhotoFilterBar';
import { PhotoGrid } from '../gallery/PhotoGrid';
import { PhotoLightbox } from '../gallery/PhotoLightbox';
import { QuotaBadge } from '../gallery/QuotaBadge';
import { UploadDropzone } from '../gallery/UploadDropzone';

export function HomePage({ user = null, isMeLoading = false, isMeError = false }) {
  const { userId } = useAuth();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [activeView, setActiveView] = useState('library');
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [editingPhoto, setEditingPhoto] = useState(null);
  const [filters, setFilters] = useState(DEFAULT_PHOTO_FILTERS);

  const isTrashView = activeView === 'trash';
  const isAlbumsView = activeView === 'albums';
  const isBoothView = activeView === 'booth';
  const isFiltered = hasActivePhotoFilters(filters);

  const queryParams = useMemo(() => {
    const params = { trashed: isTrashView };
    const trimmedQ = filters.q.trim();
    if (trimmedQ) {
      params.q = trimmedQ;
    }
    if (filters.dateMode && filters.dateMode !== 'uploaded') {
      params.dateMode = filters.dateMode;
    }
    if (filters.from) {
      params.from = `${filters.from}T00:00:00.000Z`;
    }
    if (filters.to) {
      params.to = `${filters.to}T23:59:59.999Z`;
    }
    if (filters.format) {
      params.format = filters.format;
    }
    if (filters.sizeBucket) {
      params.sizeBucket = filters.sizeBucket;
    }
    if (filters.orientation) {
      params.orientation = filters.orientation;
    }
    return params;
  }, [isTrashView, filters]);

  const photosQuery = useQuery({
    queryKey: ['photos', userId, activeView, queryParams],
    queryFn: () => api.photos.list(queryParams),
    enabled: Boolean(userId && !isAlbumsView && !isBoothView),
    retry: false,
  });

  const albumsQuery = useQuery({
    queryKey: ['albums', userId],
    queryFn: () => api.albums.list(),
    enabled: Boolean(userId),
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: (photoId) => api.photos.softDelete(photoId),
    onSuccess: async () => {
      setSelectedPhoto(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (photoId) => api.photos.restore(photoId),
    onSuccess: async () => {
      setSelectedPhoto(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: (photoId) => api.photos.permanentDelete(photoId),
    onSuccess: async (data) => {
      setSelectedPhoto(null);
      if (data?.user) {
        queryClient.setQueryData(['auth', 'me', userId], data.user);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });

  const updateMetadataMutation = useMutation({
    mutationFn: ({ photoId, patch }) => api.photos.updateMetadata(photoId, patch),
    onSuccess: async (data) => {
      if (data?.photo) {
        setSelectedPhoto(data.photo);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const addToAlbumMutation = useMutation({
    mutationFn: ({ albumId, photoId }) => api.albums.addPhotos(albumId, [photoId]),
    onSuccess: async (data) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, data?.album?.id] }),
      ]);
    },
  });

  const downloadMutation = useMutation({
    mutationFn: ({ photo, options }) => api.photos.downloadBlob(photo.id, options),
    onSuccess: (blob, { photo, options }) => {
      triggerBlobDownload(blob, resolvePhotoExportFilename(photo, blob, options));
    },
  });

  const shareMutation = useMutation({
    mutationFn: async ({ photo, options }) => {
      const blob = await api.photos.downloadBlob(photo.id, options);
      const filename = resolvePhotoExportFilename(photo, blob, options);
      return sharePhotoBlob({ blob, filename, title: photo.filename });
    },
  });

  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState([]);
  const [batchStripExif, setBatchStripExif] = useState(true);

  const batchDownloadZipMutation = useMutation({
    mutationFn: ({ photoIds, stripExif }) =>
      api.exports.downloadZip({ photoIds, stripExif }),
    onSuccess: (blob) => {
      triggerBlobDownload(blob, 'photostudio-export.zip');
    },
  });

  function togglePhotoSelection(photoId) {
    setSelectedPhotoIds((prev) => {
      if (prev.includes(photoId)) {
        return prev.filter((id) => id !== photoId);
      }
      if (prev.length >= MAX_BATCH_FILES) {
        return prev;
      }
      return [...prev, photoId];
    });
  }

  function resetLightboxState() {
    deleteMutation.reset();
    restoreMutation.reset();
    permanentDeleteMutation.reset();
    updateMetadataMutation.reset();
    addToAlbumMutation.reset();
    downloadMutation.reset();
    shareMutation.reset();
    setSelectedPhoto(null);
  }

  function handleSelectView(nextView) {
    if (nextView === activeView) {
      return;
    }
    resetLightboxState();
    setIsSelecting(false);
    setSelectedPhotoIds([]);
    batchDownloadZipMutation.reset();
    setActiveView(nextView);
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Welcome to PhotoStudio
          </h1>

          <div className="flex items-center gap-3 sm:gap-4">
            <QuotaBadge user={user} isLoading={isMeLoading} isError={isMeError} />
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {isTrashView ? (
          <div
            role="note"
            className="flex items-start gap-3 rounded-2xl border border-amber-900/50 bg-amber-950/25 px-4 py-3 text-xs text-amber-200"
          >
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <p>
              Photos in Trash remain recoverable for {TRASH_RETENTION_DAYS} days and count toward
              your 5 GB storage quota until permanently deleted.
            </p>
          </div>
        ) : isBoothView ? null : (
          <UploadDropzone />
        )}

        <section
          aria-label={
            isBoothView
              ? 'Photo Booth'
              : isAlbumsView
                ? 'Albums'
                : isTrashView
                  ? 'Trash gallery'
                  : 'Photo gallery'
          }
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold tracking-wide text-zinc-300 uppercase">
              {isBoothView
                ? 'Live Photo Booth'
                : isAlbumsView
                  ? `Albums (${albumsQuery.data?.albums?.length ?? 0})`
                  : `${isTrashView ? 'Trash' : 'Your Photos'} (${photosQuery.data?.total ?? 0})`}
            </h2>

            <div
              role="tablist"
              aria-label="Gallery view"
              className="inline-flex flex-wrap rounded-xl border border-zinc-800 bg-zinc-900 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'library'}
                onClick={() => handleSelectView('library')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeView === 'library'
                    ? 'bg-zinc-800 text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Images className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Library</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isAlbumsView}
                onClick={() => handleSelectView('albums')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  isAlbumsView
                    ? 'bg-zinc-800 text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <FolderHeart className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Albums</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isBoothView}
                onClick={() => handleSelectView('booth')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  isBoothView
                    ? 'bg-zinc-800 text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Photo Booth</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isTrashView}
                onClick={() => handleSelectView('trash')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${isTrashView
                  ? 'bg-zinc-800 text-white shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200'
                  }`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Trash</span>
              </button>
            </div>
          </div>

          {isBoothView ? (
            <PhotoBoothView albums={albumsQuery.data?.albums ?? []} />
          ) : isAlbumsView ? (
            <AlbumsView onSelectPhoto={setSelectedPhoto} />
          ) : (
            <>
              <PhotoFilterBar
                filters={filters}
                onChange={setFilters}
                onClear={() => setFilters(DEFAULT_PHOTO_FILTERS)}
              />

              {!isTrashView && (photosQuery.data?.photos?.length ?? 0) > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSelecting((prev) => {
                          if (prev) {
                            setSelectedPhotoIds([]);
                            batchDownloadZipMutation.reset();
                          }
                          return !prev;
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition ${
                        isSelecting
                          ? 'border-sky-500/70 bg-sky-950/60 text-sky-200'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                      }`}
                    >
                      <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isSelecting ? 'Done Selecting' : 'Select Multiple'}</span>
                    </button>

                    {isSelecting ? (
                      <span className="text-zinc-400">
                        {selectedPhotoIds.length} / {MAX_BATCH_FILES} selected
                      </span>
                    ) : null}
                  </div>

                  {isSelecting ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-300">
                        <input
                          type="checkbox"
                          aria-label="Strip GPS/EXIF"
                          checked={batchStripExif}
                          onChange={(event) => setBatchStripExif(event.target.checked)}
                          disabled={batchDownloadZipMutation.isPending}
                          className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950 text-sky-500 focus:ring-sky-500"
                        />
                        <span>Strip GPS/EXIF</span>
                      </label>

                      <button
                        type="button"
                        disabled={
                          selectedPhotoIds.length === 0 || batchDownloadZipMutation.isPending
                        }
                        onClick={() =>
                          batchDownloadZipMutation.mutate({
                            photoIds: selectedPhotoIds,
                            stripExif: batchStripExif,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/70 bg-emerald-950/60 px-3 py-1 font-medium text-emerald-200 transition hover:bg-emerald-900/70 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{batchDownloadZipMutation.isPending ? 'Zipping…' : 'Download ZIP'}</span>
                      </button>

                      {selectedPhotoIds.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setSelectedPhotoIds([])}
                          className="rounded-lg border border-zinc-700 px-2.5 py-1 text-zinc-300 transition hover:bg-zinc-800"
                        >
                          Clear
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {batchDownloadZipMutation.error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-900/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
                >
                  {batchDownloadZipMutation.error.message || 'Unable to export selected ZIP'}
                </div>
              ) : null}

              <PhotoGrid
                photos={photosQuery.data?.photos ?? []}
                isLoading={photosQuery.isLoading}
                error={photosQuery.error}
                onSelectPhoto={setSelectedPhoto}
                mode={activeView}
                hasActiveFilters={isFiltered}
                onClearFilters={() => setFilters(DEFAULT_PHOTO_FILTERS)}
                selectionMode={!isTrashView && isSelecting}
                selectedPhotoIds={selectedPhotoIds}
                onToggleSelectPhoto={togglePhotoSelection}
              />
            </>
          )}
        </section>
      </main>

      <PhotoLightbox
        key={selectedPhoto?.id ?? 'closed'}
        photo={selectedPhoto}
        isDeleting={deleteMutation.isPending}
        deleteError={deleteMutation.error}
        onClose={resetLightboxState}
        onDelete={(photo) => deleteMutation.mutate(photo.id)}
        isRestoring={restoreMutation.isPending}
        restoreError={restoreMutation.error}
        onRestore={(photo) => restoreMutation.mutate(photo.id)}
        isPermanentDeleting={permanentDeleteMutation.isPending}
        permanentDeleteError={permanentDeleteMutation.error}
        onPermanentDelete={(photo) => permanentDeleteMutation.mutate(photo.id)}
        isUpdating={updateMetadataMutation.isPending}
        updateError={updateMetadataMutation.error}
        onUpdateMetadata={(photoId, patch) => updateMetadataMutation.mutate({ photoId, patch })}
        albums={albumsQuery.data?.albums ?? []}
        isAddingToAlbum={addToAlbumMutation.isPending}
        addToAlbumStatus={
          addToAlbumMutation.isSuccess
            ? `Added to "${addToAlbumMutation.data?.album?.title ?? 'album'}"`
            : null
        }
        onAddToAlbum={(albumId, photoId) => addToAlbumMutation.mutate({ albumId, photoId })}
        isDownloading={downloadMutation.isPending}
        downloadError={downloadMutation.error}
        onDownload={(photo, options) => downloadMutation.mutate({ photo, options })}
        isSharing={shareMutation.isPending}
        shareError={shareMutation.error}
        shareStatus={shareMutation.data?.message ?? null}
        onShare={(photo, options) => shareMutation.mutate({ photo, options })}
        onOpenEditor={(photo) => {
          resetLightboxState();
          setEditingPhoto(photo);
        }}
      />

      <StudioEditorModal
        key={editingPhoto?.id ?? 'editor-closed'}
        photo={editingPhoto}
        onClose={() => setEditingPhoto(null)}
        onPhotoUpdated={(updated) => setEditingPhoto(updated)}
      />
    </div>
  );
}
