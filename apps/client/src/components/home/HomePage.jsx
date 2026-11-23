import { UserButton, useAuth } from '@clerk/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useApiClient } from '../../lib/api';
import { PhotoGrid } from '../gallery/PhotoGrid';
import { PhotoLightbox } from '../gallery/PhotoLightbox';
import { QuotaBadge } from '../gallery/QuotaBadge';
import { UploadDropzone } from '../gallery/UploadDropzone';

export function HomePage({ user = null, isMeLoading = false, isMeError = false }) {
  const { userId } = useAuth();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  const photosQuery = useQuery({
    queryKey: ['photos', userId],
    queryFn: () => api.photos.list(),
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
        <UploadDropzone />

        <section aria-label="Photo gallery" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-wide text-zinc-300 uppercase">
              Your Photos ({photosQuery.data?.total ?? 0})
            </h2>
          </div>

          <PhotoGrid
            photos={photosQuery.data?.photos ?? []}
            isLoading={photosQuery.isLoading}
            error={photosQuery.error}
            onSelectPhoto={setSelectedPhoto}
          />
        </section>
      </main>

      <PhotoLightbox
        key={selectedPhoto?.id ?? 'closed'}
        photo={selectedPhoto}
        isDeleting={deleteMutation.isPending}
        deleteError={deleteMutation.error}
        onClose={() => {
          deleteMutation.reset();
          setSelectedPhoto(null);
        }}
        onDelete={(photo) => deleteMutation.mutate(photo.id)}
      />
    </div>
  );
}
