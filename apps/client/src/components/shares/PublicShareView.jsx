import { changeSurface } from '../../lib/surface-motion';
import { SHARE_PIN_MAX_LENGTH, SHARE_PIN_MIN_LENGTH } from '@photostudio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Clock,
  Download,
  Eye,
  FolderOpen,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { PageLink as Link } from '../PageLink';
import { createApiClient, createPhotoStudioApi } from '../../lib/api';
import { formatCalendarDate, formatShortDate } from '../../lib/format';
import { MeterCapybaraCamera } from '../landing/StorybookIllustrations';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

function resolveUnlockErrorMessage(error) {
  if (!error) {
    return null;
  }
  if (error.status === 401 || error.code === 'INVALID_PIN') {
    return 'Incorrect PIN. Please try again.';
  }
  if (error.status === 429 || error.code === 'TOO_MANY_ATTEMPTS') {
    return (
      error.message ||
      'Too many incorrect PIN attempts. Please wait a few minutes before trying again.'
    );
  }
  return error.message || 'Unable to unlock this share link.';
}

function resolveUnavailableCopy(error) {
  if (error?.status === 410 || error?.code === 'SHARE_LINK_REVOKED' || error?.code === 'SHARE_LINK_EXPIRED') {
    const isRevoked =
      error?.code === 'SHARE_LINK_REVOKED' ||
      String(error?.message || '').toLowerCase().includes('revoked');
    return {
      title: isRevoked ? 'This share link was revoked' : 'This share link has expired',
      detail: isRevoked
        ? 'The owner turned off access to this shared link.'
        : 'This shared link is past its expiration time and is no longer active.',
      canRetry: false,
    };
  }
  if (
    error?.status === 404 ||
    error?.code === 'SHARE_LINK_NOT_FOUND' ||
    error?.code === 'SHARE_TARGET_UNAVAILABLE'
  ) {
    return {
      title: 'Share link not found',
      detail: 'This link may be misspelled, removed, or no longer available.',
      canRetry: false,
    };
  }
  return {
    title: 'Unable to load shared view',
    detail: error?.message || 'Something went wrong while loading this shared link.',
    canRetry: true,
  };
}

/** Public `/s/:token` viewer supporting optional PIN unlock, album grids, and EXIF-stripped proxy media. */
export function PublicShareView({ token: propToken = null, api: injectedApi = null }) {
  const params = useParams();
  const token = propToken ?? params.token ?? '';

  const api = useMemo(
    () => injectedApi ?? createPhotoStudioApi(createApiClient()),
    [injectedApi]
  );
  const queryClient = useQueryClient();

  const headingId = useId();
  const pinInputId = useId();
  const [pin, setPin] = useState('');
  const [pinValidationError, setPinValidationError] = useState(null);
  const [selectedAlbumPhotoId, setSelectedAlbumPhotoId] = useState(null);

  const shareQuery = useQuery({
    queryKey: ['shares', 'public', token],
    queryFn: () => api.shares.getPublic(token),
    enabled: Boolean(token),
    retry: false,
  });

  const unlockMutation = useMutation({
    mutationFn: (candidatePin) => api.shares.unlockPublic(token, candidatePin),
    onSuccess: (data) => {
      setPin('');
      setPinValidationError(null);
      queryClient.setQueryData(['shares', 'public', token], data);
    },
  });

  const share = shareQuery.data?.share ?? null;

  function handleUnlockSubmit(event) {
    event.preventDefault();
    const trimmed = pin.trim();
    if (trimmed.length < SHARE_PIN_MIN_LENGTH || trimmed.length > SHARE_PIN_MAX_LENGTH) {
      setPinValidationError(
        `Enter a PIN between ${SHARE_PIN_MIN_LENGTH} and ${SHARE_PIN_MAX_LENGTH} characters.`
      );
      return;
    }
    setPinValidationError(null);
    unlockMutation.mutate(trimmed);
  }

  const albumPhotos = useMemo(
    () => share?.album?.photos ?? [],
    [share?.album?.photos]
  );
  const activeAlbumPhoto = useMemo(() => {
    if (albumPhotos.length === 0) {
      return null;
    }
    if (selectedAlbumPhotoId) {
      const match = albumPhotos.find((item) => item.id === selectedAlbumPhotoId);
      if (match) {
        return match;
      }
    }
    return albumPhotos[0];
  }, [albumPhotos, selectedAlbumPhotoId]);

  const unavailable = shareQuery.error ? resolveUnavailableCopy(shareQuery.error) : null;
  const unlockErrorText = pinValidationError || resolveUnlockErrorMessage(unlockMutation.error);

  return (
    <div className="min-h-screen bg-[#FBF4EB] text-[#6B1B3D]">
      <header className="border-b-[2.5px] border-[#C43670] bg-[#FBD9E5]/85 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <Link
            to="/welcome"
            className="inline-flex items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
          >
            <MeterCapybaraCamera className="h-9 w-9 shrink-0" />
            <span className="font-display text-lg font-extrabold tracking-tight text-[#6B1B3D]">
              PhotoStudio
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            {share?.stripExif ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-[#6B1B3D]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                Location &amp; EXIF removed
              </span>
            ) : null}
            {share?.expiresAt ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1 text-[#6B1B3D]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Expires {formatShortDate(share.expiresAt)}
              </span>
            ) : null}
          </div>
        </div>
      </header>

      <main data-public-share="" aria-labelledby={headingId} className="mx-auto max-w-5xl overflow-x-clip px-4 py-8 sm:px-6">
        {!token ? (
          <section className="mx-auto max-w-lg rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] p-6 text-center shadow-[0_4px_0_#C43670]">
            <AlertCircle className="mx-auto h-9 w-9 text-[#C43670]" aria-hidden="true" />
            <h1 id={headingId} className="mt-3 font-display text-2xl font-extrabold text-[#6B1B3D]">
              Share link not found
            </h1>
            <p className="mt-2 text-sm font-semibold text-[#9B2656]">
              The share link token is missing or incomplete.
            </p>
          </section>
        ) : shareQuery.isLoading ? (
          <div
            role="status"
            aria-label="Loading shared link"
            className="mx-auto max-w-lg rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] p-6 text-center shadow-[0_4px_0_#C43670]"
          >
            <p id={headingId} className="font-display text-lg font-extrabold text-[#6B1B3D]">
              Opening shared link…
            </p>
          </div>
        ) : unavailable ? (
          <section
            role="alert"
            className="mx-auto max-w-lg rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBC2D6] p-6 text-center shadow-[0_4px_0_#C43670]"
          >
            <AlertCircle className="mx-auto h-9 w-9 text-[#C43670]" aria-hidden="true" />
            <h1 id={headingId} className="mt-3 font-display text-2xl font-extrabold text-[#6B1B3D]">
              {unavailable.title}
            </h1>
            <p className="mt-2 text-sm font-semibold text-[#6B1B3D]">{unavailable.detail}</p>
            {unavailable.canRetry ? (
              <button
                type="button"
                onClick={() => shareQuery.refetch()}
                className={`mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-5 py-2 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${PRESS_FX}`}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </button>
            ) : null}
          </section>
        ) : share && share.requiresPin && !share.unlocked ? (
          <section className="mx-auto max-w-md rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] p-6 shadow-[0_4px_0_#C43670]">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] text-[#6B1B3D]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h1 id={headingId} className="font-display text-xl font-extrabold text-[#6B1B3D]">
                  PIN protected {share.targetType === 'album' ? 'album' : 'photo'}
                </h1>
                <p className="text-xs font-semibold text-[#9B2656]">
                  Enter the share PIN to view this {share.targetType}.
                </p>
              </div>
            </div>

            <form onSubmit={handleUnlockSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor={pinInputId}
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#6B1B3D]"
                >
                  Share PIN
                </label>
                <input
                  id={pinInputId}
                  type="password"
                  autoComplete="off"
                  minLength={SHARE_PIN_MIN_LENGTH}
                  maxLength={SHARE_PIN_MAX_LENGTH}
                  value={pin}
                  onChange={(event) => {
                    setPin(event.target.value);
                    if (pinValidationError) {
                      setPinValidationError(null);
                    }
                  }}
                  placeholder="Enter PIN"
                  disabled={unlockMutation.isPending}
                  className="mt-1.5 min-h-11 w-full rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-base font-bold text-[#6B1B3D] placeholder:text-[#9B2656] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#6B1B3D]"
                />
              </div>

              {unlockErrorText ? (
                <p
                  role="alert"
                  className="rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 py-2 text-xs font-bold text-[#6B1B3D]"
                >
                  {unlockErrorText}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={unlockMutation.isPending}
                className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-5 py-2.5 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${PRESS_FX}`}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {unlockMutation.isPending ? 'Unlocking…' : 'Unlock'}
              </button>
            </form>
          </section>
        ) : share?.targetType === 'photo' && share.photo ? (
          <section className="space-y-5 rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBD9E5]/70 p-4 shadow-[0_4px_0_#C43670] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1
                  id={headingId}
                  className="truncate font-display text-xl font-extrabold text-[#6B1B3D] sm:text-2xl"
                >
                  {share.photo.filename}
                </h1>
                {share.photo.caption ? (
                  <p className="mt-1 text-sm font-semibold text-[#6B1B3D]">{share.photo.caption}</p>
                ) : null}
                {share.photo.width && share.photo.height ? (
                  <p className="mt-1 text-xs font-bold text-[#9B2656]">
                    {share.photo.width} × {share.photo.height} px
                  </p>
                ) : null}
              </div>

              {share.allowDownload && share.photo.downloadPath ? (
                <a
                  href={share.photo.downloadPath}
                  download={share.photo.filename}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-5 py-2 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${PRESS_FX}`}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download
                </a>
              ) : (
                <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D]">
                  <Eye className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  View-only link
                </span>
              )}
            </div>

            <div className="flex min-h-[280px] items-center justify-center overflow-hidden rounded-[20px] border-2 border-[#C43670] bg-[#1E1E20] p-3">
              <img
                src={share.photo.mediaPath}
                alt={share.photo.caption || share.photo.filename}
                className="max-h-[72vh] w-auto max-w-full rounded-[12px] object-contain"
              />
            </div>
          </section>
        ) : share?.targetType === 'album' && share.album ? (
          <section className="space-y-6">
            <div className="rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBD9E5]/75 p-5 shadow-[0_4px_0_#C43670]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1
                    id={headingId}
                    className="font-display text-2xl font-extrabold text-[#6B1B3D] sm:text-3xl"
                  >
                    {share.album.title}
                  </h1>
                  {share.album.description ? (
                    <p className="mt-1.5 text-sm font-semibold text-[#6B1B3D]">
                      {share.album.description}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-bold text-[#9B2656]">
                    <span>
                      {albumPhotos.length} {albumPhotos.length === 1 ? 'photo' : 'photos'}
                    </span>
                    {share.album.customDate ? (
                      <span>Event date: {formatCalendarDate(share.album.customDate)}</span>
                    ) : null}
                  </div>
                </div>

                {!share.allowDownload ? (
                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D]">
                    <Eye className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                    View-only link
                  </span>
                ) : null}
              </div>
            </div>

            {albumPhotos.length === 0 ? (
              <div className="rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] p-8 text-center">
                <FolderOpen className="mx-auto h-9 w-9 text-[#C43670]" aria-hidden="true" />
                <p className="mt-3 text-sm font-bold text-[#6B1B3D]">
                  This album has no available photos.
                </p>
              </div>
            ) : (
              <>
                {activeAlbumPhoto ? (
                  <div className="space-y-3 rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBD9E5]/60 p-4 shadow-[0_4px_0_#C43670]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-[#6B1B3D]">
                          {activeAlbumPhoto.filename}
                        </p>
                        {activeAlbumPhoto.caption ? (
                          <p className="text-xs font-semibold text-[#9B2656]">
                            {activeAlbumPhoto.caption}
                          </p>
                        ) : null}
                      </div>
                      {share.allowDownload && activeAlbumPhoto.downloadPath ? (
                        <a
                          href={activeAlbumPhoto.downloadPath}
                          download={activeAlbumPhoto.filename}
                          className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${PRESS_FX}`}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download
                        </a>
                      ) : null}
                    </div>
                    <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-[20px] border-2 border-[#C43670] bg-[#1E1E20] p-3">
                      <img
                        data-print-image=""
                        src={activeAlbumPhoto.mediaPath}
                        alt={activeAlbumPhoto.caption || activeAlbumPhoto.filename}
                        className="max-h-[60vh] w-auto max-w-full rounded-[12px] object-contain"
                      />
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {albumPhotos.map((photo) => {
                    const isSelected = activeAlbumPhoto?.id === photo.id;
                    return (
                      <article
                        key={photo.id}
                        className={`flex flex-col overflow-hidden rounded-[20px] border-2 ${
                          isSelected
                            ? 'border-[#6B1B3D] bg-[#F3CC97]/50 shadow-[0_3px_0_#6B1B3D]'
                            : 'border-[#C43670] bg-[#FBF4EB] shadow-[0_2px_0_#C43670]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (!isSelected) changeSurface('photo-swap', () => setSelectedAlbumPhotoId(photo.id), {
                              backwards: albumPhotos.indexOf(photo) < albumPhotos.indexOf(activeAlbumPhoto),
                            });
                          }}
                          aria-label={`View ${photo.filename}`}
                          className="aspect-[4/3] w-full overflow-hidden bg-[#1E1E20] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
                        >
                          <img
                            src={photo.mediaPath}
                            alt={photo.caption || photo.filename}
                            className="h-full w-full object-cover"
                          />
                        </button>
                        <div className="flex items-center justify-between gap-2 px-3 py-2">
                          <p className="min-w-0 flex-1 truncate text-xs font-bold text-[#6B1B3D]">
                            {photo.filename}
                          </p>
                          {share.allowDownload && photo.downloadPath ? (
                            <a
                              href={photo.downloadPath}
                              download={photo.filename}
                              aria-label={`Download ${photo.filename}`}
                              className={`inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#F3CC97] text-[#6B1B3D] hover:bg-[#F283AF] ${PRESS_FX}`}
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        ) : (
          <section className="mx-auto max-w-lg rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-[#C43670]" aria-hidden="true" />
            <h1 id={headingId} className="mt-3 font-display text-xl font-extrabold text-[#6B1B3D]">
              Share link unavailable
            </h1>
          </section>
        )}
      </main>
    </div>
  );
}

export default PublicShareView;
