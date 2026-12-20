import { useAuth } from '@clerk/react';
import { TOGETHER_MAX_DISPLAY_NAME_LENGTH } from '@photostudio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CameraOff,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  MicOff,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { PageLink as Link } from '../PageLink';
import { createApiClient, createPhotoStudioApi } from '../../lib/api';
import { triggerBlobDownload } from '../../lib/download';
import { exportTogetherResultToBlob } from '../../lib/together-scene';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TogetherHostLobby } from './TogetherHostLobby';
import { TogetherRoomStage } from './TogetherStagePanel';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

const CLOSED_TITLES = {
  declined: 'Entry request declined',
  cancelled: 'Invitation no longer active',
  ended: 'Together Booth room ended',
  consumed: 'Room already full',
  expired: 'Invitation expired',
  revoked: 'Invitation revoked',
};

export function TogetherGuestView({ token: propToken, ...props }) {
  const params = useParams();
  const token = propToken ?? params.token ?? '';
  return <TogetherGuestSession key={token} token={token} {...props} />;
}

function TogetherGuestSession({
  token,
  api: injectedApi = null,
  pollIntervalMs = 2000,
  canSaveToLibrary: propCanSaveToLibrary = null,
}) {
  const { isSignedIn = false, getToken, userId } = useAuth();
  const navigate = useNavigate();

  const api = useMemo(
    () =>
      injectedApi ??
      createPhotoStudioApi(createApiClient({ getToken: isSignedIn ? getToken : undefined })),
    [injectedApi, isSignedIn, getToken]
  );
  const queryClient = useQueryClient();

  const headingId = useId();
  const guestNameId = useId();
  const [guestName, setGuestName] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState(null);
  const [hasLeft, setHasLeft] = useState(false);
  const [approvedKeepsakeStage, setApprovedKeepsakeStage] = useState(null);
  const [keepsakeError, setKeepsakeError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // The cookie-bound status also recognizes the original guest after a reload.
  // A public invite check alone would report a consumed link even to that guest.
  const statusKey = ['together', 'guest-status', token, userId, submittedRequest?.id ?? null];
  const statusQuery = useQuery({
    queryKey: statusKey,
    queryFn: () => api.together.getGuestStatus(token),
    enabled: Boolean(token) && !hasLeft,
    gcTime: 0,
    refetchOnWindowFocus: (query) => query.state.data?.status !== 'hosting',
    refetchInterval: (query) => {
      const currentStatus = query.state.data?.status;
      const shouldPoll = currentStatus === 'pending' || currentStatus === 'approved' ||
        (submittedRequest && !currentStatus);
      return shouldPoll ? pollIntervalMs : false;
    },
    retry: false,
  });

  const guestStatus = statusQuery.data ?? null;

  useEffect(() => {
    if (!guestStatus?.status) {
      return;
    }
    if (guestStatus.status === 'approved' && guestStatus.stage) {
      if (guestStatus.stage.capture?.mutuallyApproved) {
        setApprovedKeepsakeStage(guestStatus.stage);
      } else {
        setApprovedKeepsakeStage(null);
      }
    } else if (
      guestStatus.status === 'pending' ||
      guestStatus.status === 'declined' ||
      guestStatus.status === 'cancelled'
    ) {
      setApprovedKeepsakeStage(null);
    }
  }, [guestStatus?.status, guestStatus?.stage]);

  useEffect(() => {
    if (!guestStatus?.status) {
      return;
    }
    if (guestStatus.status === 'pending') {
      setLiveAnnouncement('Waiting for the host to approve your entry request.');
    } else if (guestStatus.status === 'approved') {
      setLiveAnnouncement('You were admitted to the private Together Booth room.');
    } else if (guestStatus.status === 'declined') {
      setLiveAnnouncement('Your entry request was declined by the host.');
    } else if (guestStatus.status === 'cancelled') {
      setLiveAnnouncement(guestStatus.reason || 'This invitation is no longer active.');
    } else if (guestStatus.status === 'ended') {
      setLiveAnnouncement('This Together Booth room has ended.');
    } else if (guestStatus.status === 'unavailable') {
      setLiveAnnouncement(guestStatus.reason || 'This invitation is no longer available.');
    }
  }, [guestStatus?.status, guestStatus?.reason]);

  const joinMutation = useMutation({
    mutationFn: () => api.together.submitJoinRequest(token, guestName.trim()),
    onMutate: () => {
      setActionError(null);
    },
    onSuccess: (data) => {
      setSubmittedRequest(data.request);
      setLiveAnnouncement('Entry request sent. Waiting for the host.');
    },
    onError: (err) => {
      setActionError(err?.message || 'Unable to send your entry request.');
    },
  });

  const leaveRoomBtnRef = useRef(null);
  const [confirmLeaveRoom, setConfirmLeaveRoom] = useState(false);

  const leaveMutation = useMutation({
    mutationFn: (targetRoomId) => api.together.leaveRoom(targetRoomId),
    onMutate: () => {
      setActionError(null);
    },
    onSuccess: () => {
      setConfirmLeaveRoom(false);
      setHasLeft(true);
      setLiveAnnouncement('You left the Together Booth room.');
    },
    onError: (err) => {
      setActionError(err?.message || 'Unable to leave the room cleanly.');
    },
  });

  function handleSubmitRequest(event) {
    event.preventDefault();
    if (!guestName.trim()) {
      setActionError('Please enter your name before requesting entry.');
      return;
    }
    joinMutation.mutate();
  }

  const activeRoomId = guestStatus?.roomId ?? submittedRequest?.roomId ?? null;
  const effectiveStatus = hasLeft ? 'left' : guestStatus?.status ?? null;
  const closedTitle = effectiveStatus === 'unavailable'
    ? CLOSED_TITLES[guestStatus.inviteStatus] ?? 'Invitation not found'
    : CLOSED_TITLES[effectiveStatus];
  const allowLibrarySave =
    typeof propCanSaveToLibrary === 'boolean'
      ? propCanSaveToLibrary
      : Boolean(isSignedIn && typeof api?.photos?.presignBatch === 'function');

  async function handleDownloadKeepsake() {
    if (!approvedKeepsakeStage) {
      return;
    }
    try {
      setKeepsakeError(null);
      const blob = await exportTogetherResultToBlob(approvedKeepsakeStage, {
        mimeType: 'image/jpeg',
        quality: 0.92,
      });
      const filename =
        Number(approvedKeepsakeStage.shotCount) === 3
          ? 'together-booth-strip.jpg'
          : 'together-booth-photo.jpg';
      triggerBlobDownload(blob, filename);
      setLiveAnnouncement('Approved Together Booth image downloaded.');
    } catch (err) {
      setKeepsakeError(err?.message || 'Could not download your approved photo.');
    }
  }

  if (effectiveStatus === 'hosting') {
    return (
      <main className="min-h-screen bg-[#FBF4EB] px-4 py-8">
        <TogetherHostLobby
          initialRoomId={activeRoomId}
          api={api}
          onBack={() => navigate('/booth')}
        />
      </main>
    );
  }

  const postExitKeepsakeCard = approvedKeepsakeStage ? (
    <div
      data-together-post-exit-keepsake="true"
      className="space-y-2 rounded-[16px] border-2 border-[#C43670] bg-white p-3.5 text-xs font-bold text-[#6B1B3D]"
    >
      <p>You can still download the photo you both kept.</p>
      {keepsakeError ? (
        <p role="alert" className="text-[#C43670]">
          {keepsakeError}
        </p>
      ) : null}
      <button
        type="button"
        data-together-post-exit-download="true"
        onClick={handleDownloadKeepsake}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
      >
        <Download className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
        Download approved photo
      </button>
    </div>
  ) : null;

  return (
    <main className="min-h-screen bg-[#FBF4EB] px-4 py-8 text-[#6B1B3D]">
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      <section
        data-together-guest-view="true"
        aria-labelledby={headingId}
        className="mx-auto max-w-xl rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] p-5 shadow-[0_4px_0_#C43670] [overflow-wrap:anywhere] sm:p-7"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#FBD9E5] pb-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-[#C43670]" aria-hidden="true" />
            <h1 id={headingId} className="font-display text-2xl font-extrabold text-[#6B1B3D]">
              Together Booth Invite
            </h1>
          </div>
          <span className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-0.5 text-xs font-extrabold">
            Guest Access
          </span>
        </header>

        <div className="mt-4 rounded-[18px] border-2 border-[#9B5672] bg-[#FBD9E5]/60 p-3.5 text-xs font-semibold text-[#6B1B3D] sm:text-sm">
          <div className="flex items-center gap-2 font-extrabold">
            <ShieldCheck className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
            <span>You control your camera and microphone</span>
          </div>
          <p className="mt-1">
            Your camera and microphone stay off until you turn them on. Your Library stays private.
          </p>
        </div>

        {(actionError && !confirmLeaveRoom) || statusQuery.isError ? (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-4 py-3 text-xs font-bold text-[#6B1B3D] sm:text-sm"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionError || 'Could not check your invitation. Check your connection and try again.'}</span>
            {statusQuery.isError ? (
              <button type="button" className={`min-h-11 underline ${PRESS_FX}`} onClick={() => statusQuery.refetch()}>
                Retry
              </button>
            ) : null}
          </div>
        ) : null}

        {hasLeft ? (
          <div data-together-guest-state="left" className="mt-5 space-y-3">
            <p className="text-base font-extrabold">You left the Together Booth room.</p>
            <p className="text-sm font-semibold">
              Your camera and microphone are off.
            </p>
            {postExitKeepsakeCard}
            <Link
              to="/welcome"
              className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
            >
              Visit PhotoStudio
            </Link>
          </div>
        ) : effectiveStatus === 'approved' ? (
          <div
            data-together-guest-state="approved"
            className="mt-5 space-y-4 rounded-[20px] border-2 border-[#C43670] bg-[#FBD9E5] p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center gap-2 text-base font-extrabold">
              <CheckCircle2 className="h-5 w-5 text-[#C43670]" aria-hidden="true" />
              <span>
                You&apos;re in with {guestStatus.hostDisplayName || 'the host'}!
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold">
                <Lock className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                Room locked (2/2)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
              <span className="inline-flex items-center gap-1">
                <CameraOff className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                {guestStatus?.stage?.guest?.cameraState === 'sharing'
                  ? 'Cutout sharing active'
                  : guestStatus?.stage?.guest?.cameraState === 'previewing_privately'
                    ? 'Private preview active'
                    : 'Camera off'}
              </span>
              <span className="inline-flex items-center gap-1">
                <MicOff className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                {guestStatus?.stage?.guest?.micMuted === false ? 'Microphone on' : 'Microphone muted'}
              </span>
            </div>
            {activeRoomId && guestStatus?.stage ? (
              <TogetherRoomStage
                roomId={activeRoomId}
                role="guest"
                stage={guestStatus.stage}
                partnerName={guestStatus.hostDisplayName || 'the host'}
                api={api}
                canSaveToLibrary={allowLibrarySave}
                onStageUpdated={(nextStage) => {
                  queryClient.setQueryData(
                    statusKey,
                    (prev) => (prev ? { ...prev, stage: nextStage } : prev)
                  );
                }}
              />
            ) : null}
            {activeRoomId ? (
              <button
                ref={leaveRoomBtnRef}
                type="button"
                data-together-guest-leave="true"
                disabled={leaveMutation.isPending}
                onClick={() => {
                  setActionError(null);
                  setConfirmLeaveRoom(true);
                }}
                className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
              >
                Leave room
              </button>
            ) : null}
          </div>
        ) : effectiveStatus === 'pending' || (submittedRequest && !guestStatus) ? (
          <div
            data-together-guest-state="pending"
            className="mt-5 space-y-3 rounded-[20px] border-2 border-[#C43670] bg-[#F3CC97] p-4 sm:p-5"
          >
            <div className="flex items-center gap-2 text-base font-extrabold">
              <Clock className="h-5 w-5 text-[#C43670]" aria-hidden="true" />
              <span>Waiting for host approval</span>
            </div>
            <p className="text-xs font-semibold sm:text-sm">
              We sent your request as{' '}
              <strong>{guestStatus?.guestName || submittedRequest?.guestName}</strong>. Stay on
              this page until the host responds.
            </p>
            {activeRoomId ? (
              <button
                type="button"
                data-together-guest-cancel="true"
                disabled={leaveMutation.isPending}
                onClick={() => leaveMutation.mutate(activeRoomId)}
                className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
              >
                Cancel request
              </button>
            ) : null}
          </div>
        ) : closedTitle ? (
          <div
            data-together-guest-state={effectiveStatus}
            className="mt-5 space-y-3 rounded-[20px] border-2 border-[#C43670] bg-[#FBC2D6]/70 p-4 sm:p-5"
          >
            <p className="text-base font-extrabold">{closedTitle}</p>
            <p className="text-sm font-semibold">
              {guestStatus?.reason || 'Ask your friend for a new invite.'}
            </p>
            {effectiveStatus === 'ended' ? postExitKeepsakeCard : null}
            <Link
              to="/welcome"
              className={`inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              Back to PhotoStudio
            </Link>
          </div>
        ) : statusQuery.isLoading ? (
          <p data-together-guest-state="loading" className="mt-5 text-sm font-bold">
            Checking invitation...
          </p>
        ) : !guestStatus ? null : submittedRequest ? (
          <p role="alert" className="mt-5 text-sm font-bold">
            Allow cookies for PhotoStudio and ask your friend to decline your first request.
            Then open the link again.
          </p>
        ) : (
          <form onSubmit={handleSubmitRequest} className="mt-5 space-y-4">
            <p className="text-sm font-bold">
              <strong>{guestStatus.hostDisplayName || 'Your friend'}</strong> invited you to a private
              Together Booth room.
            </p>

            <div className="space-y-1.5">
              <label htmlFor={guestNameId} className="block text-sm font-extrabold">
                Your name
              </label>
              <input
                id={guestNameId}
                type="text"
                maxLength={TOGETHER_MAX_DISPLAY_NAME_LENGTH}
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                placeholder="Enter your name"
                className="min-h-11 w-full rounded-[14px] border-2 border-[#9B5672] bg-white px-3.5 text-sm font-bold text-[#6B1B3D] placeholder:text-[#9B5672] focus:border-[#C43670] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              data-together-guest-submit="true"
              disabled={joinMutation.isPending}
              className={`inline-flex min-h-11 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-5 py-2.5 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBD9E5] ${PRESS_FX}`}
            >
              {joinMutation.isPending ? 'Sending request...' : 'Request to join'}
            </button>
          </form>
        )}
      </section>
      <ConfirmDialog
        isOpen={Boolean(confirmLeaveRoom && activeRoomId && effectiveStatus === 'approved')}
        title="Leave Together Booth room?"
        description={
          <p>
            You will disconnect from {guestStatus?.hostDisplayName || 'the host'} and any unapproved
            shots will be discarded. You will need a new invite to rejoin.
          </p>
        }
        confirmLabel="Leave Room"
        pendingLabel="Leaving…"
        cancelLabel="Stay in Room"
        isPending={leaveMutation.isPending}
        error={actionError}
        returnFocusRef={leaveRoomBtnRef}
        onCancel={() => {
          setConfirmLeaveRoom(false);
          setActionError(null);
        }}
        onConfirm={() => {
          if (activeRoomId) {
            leaveMutation.mutate(activeRoomId);
          }
        }}
      />
    </main>
  );
}
