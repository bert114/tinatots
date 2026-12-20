import { useAuth } from '@clerk/react';
import { TOGETHER_MAX_DISPLAY_NAME_LENGTH } from '@photostudio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CameraOff,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Link2Off,
  Lock,
  MicOff,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { triggerBlobDownload } from '../../lib/download';
import { exportTogetherResultToBlob } from '../../lib/together-scene';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TogetherRoomStage } from './TogetherStagePanel';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

function formatCountdown(msRemaining) {
  if (!Number.isFinite(msRemaining) || msRemaining <= 0) {
    return '0:00';
  }
  const totalSeconds = Math.ceil(msRemaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function TogetherHostLobby(props) {
  const { userId } = useAuth();
  return <HostSession key={userId} userId={userId} {...props} />;
}

function HostSession({ userId, initialRoomId, onBack, api: injectedApi = null, pollIntervalMs = 2500 }) {
  const hookApi = useApiClient();
  const api = injectedApi ?? hookApi;
  const queryClient = useQueryClient();

  const headingId = useId();
  const nameInputId = useId();
  const [hostDisplayName, setHostDisplayName] = useState('');
  const storageKey = `photostudio:together:host:${userId}`;
  const [roomId, setRoomId] = useState(() => {
    if (initialRoomId) return initialRoomId;
    try {
      return userId ? window.sessionStorage.getItem(storageKey) : null;
    } catch {
      return null;
    }
  });
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [approvedKeepsakeStage, setApprovedKeepsakeStage] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const roomQuery = useQuery({
    queryKey: ['together', 'room', userId, roomId],
    queryFn: () => api.together.getRoom(roomId),
    enabled: Boolean(roomId),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const currentRoom = query.state.data?.room;
      if (!currentRoom || currentRoom.status === 'ended') {
        return false;
      }
      if (
        currentRoom.inviteStatus === 'revoked' ||
        currentRoom.inviteStatus === 'expired'
      ) {
        return false;
      }
      return pollIntervalMs;
    },
  });

  const room = roomQuery.data?.room ?? null;

  useEffect(() => {
    if ([403, 404].includes(roomQuery.error?.status)) {
      setRoomId(null);
      setActionError('This room is no longer available. Create a new invite to start again.');
    }
  }, [roomQuery.error]);

  useEffect(() => {
    if (!userId || (roomId && !room)) return;
    // Only remember an ID in this tab. Express checks host ownership on every read.
    try {
      if (room?.status === 'active' || room?.inviteStatus === 'open') {
        window.sessionStorage.setItem(storageKey, room.id);
      } else {
        window.sessionStorage.removeItem(storageKey);
      }
    } catch {
      // Storage can be disabled. The current room still works in memory.
    }
  }, [room, roomId, storageKey, userId]);

  useEffect(() => {
    if (!room) {
      setApprovedKeepsakeStage(null);
      return;
    }
    if (room.status === 'active' && room.stage) {
      if (room.stage.capture?.mutuallyApproved) {
        setApprovedKeepsakeStage(room.stage);
      } else {
        setApprovedKeepsakeStage(null);
      }
    }
  }, [room]);

  useEffect(() => {
    if (!room || room.inviteStatus !== 'open' || room.status === 'ended') {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [room]);

  useEffect(() => {
    if (!copiedNotice) {
      return undefined;
    }
    const timer = window.setTimeout(() => setCopiedNotice(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedNotice]);

  useEffect(() => {
    if (!room) {
      return;
    }
    if (room.pendingRequest?.status === 'pending') {
      setLiveAnnouncement(`${room.pendingRequest.guestName} is asking to join your Together Booth.`);
    } else if (room.status === 'active' && room.guest) {
      setLiveAnnouncement(
        `${room.guest.displayName} joined. Room locked to 2 participants.`
      );
    } else if (room.status === 'ended') {
      setLiveAnnouncement('Together Booth room ended.');
    } else if (room.inviteStatus === 'revoked') {
      setLiveAnnouncement('Invitation link revoked.');
    } else if (room.inviteStatus === 'expired') {
      setLiveAnnouncement('Invitation link expired.');
    }
  }, [room]);

  const inviteUrl = useMemo(() => {
    if (!room?.inviteToken) {
      return '';
    }
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    return `${origin}/together/${room.inviteToken}`;
  }, [room?.inviteToken]);

  const expiresInMs = useMemo(() => {
    if (!room?.inviteExpiresAt) {
      return 0;
    }
    return Math.max(0, Date.parse(room.inviteExpiresAt) - nowMs);
  }, [room?.inviteExpiresAt, nowMs]);

  function updateCachedRoom(nextRoom) {
    queryClient.setQueryData(['together', 'room', userId, nextRoom.id], { room: nextRoom });
  }

  const createRoomMutation = useMutation({
    mutationFn: () => {
      const trimmed = hostDisplayName.trim();
      return api.together.createRoom(trimmed ? { hostDisplayName: trimmed } : {});
    },
    onMutate: () => {
      setActionError(null);
    },
    onSuccess: (data) => {
      updateCachedRoom(data.room);
      setRoomId(data.room.id);
      setNowMs(Date.now());
      setLiveAnnouncement('Private Together Booth invite created. Expires in 15 minutes.');
    },
    onError: (err) => {
      setActionError(err?.message || 'Could not create a Together Booth room.');
    },
  });

  const revokeInviteBtnRef = useRef(null);
  const endRoomBtnRef = useRef(null);
  const [confirmRevokeInvite, setConfirmRevokeInvite] = useState(false);
  const [confirmEndRoom, setConfirmEndRoom] = useState(false);

  const revokeInviteMutation = useMutation({
    mutationFn: () => api.together.revokeInvite(roomId),
    onMutate: () => setActionError(null),
    onSuccess: (data) => {
      setConfirmRevokeInvite(false);
      updateCachedRoom(data.room);
    },
    onError: (err) => {
      setActionError(err?.message || 'Could not revoke this invitation.');
    },
  });

  const decideRequestMutation = useMutation({
    mutationFn: ({ requestId, decision }) =>
      api.together.decideRequest(roomId, requestId, decision),
    onMutate: () => setActionError(null),
    onSuccess: (data) => {
      updateCachedRoom(data.room);
    },
    onError: (err) => {
      setActionError(err?.message || 'Could not update the join request.');
    },
  });

  const endRoomMutation = useMutation({
    mutationFn: () => api.together.endRoom(roomId),
    onMutate: () => setActionError(null),
    onSuccess: (data) => {
      setConfirmEndRoom(false);
      updateCachedRoom(data.room);
    },
    onError: (err) => {
      setActionError(err?.message || 'Could not end this room.');
    },
  });

  async function handleCopyInvite() {
    if (!inviteUrl) {
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setActionError(null);
      setCopiedNotice(true);
      setLiveAnnouncement('Invite link copied to clipboard.');
    } catch {
      setActionError('Copy failed. Select and copy the invite link manually.');
    }
  }

  async function handleDownloadKeepsake() {
    if (!approvedKeepsakeStage) {
      return;
    }
    try {
      setActionError(null);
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
      setActionError(err?.message || 'Could not download your approved photo.');
    }
  }

  const isMutating =
    createRoomMutation.isPending ||
    revokeInviteMutation.isPending ||
    decideRequestMutation.isPending ||
    endRoomMutation.isPending;

  return (
    <section
      data-together-host-lobby="true"
      aria-labelledby={headingId}
      className="bs-booth-board mx-auto flex w-full max-w-4xl flex-col text-[#6B1B3D] [overflow-wrap:anywhere]"
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      <header className="bs-booth-board-header flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-[#C43670]" aria-hidden="true" />
          <h1 id={headingId} className="bs-deck-heading">
            Together Booth
          </h1>
          <span className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
            1-on-1 Room
          </span>
        </div>

        {typeof onBack === 'function' ? (
          <button
            type="button"
            data-together-back="true"
            onClick={onBack}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
          >
            <ArrowLeft className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
            Back to Booth setup
          </button>
        ) : null}
      </header>

      <div className="space-y-4 px-4 py-5 sm:px-6">
        <div className="rounded-[18px] border-2 border-[#9B5672] bg-[#FBD9E5]/60 p-4 text-sm font-semibold text-[#6B1B3D]">
          <div className="flex flex-wrap items-center gap-2 font-extrabold">
            <ShieldCheck className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
            <span>Private room for two</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed sm:text-sm">
            Invite one friend and accept their request within 15 minutes. Your Library stays private,
            and cameras and microphones start off.
          </p>
        </div>

        {actionError && !confirmRevokeInvite && !confirmEndRoom ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-4 py-3 text-xs font-bold text-[#6B1B3D] sm:text-sm"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        ) : null}

        {roomQuery.isError ? (
          <div role="alert" className="text-sm font-bold">
            Unable to check your room.{' '}
            <button type="button" className={`min-h-11 underline ${PRESS_FX}`} onClick={() => roomQuery.refetch()}>
              Retry
            </button>
          </div>
        ) : null}

        {roomId && !room ? (
          roomQuery.isLoading ? <p role="status">Reopening your room…</p> : null
        ) : !room ? (
          <div className="space-y-4 rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB] p-4 sm:p-5">
            <div className="space-y-1.5">
              <label htmlFor={nameInputId} className="block text-sm font-extrabold text-[#6B1B3D]">
                Your name shown on the invite (optional)
              </label>
              <input
                id={nameInputId}
                type="text"
                maxLength={TOGETHER_MAX_DISPLAY_NAME_LENGTH}
                value={hostDisplayName}
                onChange={(event) => setHostDisplayName(event.target.value)}
                placeholder="e.g., Maya"
                className="min-h-11 w-full rounded-[14px] border-2 border-[#9B5672] bg-white px-3.5 text-sm font-bold text-[#6B1B3D] placeholder:text-[#9B5672] focus:border-[#C43670] focus:outline-none"
              />
            </div>

            <button
              type="button"
              data-together-create-room="true"
              disabled={isMutating}
              onClick={() => createRoomMutation.mutate()}
              className={`inline-flex min-h-11 items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-5 py-2.5 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBD9E5] ${PRESS_FX}`}
            >
              <UserPlus className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
              {createRoomMutation.isPending ? 'Creating invite...' : 'Create private invite link'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold">Room status:</span>
                  <span
                    data-together-room-status={room.status}
                    className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-0.5 text-xs font-extrabold"
                  >
                    {room.status === 'active'
                      ? 'Partner admitted (2 / 2 locked)'
                      : room.status === 'ended'
                        ? 'Ended'
                        : 'Waiting for your partner'}
                  </span>
                </div>

                {room.inviteStatus === 'open' && room.status !== 'ended' ? (
                  <span
                    data-together-invite-countdown="true"
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#6B1B3D] tabular-nums"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    Expires in {formatCountdown(expiresInMs)}
                  </span>
                ) : null}
              </div>

              {room.inviteStatus === 'open' && room.status !== 'ended' && inviteUrl ? (
                <div className="mt-4 space-y-2.5">
                  <p className="text-xs font-bold text-[#6B1B3D] sm:text-sm">
                    Send this link to your friend.
                  </p>
                  {['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) ? (
                    <p className="text-xs font-bold text-[#6B1B3D]">
                      This local link only works on this computer. For another device, create
                      the invite on a PhotoStudio HTTPS site you can both reach.
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      readOnly
                      aria-label="Together Booth invite link"
                      data-together-invite-url="true"
                      value={inviteUrl}
                      onFocus={(event) => event.target.select()}
                      className="min-h-11 flex-1 rounded-[14px] border-2 border-[#9B5672] bg-white px-3 text-xs font-bold text-[#6B1B3D] sm:text-sm"
                    />
                    <button
                      type="button"
                      data-together-copy-invite="true"
                      onClick={handleCopyInvite}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] sm:text-sm ${PRESS_FX}`}
                    >
                      {copiedNotice ? (
                        <Check className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                      )}
                      {copiedNotice ? 'Copied' : 'Copy link'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      ref={revokeInviteBtnRef}
                      type="button"
                      data-together-revoke-invite="true"
                      disabled={isMutating}
                      onClick={() => {
                        setActionError(null);
                        setConfirmRevokeInvite(true);
                      }}
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#9B5672] bg-[#FBF4EB] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:border-[#C43670] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                    >
                      <Link2Off className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                      Revoke unused invite
                    </button>
                  </div>
                </div>
              ) : null}

              {room.inviteStatus === 'revoked' && room.status !== 'ended' ? (
                <p className="mt-3 text-xs font-bold text-[#6B1B3D] sm:text-sm">
                  This link is off. Create a new room to invite someone else.
                </p>
              ) : null}

              {room.inviteStatus === 'expired' && room.status !== 'ended' ? (
                <p className="mt-3 text-xs font-bold text-[#6B1B3D] sm:text-sm">
                  This invite expired. Create a new room to send another link.
                </p>
              ) : null}
            </div>

            {room.pendingRequest?.status === 'pending' && room.status !== 'ended' ? (
              <div
                data-together-pending-request="true"
                className="rounded-[20px] border-2 border-[#C43670] bg-[#F3CC97] p-4 shadow-[0_2px_0_#C43670] sm:p-5"
              >
                <p className="text-sm font-extrabold text-[#6B1B3D]">
                  <span data-together-pending-guest-name="true">
                    {room.pendingRequest.guestName}
                  </span>{' '}
                  is asking to join your Together Booth
                </p>
                <p className="mt-1 text-xs font-semibold text-[#6B1B3D]">
                  Once you let them in, the link stops working.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    data-together-approve-btn="true"
                    disabled={isMutating}
                    onClick={() =>
                      decideRequestMutation.mutate({
                        requestId: room.pendingRequest.id,
                        decision: 'approve',
                      })
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] sm:text-sm ${PRESS_FX}`}
                  >
                    <UserCheck className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                    Accept {room.pendingRequest.guestName}
                  </button>
                  <button
                    type="button"
                    data-together-decline-btn="true"
                    disabled={isMutating}
                    onClick={() =>
                      decideRequestMutation.mutate({
                        requestId: room.pendingRequest.id,
                        decision: 'decline',
                      })
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#9B5672] bg-[#FBF4EB] px-4 text-xs font-extrabold text-[#6B1B3D] hover:border-[#C43670] hover:bg-[#FBC2D6] sm:text-sm ${PRESS_FX}`}
                  >
                    <UserX className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                    Decline
                  </button>
                </div>
              </div>
            ) : null}

            {room.status === 'active' && room.guest ? (
              <div
                data-together-admitted-banner="true"
                className="space-y-2 rounded-[20px] border-2 border-[#C43670] bg-[#FBD9E5] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-[#6B1B3D]">
                  <CheckCircle2 className="h-5 w-5 text-[#C43670]" aria-hidden="true" />
                  <span>
                    {room.host.displayName} &amp; {room.guest.displayName} are paired
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold">
                    <Lock className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    Room locked (2/2)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-[#6B1B3D]">
                  <span className="inline-flex items-center gap-1">
                    <CameraOff className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    {room.stage?.host?.cameraState === 'sharing'
                      ? 'Cutout sharing active'
                      : room.stage?.host?.cameraState === 'previewing_privately'
                        ? 'Private preview active'
                        : 'Camera off in lobby'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MicOff className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    {room.stage?.host?.micMuted === false ? 'Microphone on' : 'Microphone muted'}
                  </span>
                </div>
              </div>
            ) : null}

            {room.status === 'active' && room.guest && room.stage ? (
              <TogetherRoomStage
                roomId={room.id}
                role="host"
                stage={room.stage}
                partnerName={room.guest.displayName}
                api={api}
                onStageUpdated={(nextStage, updatedRoom) => {
                  if (updatedRoom) {
                    updateCachedRoom(updatedRoom);
                  } else {
                    updateCachedRoom({ ...room, stage: nextStage });
                  }
                }}
              />
            ) : null}

            {room.status === 'ended' && approvedKeepsakeStage ? (
              <div
                data-together-post-exit-keepsake="true"
                className="space-y-2 rounded-[18px] border-2 border-[#C43670] bg-white p-4 text-xs font-bold text-[#6B1B3D]"
              >
                <p>You can still download the photo you both kept.</p>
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
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {room.status !== 'ended' ? (
                <button
                  ref={endRoomBtnRef}
                  type="button"
                  data-together-end-room="true"
                  disabled={isMutating}
                  onClick={() => {
                    setActionError(null);
                    setConfirmEndRoom(true);
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBC2D6] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                >
                  End room
                </button>
              ) : (
                <button
                  type="button"
                  data-together-new-room="true"
                  onClick={() => {
                    setRoomId(null);
                    setApprovedKeepsakeStage(null);
                    setActionError(null);
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                >
                  <UserPlus className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  Start a new invite
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <ConfirmDialog
        isOpen={Boolean(confirmRevokeInvite && room?.inviteStatus === 'open' && room?.status !== 'ended')}
        title="Revoke this invitation?"
        description={
          <p>
            The current invite link will stop working right away. To invite someone else,
            you&rsquo;ll need to start a new room.
          </p>
        }
        confirmLabel="Revoke Invite"
        pendingLabel="Revoking…"
        cancelLabel="Keep Invite"
        isPending={revokeInviteMutation.isPending}
        error={actionError}
        returnFocusRef={revokeInviteBtnRef}
        onCancel={() => {
          setConfirmRevokeInvite(false);
          setActionError(null);
        }}
        onConfirm={() => revokeInviteMutation.mutate()}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmEndRoom && room && room.status !== 'ended')}
        title="End Together Booth room?"
        description={
          <p>
            {room?.status === 'active' && room?.guest
              ? `Ending this room disconnects ${room.guest.displayName} and discards any unapproved shots.`
              : 'Ending this room closes the session and disables the invite link.'}
          </p>
        }
        confirmLabel="End Room"
        pendingLabel="Ending…"
        cancelLabel="Keep Room Open"
        isPending={endRoomMutation.isPending}
        error={actionError}
        returnFocusRef={endRoomBtnRef}
        onCancel={() => {
          setConfirmEndRoom(false);
          setActionError(null);
        }}
        onConfirm={() => endRoomMutation.mutate()}
      />
    </section>
  );
}
