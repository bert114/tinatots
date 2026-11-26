import { UserButton, useAuth } from '@clerk/react';
import { TRASH_RETENTION_DAYS } from '@photostudio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Images, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { DEFAULT_PHOTO_FILTERS, hasActivePhotoFilters } from '../../lib/format';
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
  const [filters, setFilters] = useState(DEFAULT_PHOTO_FILTERS);

  const isTrashView = activeView === 'trash';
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
    enabled: Boolean(userId),
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: (photoId) => api.photos.softDelete(photoId),
    onSuccess: async () => {
      setSelectedPhoto(null);
      await queryClient.invalidateQueries({ queryKey: ['photos'] });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (photoId) => api.photos.restore(photoId),
    onSuccess: async () => {
      setSelectedPhoto(null);
      await queryClient.invalidateQueries({ queryKey: ['photos'] });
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
      await queryClient.invalidateQueries({ queryKey: ['photos'] });
    },
  });

  function resetLightboxState() {
    deleteMutation.reset();
    restoreMutation.reset();
    permanentDeleteMutation.reset();
    updateMetadataMutation.reset();
    setSelectedPhoto(null);
  }

  function handleSelectView(nextView) {
    if (nextView === activeView) {
      return;
    }
    resetLightboxState();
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
        ) : (
          <UploadDropzone />
        )}

        <section aria-label={isTrashView ? 'Trash gallery' : 'Photo gallery'} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold tracking-wide text-zinc-300 uppercase">
              {isTrashView ? 'Trash' : 'Your Photos'} ({photosQuery.data?.total ?? 0})
            </h2>

            <div
              role="tablist"
              aria-label="Gallery view"
              className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isTrashView}
                onClick={() => handleSelectView('library')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  !isTrashView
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
                aria-selected={isTrashView}
                onClick={() => handleSelectView('trash')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  isTrashView
                    ? 'bg-zinc-800 text-white shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Trash</span>
              </button>
            </div>
          </div>

          <PhotoFilterBar
            filters={filters}
            onChange={setFilters}
            onClear={() => setFilters(DEFAULT_PHOTO_FILTERS)}
          />

          <PhotoGrid
            photos={photosQuery.data?.photos ?? []}
            isLoading={photosQuery.isLoading}
            error={photosQuery.error}
            onSelectPhoto={setSelectedPhoto}
            mode={activeView}
            hasActiveFilters={isFiltered}
            onClearFilters={() => setFilters(DEFAULT_PHOTO_FILTERS)}
          />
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
      />
    </div>
  );
}
