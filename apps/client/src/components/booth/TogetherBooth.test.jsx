import {
  TOGETHER_DEFAULT_GUEST_TRANSFORM,
  TOGETHER_DEFAULT_HOST_TRANSFORM,
} from '@photostudio/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TOGETHER_STAGE_HEIGHT,
  TOGETHER_STAGE_WIDTH,
  applyPinchScaleToTransform,
  applyPointerDragToTransform,
  computeParticipantStageBox,
  exportTogetherResultToBlob,
  fitStageToViewport,
  getTogetherResultDimensions,
  renderTogetherResultCanvas,
  renderTogetherSceneCanvas,
} from '../../lib/together-scene';
import { BoothSetupWizard } from './BoothSetupWizard';
import { TogetherGuestView } from './TogetherGuestView';
import { TogetherHostLobby } from './TogetherHostLobby';
import { TogetherStagePanel } from './TogetherStagePanel';

vi.mock('@clerk/react', () => ({
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: true,
    userId: 'user_maya',
    getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
  }),
}));

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

function makeStage(overrides = {}) {
  return {
    sceneId: 'cozy_cafe',
    shotCount: 1,
    posePromptId: overrides.posePromptId ?? null,
    filterId: overrides.filterId ?? 'original',
    propId: overrides.propId ?? 'none',
    frameId: overrides.frameId ?? 'none',
    host: {
      displayName: 'Maya',
      cameraState: 'off',
      micMuted: true,
      shareConsentGiven: false,
      ready: false,
      transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM },
      ...(overrides.host || {}),
    },
    guest:
      overrides.guest === null
        ? null
        : {
            displayName: 'Alex',
            cameraState: 'off',
            micMuted: true,
            shareConsentGiven: false,
            ready: false,
            transform: { ...TOGETHER_DEFAULT_GUEST_TRANSFORM },
            ...(overrides.guest || {}),
          },
    capture: {
      phase: 'posing',
      countdownEndsAt: null,
      activeShotIndex: null,
      retakingShotIndex: null,
      shots: [],
      resultVersion: 0,
      approvals: { host: false, guest: false },
      mutuallyApproved: false,
      ...(overrides.capture || {}),
    },
    ...(overrides.sceneId ? { sceneId: overrides.sceneId } : {}),
    ...(overrides.shotCount ? { shotCount: overrides.shotCount } : {}),
  };
}

function makeRoom(overrides = {}) {
  const guest =
    overrides.guest !== undefined
      ? overrides.guest
      : null;
  return {
    id: 'tgr_room1',
    status: 'waiting_for_guest',
    inviteToken: 'tok_0123456789abcdef',
    inviteStatus: 'open',
    inviteExpiresAt: new Date(Date.now() + 14 * 60 * 1000).toISOString(),
    host: {
      id: 'user_maya',
      displayName: 'Maya',
      joinedAt: '2026-12-16T05:00:00.000Z',
    },
    guest,
    pendingRequest: null,
    maxParticipants: 2,
    stage: overrides.stage ?? makeStage({ guest: guest ? {} : null }),
    createdAt: '2026-12-16T05:00:00.000Z',
    endedAt: null,
    ...overrides,
  };
}

describe('Together Booth Slice 1 UI (TOG-01 & TOG-02)', () => {
  const originalClipboard = navigator.clipboard;
  const originalMediaDevices = navigator.mediaDevices;

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      roundRect: vi.fn(),
      setLineDash: vi.fn(),
      strokeRect: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => {
      cb(new Blob(['together-jpeg-bytes'], { type: type || 'image/jpeg' }));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
  });

  it('lets a host create a room, copy the invite, approve a guest, and end the room', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const waitingRoom = makeRoom({
      pendingRequest: {
        id: 'req_alex',
        guestName: 'Alex',
        status: 'pending',
        createdAt: '2026-12-16T05:01:00.000Z',
      },
    });
    const activeRoom = makeRoom({
      status: 'active',
      inviteToken: null,
      inviteStatus: 'consumed',
      guest: {
        id: 'req_alex',
        displayName: 'Alex',
        joinedAt: '2026-12-16T05:01:30.000Z',
      },
      pendingRequest: null,
    });
    const endedRoom = makeRoom({
      status: 'ended',
      inviteToken: null,
      inviteStatus: 'consumed',
      guest: activeRoom.guest,
      endedAt: '2026-12-16T05:05:00.000Z',
    });

    const mockApi = {
      together: {
        createRoom: vi.fn().mockResolvedValue({ room: waitingRoom }),
        getRoom: vi.fn().mockResolvedValue({ room: waitingRoom }),
        revokeInvite: vi.fn(),
        decideRequest: vi.fn().mockResolvedValue({ room: activeRoom }),
        endRoom: vi.fn().mockResolvedValue({ room: endedRoom }),
      },
    };

    renderWithQuery(<TogetherHostLobby api={mockApi} pollIntervalMs={60_000} />);

    fireEvent.change(screen.getByLabelText(/Your name shown on the invite/i), {
      target: { value: 'Maya' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create private invite link/i }));

    await waitFor(() => {
      expect(screen.getByLabelText('Together Booth invite link')).toBeInTheDocument();
    });

    expect(mockApi.together.createRoom).toHaveBeenCalledWith({ hostDisplayName: 'Maya' });

    fireEvent.click(screen.getByRole('button', { name: /Copy link/i }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining('/together/tok_0123456789abcdef')
      );
    });

    expect(screen.getByText(/is asking to join your Together Booth/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Accept Alex/i }));

    await waitFor(() => {
      expect(screen.getByText(/Room locked \(2\/2\)/i)).toBeInTheDocument();
    });
    expect(mockApi.together.decideRequest).toHaveBeenCalledWith('tgr_room1', 'req_alex', 'approve');

    fireEvent.click(screen.getByRole('button', { name: /End room/i }));
    const endDialog = screen.getByRole('alertdialog', { name: /End Together Booth room/i });
    expect(within(endDialog).getByRole('button', { name: 'Keep Room Open' })).toHaveFocus();
    fireEvent.click(within(endDialog).getByRole('button', { name: 'End Room' }));
    await waitFor(() => {
      expect(screen.getByText('Ended')).toBeInTheDocument();
    });
  });

  it('lets a host decline a pending request or revoke an unused invite', async () => {
    const waitingRoom = makeRoom({
      pendingRequest: {
        id: 'req_1',
        guestName: 'Stranger',
        status: 'pending',
        createdAt: '2026-12-16T05:01:00.000Z',
      },
    });
    const afterDecline = makeRoom({ pendingRequest: null });
    const afterRevoke = makeRoom({ inviteStatus: 'revoked', pendingRequest: null });

    const mockApi = {
      together: {
        createRoom: vi.fn().mockResolvedValue({ room: waitingRoom }),
        getRoom: vi.fn().mockResolvedValue({ room: waitingRoom }),
        decideRequest: vi.fn().mockResolvedValue({ room: afterDecline }),
        revokeInvite: vi.fn().mockResolvedValue({ room: afterRevoke }),
        endRoom: vi.fn(),
      },
    };

    renderWithQuery(<TogetherHostLobby api={mockApi} pollIntervalMs={60_000} />);
    fireEvent.click(screen.getByRole('button', { name: /Create private invite link/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Decline/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Decline/i }));
    await waitFor(() => {
      expect(mockApi.together.decideRequest).toHaveBeenCalledWith('tgr_room1', 'req_1', 'decline');
    });

    fireEvent.click(screen.getByRole('button', { name: /Revoke unused invite/i }));
    const revokeDialog = screen.getByRole('alertdialog', { name: /Revoke this invitation/i });
    expect(within(revokeDialog).getByRole('button', { name: 'Keep Invite' })).toHaveFocus();
    fireEvent.click(within(revokeDialog).getByRole('button', { name: 'Revoke Invite' }));
    await waitFor(() => {
      expect(screen.getByText(/This link is off/i)).toBeInTheDocument();
    });
  });

  it('reopens a host link through the protected room read and forgets missing rooms', async () => {
    const room = makeRoom();
    const getRoom = vi.fn().mockResolvedValueOnce({ room }).mockRejectedValue({ status: 404 });
    const api = {
      together: {
        getGuestStatus: vi.fn().mockResolvedValue({ status: 'hosting', roomId: room.id }),
        getRoom,
      },
    };
    const link = renderWithQuery(<TogetherGuestView token={room.inviteToken} api={api} />);
    expect(await screen.findByLabelText('Together Booth invite link')).toHaveValue(
      `${window.location.origin}/together/${room.inviteToken}`
    );
    expect(getRoom).toHaveBeenCalledWith(room.id);
    expect(screen.queryByText('Request to join')).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem('photostudio:together:host:user_maya')).toBe(room.id);
    link.unmount();

    renderWithQuery(<TogetherHostLobby api={api} />);
    expect(await screen.findByText(/This room is no longer available/)).toBeInTheDocument();
    expect(screen.getByText('Create private invite link')).toBeEnabled();
    expect(window.sessionStorage.getItem('photostudio:together:host:user_maya')).toBeNull();
  });

  it('restores an approved guest, resetting stale media without requesting new access', async () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    const api = {
      together: {
        getGuestStatus: vi.fn().mockResolvedValue({
          status: 'approved', roomId: 'room1', inviteStatus: 'consumed', hostDisplayName: 'Maya',
          stage: makeStage({ guest: { cameraState: 'sharing', shareConsentGiven: true, micMuted: false } }),
        }),
        updateParticipant: vi.fn().mockResolvedValue({ stage: makeStage() }),
        submitJoinRequest: vi.fn(),
      },
    };
    renderWithQuery(<TogetherGuestView token="tok_0123456789abcdef" api={api} />);
    expect(await screen.findByText('Start private preview')).toBeEnabled();
    expect(api.together.updateParticipant).toHaveBeenCalledWith(
      'room1', { cameraState: 'off', micMuted: true, shareConsentGiven: false }, { isGuest: true }
    );
    expect(api.together.submitJoinRequest).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('reports a lost guest cookie instead of silently returning to the join form', async () => {
    const api = { together: {
      getGuestStatus: vi.fn().mockResolvedValue({ status: 'open', hostDisplayName: 'Maya' }),
      submitJoinRequest: vi.fn().mockResolvedValue({ request: { id: 'req_1', guestName: 'Alex' } }),
    } };
    renderWithQuery(<TogetherGuestView token="tok_0123456789abcdef" api={api} />);
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Alex' } });
    fireEvent.click(screen.getByText('Request to join'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Allow cookies for PhotoStudio');
    expect(screen.queryByText('Request to join')).not.toBeInTheDocument();
  });

  it('lets a guest request entry without activating camera/mic, wait for approval, and leave', async () => {
    const getUserMediaMock = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });

    const mockApi = {
      together: {
        submitJoinRequest: vi.fn().mockResolvedValue({
          request: {
            id: 'req_alex',
            roomId: 'tgr_room1',
            guestName: 'Alex',
            status: 'pending',
            createdAt: '2026-12-16T05:01:00.000Z',
          },
        }),
        getGuestStatus: vi
          .fn()
          .mockResolvedValueOnce({ status: 'open', hostDisplayName: 'Maya' })
          .mockResolvedValueOnce({
            status: 'pending',
            roomId: 'tgr_room1',
            requestId: 'req_alex',
            guestName: 'Alex',
            hostDisplayName: 'Maya',
            roomStatus: 'waiting_for_guest',
            inviteStatus: 'open',
            stage: null,
            reason: null,
          })
          .mockResolvedValue({
            status: 'approved',
            roomId: 'tgr_room1',
            requestId: 'req_alex',
            guestName: 'Alex',
            hostDisplayName: 'Maya',
            roomStatus: 'active',
            inviteStatus: 'consumed',
            stage: makeStage(),
            reason: null,
          }),
        leaveRoom: vi.fn().mockResolvedValue({ left: true, roomId: 'tgr_room1' }),
      },
    };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/together/tok_0123456789abcdef']}>
          <Routes>
            <Route
              path="/together/:token"
              element={<TogetherGuestView api={mockApi} pollIntervalMs={20} />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Your name/i)).toBeInTheDocument();
    });

    // Opening invite must never trigger camera or microphone access
    expect(getUserMediaMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Your name/i), { target: { value: 'Alex' } });
    fireEvent.click(screen.getByRole('button', { name: /Request to join/i }));

    await waitFor(() => {
      expect(screen.getByText(/Room locked \(2\/2\)/i)).toBeInTheDocument();
    });

    expect(getUserMediaMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Leave room/i }));
    const leaveDialog = screen.getByRole('alertdialog', { name: /Leave Together Booth room/i });
    expect(within(leaveDialog).getByRole('button', { name: 'Stay in Room' })).toHaveFocus();
    fireEvent.click(within(leaveDialog).getByRole('button', { name: 'Leave Room' }));
    await waitFor(() => {
      expect(
        screen.getByText(/Your camera and microphone are off/i)
      ).toBeInTheDocument();
    });
  });

  it.each([
    ['consumed', 'Room already full'],
    ['expired', 'Invitation expired'],
    ['revoked', 'Invitation revoked'],
    [null, 'Invitation not found'],
  ])('blocks an unavailable invite with status %s', async (inviteStatus, heading) => {
    const mockApi = {
      together: {
        getGuestStatus: vi.fn().mockResolvedValue({
          status: 'unavailable',
          inviteStatus,
          stage: null,
        }),
      },
    };

    renderWithQuery(
      <TogetherGuestView token="tok_0123456789abcdef" api={mockApi} pollIntervalMs={60_000} />
    );

    await waitFor(() => {
      expect(screen.getByText(heading)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Request to join/i })).not.toBeInTheDocument();
  });

  it('adds a Together Booth entry on BoothSetupWizard while preserving Classic and Meme', () => {
    const onOpenTogetherBooth = vi.fn();
    renderWithQuery(
      <BoothSetupWizard
        mode="classic"
        onSelectMode={vi.fn()}
        onOpenTogetherBooth={onOpenTogetherBooth}
      />
    );

    expect(screen.getByText('Classic Booth')).toBeInTheDocument();
    expect(screen.getByText('Meme Challenge')).toBeInTheDocument();

    const togetherButton = screen.getByRole('button', { name: /Together Booth/i });
    fireEvent.click(togetherButton);
    expect(onOpenTogetherBooth).toHaveBeenCalledTimes(1);
  });

  it('computes fixed logical scene coordinates with center overlap across portrait and landscape viewports', () => {
    const hostBox = computeParticipantStageBox(
      { x: -0.05, y: 0, scale: 1, mirrored: false },
      TOGETHER_STAGE_WIDTH,
      TOGETHER_STAGE_HEIGHT
    );
    const guestBox = computeParticipantStageBox(
      { x: 0.05, y: 0, scale: 1, mirrored: true },
      TOGETHER_STAGE_WIDTH,
      TOGETHER_STAGE_HEIGHT
    );

    expect(hostBox.cx).toBeLessThan(guestBox.cx);
    expect(hostBox.overlapCenter).toBe(true);
    expect(guestBox.overlapCenter).toBe(true);
    expect(guestBox.mirrored).toBe(true);

    const portraitFit = fitStageToViewport(390, 844);
    expect(portraitFit.width).toBeLessThanOrEqual(390);
    expect(portraitFit.height).toBeLessThanOrEqual(844);
    expect(Math.round(portraitFit.width / portraitFit.height * 10)).toBe(15);

    const landscapeFit = fitStageToViewport(1280, 800);
    expect(landscapeFit.width).toBe(1200);
    expect(landscapeFit.height).toBe(800);
  });

  it('supports host scene selection, consent gate, accessible framing, and ready checks without calling getUserMedia', async () => {
    const getUserMediaMock = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });

    const initialStage = makeStage();
    const afterSceneStage = makeStage({ sceneId: 'sunset_beach', shotCount: 3 });
    const afterPreviewStage = makeStage({
      sceneId: 'sunset_beach',
      shotCount: 3,
      host: { cameraState: 'previewing_privately' },
    });
    const afterShareStage = makeStage({
      sceneId: 'sunset_beach',
      shotCount: 3,
      host: { cameraState: 'sharing', shareConsentGiven: true },
    });
    const afterMoveStage = makeStage({
      sceneId: 'sunset_beach',
      shotCount: 3,
      host: {
        cameraState: 'sharing',
        shareConsentGiven: true,
        transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM, x: -0.16 },
      },
    });

    const mockApi = {
      together: {
        updateScene: vi.fn().mockResolvedValue({
          room: makeRoom({ status: 'active', guest: { id: 'req_alex', displayName: 'Alex', joinedAt: '2026-12-16T05:01:00.000Z' }, stage: afterSceneStage }),
        }),
        updateParticipant: vi
          .fn()
          .mockResolvedValueOnce({ role: 'host', roomId: 'tgr_room1', stage: afterPreviewStage })
          .mockResolvedValueOnce({ role: 'host', roomId: 'tgr_room1', stage: afterShareStage })
          .mockResolvedValueOnce({ role: 'host', roomId: 'tgr_room1', stage: afterMoveStage }),
      },
    };

    const startCutoutSpy = vi.fn().mockImplementation(async () => {
      await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      return { status: 'ready', stream: { getTracks: () => [] } };
    });
    const mockControllerFactory = () => ({
      isActive: () => false,
      start: startCutoutSpy,
      stop: vi.fn(),
      segmentFrame: vi.fn(),
      captureCutoutDataUrl: vi.fn(),
    });

    const onStageUpdated = vi.fn();
    const { rerender } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={initialStage}
        partnerName="Alex"
        api={mockApi}
        onStageUpdated={onStageUpdated}
        createCutoutController={mockControllerFactory}
      />
    );

    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Ready button is disabled until both are sharing
    expect(screen.getByRole('button', { name: /I'm ready/i })).toBeDisabled();

    // Host selects Sunset Beach and 3-Shot Strip
    fireEvent.click(screen.getByRole('button', { name: /Sunset Beach/i }));
    await waitFor(() => {
      expect(mockApi.together.updateScene).toHaveBeenCalledWith('tgr_room1', {
        sceneId: 'sunset_beach',
      });
    });

    // Host starts private preview -> shares cutout -> moves right
    fireEvent.click(screen.getByRole('button', { name: /Start private preview/i }));
    await waitFor(() => {
      expect(mockApi.together.updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { cameraState: 'previewing_privately' },
        { isGuest: false }
      );
    });
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);

    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="host"
            stage={afterPreviewStage}
            partnerName="Alex"
            api={mockApi}
            onStageUpdated={onStageUpdated}
            createCutoutController={mockControllerFactory}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Share my cutout/i }));
    await waitFor(() => {
      expect(mockApi.together.updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { shareConsentGiven: true, cameraState: 'sharing' },
        { isGuest: false }
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Move right/i }));
    await waitFor(() => {
      expect(mockApi.together.updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM, x: -0.16 } },
        { isGuest: false }
      );
    });
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
  });

  it('renders read-only scene label for guest and enables Ready only when both share', async () => {
    const bothSharingStage = makeStage({
      sceneId: 'cherry_blossom_garden',
      shotCount: 3,
      host: { cameraState: 'sharing', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
    });
    const guestReadyStage = makeStage({
      sceneId: 'cherry_blossom_garden',
      shotCount: 3,
      host: { cameraState: 'sharing', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true, ready: true },
    });

    const mockApi = {
      together: {
        updateScene: vi.fn(),
        updateParticipant: vi
          .fn()
          .mockResolvedValue({ role: 'guest', roomId: 'tgr_room1', stage: guestReadyStage }),
      },
    };

    renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="guest"
        stage={bothSharingStage}
        partnerName="Maya"
        api={mockApi}
        onStageUpdated={vi.fn()}
      />
    );

    // Guest sees active scene badge but NOT host scene selector buttons
    expect(screen.getByText(/Cherry Blossom Garden · 3-Shot Strip/i)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Shared scene options/i })).not.toBeInTheDocument();

    const readyButton = screen.getByRole('button', { name: /I'm ready/i });
    expect(readyButton).toBeEnabled();
    fireEvent.click(readyButton);

    await waitFor(() => {
      expect(mockApi.together.updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { ready: true },
        { isGuest: true }
      );
    });
  });

  it('exports single photo (1200x800) and 3-shot vertical strip (1200x2480) to Blob', async () => {
    expect(getTogetherResultDimensions(1)).toEqual({ width: 1200, height: 800 });
    expect(getTogetherResultDimensions(3)).toEqual({ width: 1200, height: 2480 });

    const singleBlob = await exportTogetherResultToBlob(makeStage({ shotCount: 1 }));
    expect(singleBlob).toBeInstanceOf(Blob);

    const stripStage = makeStage({
      shotCount: 3,
      capture: {
        phase: 'review',
        resultVersion: 3,
        shots: [0, 1, 2].map((index) => ({
          index,
          host: {
            capturedAt: '2026-12-16T05:10:00.000Z',
            transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM },
            snapshotDataUrl: null,
          },
          guest: {
            capturedAt: '2026-12-16T05:10:00.000Z',
            transform: { ...TOGETHER_DEFAULT_GUEST_TRANSFORM },
            snapshotDataUrl: null,
          },
          paired: true,
        })),
      },
    });
    const stripBlob = await exportTogetherResultToBlob(stripStage);
    expect(stripBlob).toBeInstanceOf(Blob);
  });

  it('supports countdown cancellation and manual shot capture during countdown', async () => {
    const countdownStage = makeStage({
      shotCount: 3,
      host: { cameraState: 'sharing', shareConsentGiven: true, ready: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true, ready: true },
      capture: {
        phase: 'countdown',
        countdownEndsAt: new Date(Date.now() + 60_000).toISOString(),
        activeShotIndex: 1,
        shots: [
          {
            index: 0,
            host: {
              capturedAt: '2026-12-16T05:10:00.000Z',
              transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM },
              snapshotDataUrl: null,
            },
            guest: {
              capturedAt: '2026-12-16T05:10:00.000Z',
              transform: { ...TOGETHER_DEFAULT_GUEST_TRANSFORM },
              snapshotDataUrl: null,
            },
            paired: true,
          },
          { index: 1, host: null, guest: null, paired: false },
          { index: 2, host: null, guest: null, paired: false },
        ],
        resultVersion: 1,
      },
    });

    const mockApi = {
      together: {
        cancelCountdown: vi
          .fn()
          .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: makeStage() }),
        submitShot: vi
          .fn()
          .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: countdownStage }),
      },
    };

    renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={countdownStage}
        partnerName="Alex"
        api={mockApi}
        onStageUpdated={vi.fn()}
      />
    );

    expect(screen.getByText(/Shot 2 of 3 —/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Capture shot now/i }));
    await waitFor(() => {
      expect(mockApi.together.submitShot).toHaveBeenCalledWith(
        'tgr_room1',
        { shotIndex: 1 },
        { isGuest: false }
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    await waitFor(() => {
      expect(mockApi.together.cancelCountdown).toHaveBeenCalledWith('tgr_room1', {
        isGuest: false,
      });
    });
  });

  it('gates Download and Save to Library behind mutual approval, supports retake, and isolates guest saves', async () => {
    const pairedShots = [0, 1, 2].map((index) => ({
      index,
      host: {
        capturedAt: '2026-12-16T05:10:00.000Z',
        transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM },
        snapshotDataUrl: null,
      },
      guest: {
        capturedAt: '2026-12-16T05:10:00.000Z',
        transform: { ...TOGETHER_DEFAULT_GUEST_TRANSFORM },
        snapshotDataUrl: null,
      },
      paired: true,
    }));

    const oneApprovalStage = makeStage({
      shotCount: 3,
      host: { cameraState: 'sharing', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
      capture: {
        phase: 'review',
        shots: pairedShots,
        resultVersion: 3,
        approvals: { host: true, guest: false },
        mutuallyApproved: false,
      },
    });

    const mutualStage = makeStage({
      shotCount: 3,
      host: { cameraState: 'sharing', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
      capture: {
        phase: 'review',
        shots: pairedShots,
        resultVersion: 3,
        approvals: { host: true, guest: true },
        mutuallyApproved: true,
      },
    });

    const hostApi = {
      together: {
        approveResult: vi.fn().mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: mutualStage }),
        retakeReview: vi.fn().mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: makeStage({ shotCount: 3 }) }),
      },
      photos: {
        presignBatch: vi.fn().mockRejectedValue(new Error('Storage quota full')),
      },
    };

    const { rerender } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={oneApprovalStage}
        partnerName="Alex"
        api={hostApi}
        onStageUpdated={vi.fn()}
      />
    );

    // Download & Save disabled with only one approval
    expect(screen.getByRole('button', { name: /Download/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Save to Library/i })).toBeDisabled();

    // Per-shot retake works for shot 2 (index 1)
    fireEvent.click(screen.getByRole('button', { name: /Retake shot 2/i }));
    await waitFor(() => {
      expect(hostApi.together.retakeReview).toHaveBeenCalledWith(
        'tgr_room1',
        { mode: 'single_shot', shotIndex: 1 },
        { isGuest: false }
      );
    });

    // When mutually approved, Download & Save unlock; failed Save keeps Download available
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="host"
            stage={mutualStage}
            partnerName="Alex"
            api={hostApi}
            onStageUpdated={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const downloadBtn = screen.getByRole('button', { name: /Download/i });
    const saveBtn = screen.getByRole('button', { name: /Save to Library/i });
    expect(downloadBtn).toBeEnabled();
    expect(saveBtn).toBeEnabled();

    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Storage quota full/i);
    });
    expect(downloadBtn).toBeEnabled();

    // Guest view shows Download when mutually approved, NEVER Save to Library
    const guestApi = { together: { approveResult: vi.fn(), retakeReview: vi.fn() } };
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="guest"
            stage={mutualStage}
            partnerName="Maya"
            api={guestApi}
            onStageUpdated={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByRole('button', { name: /Download/i })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Save to Library/i })).not.toBeInTheDocument();
  });

  it('fails closed to paused_error when camera or background removal fails (TOG-04)', async () => {
    const stopSpy = vi.fn();
    const pausedStage = makeStage({ host: { cameraState: 'paused_error' } });
    const mockApi = {
      together: {
        updateParticipant: vi
          .fn()
          .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: pausedStage }),
      },
    };

    const failingControllerFactory = () => ({
      isActive: () => false,
      start: vi
        .fn()
        .mockRejectedValue(
          new Error('Background removal could not start. Your raw camera was not shared.')
        ),
      stop: stopSpy,
    });

    renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={makeStage()}
        partnerName="Alex"
        api={mockApi}
        onStageUpdated={vi.fn()}
        createCutoutController={failingControllerFactory}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Start private preview/i }));

    await waitFor(() => {
      expect(mockApi.together.updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { cameraState: 'paused_error' },
        { isGuest: false }
      );
    });

    expect(stopSpy).toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/raw camera was not shared/i);
  });

  it('submits foreground cutout snapshotDataUrl when capturing and stops tracks on Turn camera off / unmount (TOG-04 & TOG-12)', async () => {
    let activeFlag = false;
    const stopSpy = vi.fn(() => {
      activeFlag = false;
    });
    const captureSpy = vi.fn(() => 'data:image/png;base64,ZmFrZS1jdXRvdXQ=');
    const controllerFactory = () => ({
      isActive: () => activeFlag,
      start: vi.fn(async () => {
        activeFlag = true;
        return { status: 'ready', stream: null };
      }),
      stop: stopSpy,
      segmentFrame: vi.fn(() => document.createElement('canvas')),
      captureCutoutDataUrl: captureSpy,
    });

    const countdownStage = makeStage({
      host: { cameraState: 'sharing', shareConsentGiven: true, ready: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true, ready: true },
      capture: {
        phase: 'countdown',
        countdownEndsAt: new Date(Date.now() + 60_000).toISOString(),
        activeShotIndex: 0,
        shots: [{ index: 0, host: null, guest: null, paired: false }],
      },
    });
    const offStage = makeStage({ host: { cameraState: 'off', shareConsentGiven: true } });

    const mockApi = {
      together: {
        updateParticipant: vi
          .fn()
          .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: countdownStage }),
        submitShot: vi
          .fn()
          .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: countdownStage }),
      },
    };

    const { rerender, unmount } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={makeStage()}
        partnerName="Alex"
        api={mockApi}
        onStageUpdated={vi.fn()}
        createCutoutController={controllerFactory}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Start private preview/i }));
    await waitFor(() => {
      expect(mockApi.together.updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { cameraState: 'previewing_privately' },
        { isGuest: false }
      );
    });

    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="host"
            stage={countdownStage}
            partnerName="Alex"
            api={mockApi}
            onStageUpdated={vi.fn()}
            createCutoutController={controllerFactory}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Capture shot now/i }));
    await waitFor(() => {
      expect(mockApi.together.submitShot).toHaveBeenCalledWith(
        'tgr_room1',
        { shotIndex: 0, snapshotDataUrl: 'data:image/png;base64,ZmFrZS1jdXRvdXQ=' },
        { isGuest: false }
      );
    });

    mockApi.together.updateParticipant.mockResolvedValueOnce({
      role: 'host',
      roomId: 'tgr_room1',
      stage: offStage,
    });
    fireEvent.click(screen.getByRole('button', { name: /Turn camera off/i }));
    await waitFor(() => {
      expect(stopSpy).toHaveBeenCalled();
    });

    unmount();
    expect(stopSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('shows reconnecting banner and requires explicit Resume private preview after interruption (TOG-12)', async () => {
    const interruptedStage = makeStage({
      guest: { cameraState: 'reconnecting', shareConsentGiven: true },
      host: { cameraState: 'sharing', shareConsentGiven: true },
    });
    const resumedStage = makeStage({
      guest: { cameraState: 'previewing_privately', shareConsentGiven: true },
      host: { cameraState: 'sharing', shareConsentGiven: true },
    });

    const resumeFromInterruption = vi
      .fn()
      .mockResolvedValue({ role: 'guest', roomId: 'tgr_room1', stage: resumedStage });
    const onStageUpdated = vi.fn();

    renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="guest"
        stage={interruptedStage}
        partnerName="Maya"
        api={{ together: { resumeFromInterruption } }}
        onStageUpdated={onStageUpdated}
      />
    );

    expect(
      screen.getByText(/Connection paused\. Resume private preview before sharing your cutout again\./i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Resume private preview/i }));
    await waitFor(() => {
      expect(resumeFromInterruption).toHaveBeenCalledWith('tgr_room1', { isGuest: true });
    });
    expect(onStageUpdated).toHaveBeenCalledWith(resumedStage);
  });

  it('requests mic permission separately, keeps photo capture working when denied, and releases mic on mute or reconnect (TOG-07)', async () => {
    const bothSharingMutedStage = makeStage({
      host: { cameraState: 'sharing', shareConsentGiven: true, micMuted: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true, micMuted: true },
    });
    const hostUnmutedStage = makeStage({
      host: { cameraState: 'sharing', shareConsentGiven: true, micMuted: false },
      guest: { cameraState: 'sharing', shareConsentGiven: true, micMuted: true },
    });
    const reconnectingStage = makeStage({
      host: { cameraState: 'reconnecting', shareConsentGiven: true, micMuted: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true, micMuted: true },
    });

    const stopVoiceSpy = vi.fn();
    let voiceActive = false;
    const startVoiceSpy = vi
      .fn()
      .mockRejectedValueOnce(
        new Error('Microphone permission was declined. You can still take photos together without voice.')
      )
      .mockImplementation(async () => {
        voiceActive = true;
        return { getTracks: () => [{ id: 'mic-1', kind: 'audio', stop: stopVoiceSpy }] };
      });
    const voiceFactory = () => ({
      isActive: () => voiceActive,
      start: startVoiceSpy,
      stop: () => {
        if (voiceActive) {
          stopVoiceSpy();
          voiceActive = false;
        }
      },
    });

    const updateParticipant = vi
      .fn()
      .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: hostUnmutedStage });
    const mockApi = {
      together: {
        updateParticipant,
      },
    };

    const { container, rerender } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={bothSharingMutedStage}
        partnerName="Alex"
        api={mockApi}
        onStageUpdated={vi.fn()}
        createVoiceController={voiceFactory}
      />
    );

    expect(startVoiceSpy).not.toHaveBeenCalled();
    const micButton = screen.getByRole('button', { name: /Mic muted/i });
    expect(micButton).toHaveAttribute('aria-pressed', 'false');

    // Declined mic permission shows non-blocking notice without flipping micMuted or blocking Ready
    fireEvent.click(micButton);
    await waitFor(() => {
      expect(container.querySelector('[data-together-mic-notice="true"]')).toHaveTextContent(
        /Microphone permission was declined\./i
      );
    });
    expect(updateParticipant).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /I'm ready/i })).toBeEnabled();

    // Granting mic permission on retry updates server participant state
    fireEvent.click(screen.getByRole('button', { name: /Mic muted/i }));
    await waitFor(() => {
      expect(updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { micMuted: false },
        { isGuest: false }
      );
    });

    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="host"
            stage={hostUnmutedStage}
            partnerName="Alex"
            api={mockApi}
            onStageUpdated={vi.fn()}
            createVoiceController={voiceFactory}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByRole('button', { name: /Mic on/i })).toHaveAttribute('aria-pressed', 'true');

    // Transitioning to reconnecting immediately releases active mic track
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="host"
            stage={reconnectingStage}
            partnerName="Alex"
            api={mockApi}
            onStageUpdated={vi.fn()}
            createVoiceController={voiceFactory}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(stopVoiceSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('lets host or guest choose, skip, and hide optional pose prompts without leaking into exported output (TOG-13)', async () => {
    const selectedStage = makeStage({ posePromptId: 'half_heart' });
    const skippedStage = makeStage({ posePromptId: 'virtual_hug' });
    const clearedStage = makeStage({ posePromptId: null });

    const updatePosePrompt = vi
      .fn()
      .mockResolvedValueOnce({ role: 'host', roomId: 'tgr_room1', stage: selectedStage })
      .mockResolvedValueOnce({ role: 'guest', roomId: 'tgr_room1', stage: skippedStage })
      .mockResolvedValueOnce({ role: 'guest', roomId: 'tgr_room1', stage: clearedStage });
    const onStageUpdated = vi.fn();

    const { rerender } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={makeStage()}
        partnerName="Alex"
        api={{ together: { updatePosePrompt } }}
        onStageUpdated={onStageUpdated}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Half Heart' }));
    await waitFor(() => {
      expect(updatePosePrompt).toHaveBeenCalledWith(
        'tgr_room1',
        { action: 'select', posePromptId: 'half_heart' },
        { isGuest: false }
      );
    });
    expect(onStageUpdated).toHaveBeenCalledWith(selectedStage);

    // Switch to guest view with active Half Heart prompt -> skip and hide
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="guest"
            stage={selectedStage}
            partnerName="Maya"
            api={{ together: { updatePosePrompt } }}
            onStageUpdated={onStageUpdated}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const activeCard = document.querySelector('[data-together-active-pose-prompt="half_heart"]');
    expect(activeCard).toHaveTextContent(/Make half a heart each\. Bring your fingertips together\./i);

    fireEvent.click(screen.getByRole('button', { name: /Skip prompt/i }));
    await waitFor(() => {
      expect(updatePosePrompt).toHaveBeenCalledWith(
        'tgr_room1',
        { action: 'skip' },
        { isGuest: true }
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Hide prompt/i }));
    await waitFor(() => {
      expect(updatePosePrompt).toHaveBeenCalledWith(
        'tgr_room1',
        { action: 'clear' },
        { isGuest: true }
      );
    });

    // Guidance never renders onto saved output canvas
    const fillTextSpy = vi.fn();
    const fakeCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      beginPath: vi.fn(),
      arc: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
      fillText: fillTextSpy,
      fillStyle: '#000000',
    };
    renderTogetherResultCanvas(fakeCtx, { stage: selectedStage });
    expect(fillTextSpy).not.toHaveBeenCalled();
  });

  it('synchronizes coordinated filters, props, and frames across preview and output canvas (TOG-14)', async () => {
    const styledStage = makeStage({
      filterId: 'warm',
      propId: 'hearts_halo',
      frameId: 'blossom_border',
    });
    const updateScene = vi
      .fn()
      .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', room: makeRoom({ stage: styledStage }) });
    const onStageUpdated = vi.fn();

    const { rerender } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={makeStage()}
        partnerName="Alex"
        api={{ together: { updateScene } }}
        onStageUpdated={onStageUpdated}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Warm Glow' }));
    await waitFor(() => {
      expect(updateScene).toHaveBeenCalledWith('tgr_room1', { filterId: 'warm' });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Heart Halo' }));
    await waitFor(() => {
      expect(updateScene).toHaveBeenCalledWith('tgr_room1', { propId: 'hearts_halo' });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Blossom Stationery' }));
    await waitFor(() => {
      expect(updateScene).toHaveBeenCalledWith('tgr_room1', { frameId: 'blossom_border' });
    });

    // Guest sees coordinated style pill without host filter/prop/frame controls
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="guest"
            stage={styledStage}
            partnerName="Maya"
            api={{ together: { updateScene } }}
            onStageUpdated={onStageUpdated}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const stylePill = document.querySelector('[data-together-active-style="true"]');
    expect(stylePill).toHaveTextContent(/Warm Glow · Heart Halo · Blossom Stationery/i);
    expect(screen.queryByRole('group', { name: /Coordinated filter options/i })).not.toBeInTheDocument();

    // Preview & final export render the coordinated filter and frame cleanly without any prompt text
    const assignedFilters = [];
    const strokeRectSpy = vi.fn();
    const fillTextSpy = vi.fn();
    let activeFilter = 'none';
    const fakeCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: strokeRectSpy,
      rect: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      beginPath: vi.fn(),
      arc: vi.fn(),
      ellipse: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      closePath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
      fillText: fillTextSpy,
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      globalAlpha: 1,
      get filter() {
        return activeFilter;
      },
      set filter(val) {
        activeFilter = val;
        assignedFilters.push(val);
      },
    };

    renderTogetherSceneCanvas(fakeCtx, { stage: styledStage });
    expect(assignedFilters.some((f) => f.includes('sepia('))).toBe(true);
    expect(strokeRectSpy).toHaveBeenCalled();
    expect(fillTextSpy).not.toHaveBeenCalled();

    strokeRectSpy.mockClear();
    renderTogetherResultCanvas(fakeCtx, { stage: { ...styledStage, shotCount: 3 } });
    expect(strokeRectSpy).toHaveBeenCalled();
    expect(fillTextSpy).not.toHaveBeenCalled();
  });

  it('starts WebRTC peer only after share consent, polls signals, and auto-reports disconnect interruption', async () => {
    let capturedPeerOptions = null;
    const startSpy = vi.fn().mockResolvedValue(undefined);
    const pollOnceSpy = vi.fn().mockResolvedValue({ signals: [], latestSeq: 0 });
    const stopPeerSpy = vi.fn();
    const peerFactory = vi.fn((options) => {
      capturedPeerOptions = options;
      return {
        attachCutoutCanvas: vi.fn(),
        attachAudioStream: vi.fn(),
        detachAudioStream: vi.fn(),
        start: startSpy,
        pollOnce: pollOnceSpy,
        stop: stopPeerSpy,
      };
    });

    const privateStage = makeStage({
      host: { cameraState: 'previewing_privately', shareConsentGiven: false },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
    });
    const sharingStage = makeStage({
      host: { cameraState: 'sharing', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
    });
    const reconnectingStage = makeStage({
      host: { cameraState: 'reconnecting', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
    });

    const reportInterruption = vi
      .fn()
      .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: reconnectingStage });
    const onStageUpdated = vi.fn();
    const mockApi = {
      together: {
        sendSignal: vi.fn(),
        pollSignals: vi.fn().mockResolvedValue({ signals: [], latestSeq: 0 }),
        reportInterruption,
      },
    };

    const { rerender, unmount } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={privateStage}
        partnerName="Alex"
        api={mockApi}
        onStageUpdated={onStageUpdated}
        createPeerController={peerFactory}
        signalPollIntervalMs={60_000}
      />
    );

    // Strictly does NOT start WebRTC peer before sharing consent
    expect(peerFactory).not.toHaveBeenCalled();

    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="host"
            stage={sharingStage}
            partnerName="Alex"
            api={mockApi}
            onStageUpdated={onStageUpdated}
            createPeerController={peerFactory}
            signalPollIntervalMs={60_000}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(peerFactory).toHaveBeenCalledTimes(1);
    });
    expect(startSpy).toHaveBeenCalledWith({ initiator: true });
    expect(pollOnceSpy).toHaveBeenCalled();

    await act(async () => {
      capturedPeerOptions.onConnectionStateChange('connected');
    });
    expect(document.querySelector('[data-together-peer-state="connected"]')).toHaveTextContent(
      'Live peer connected'
    );

    // Remote stream updates cleanly without throwing, and disconnect reports interruption
    await act(async () => {
      capturedPeerOptions.onRemoteStream({ id: 'remote-cutout-stream' });
      capturedPeerOptions.onDisconnected('failed');
    });

    await waitFor(() => {
      expect(reportInterruption).toHaveBeenCalledWith('tgr_room1', { isGuest: false });
    });
    expect(onStageUpdated).toHaveBeenCalledWith(reconnectingStage);
    expect(stopPeerSpy).toHaveBeenCalledTimes(1);

    // Moving to reconnecting stage keeps peer stopped, and unmounting never leaves an active peer open
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="host"
            stage={reconnectingStage}
            partnerName="Alex"
            api={mockApi}
            onStageUpdated={onStageUpdated}
            createPeerController={peerFactory}
            signalPollIntervalMs={60_000}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(peerFactory).toHaveBeenCalledTimes(1);

    unmount();
    expect(stopPeerSpy).toHaveBeenCalledTimes(1);
  });

  it('syncs server clock offset on mount, submits offset with shots, and shows captureDeltaMs in review', async () => {
    const serverOffsetMs = 1800;
    const getServerTime = vi.fn(async () => ({
      serverNowMs: Date.now() + serverOffsetMs,
      serverNow: new Date(Date.now() + serverOffsetMs).toISOString(),
    }));
    const submitShot = vi
      .fn()
      .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: makeStage() });

    const countdownStage = makeStage({
      host: { cameraState: 'sharing', shareConsentGiven: true, ready: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true, ready: true },
      capture: {
        phase: 'countdown',
        countdownEndsAt: new Date(Date.now() + 60_000).toISOString(),
        activeShotIndex: 0,
        shots: [{ index: 0, host: null, guest: null, paired: false, captureDeltaMs: null }],
        resultVersion: 0,
      },
    });

    const reviewStageWithDelta = makeStage({
      host: { cameraState: 'sharing', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
      capture: {
        phase: 'review',
        shots: [
          {
            index: 0,
            host: {
              capturedAt: '2026-12-16T06:00:00.000Z',
              transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM },
              snapshotDataUrl: null,
            },
            guest: {
              capturedAt: '2026-12-16T06:00:00.042Z',
              transform: { ...TOGETHER_DEFAULT_GUEST_TRANSFORM },
              snapshotDataUrl: null,
            },
            paired: true,
            captureDeltaMs: 42,
          },
        ],
        resultVersion: 1,
        approvals: { host: false, guest: false },
        mutuallyApproved: false,
      },
    });

    const { rerender } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={countdownStage}
        partnerName="Alex"
        api={{ together: { getServerTime, submitShot } }}
        onStageUpdated={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(getServerTime).toHaveBeenCalledTimes(3);
    });

    fireEvent.click(screen.getByRole('button', { name: /Capture shot now/i }));
    await waitFor(() => {
      expect(submitShot).toHaveBeenCalledWith(
        'tgr_room1',
        expect.objectContaining({
          shotIndex: 0,
          clientCapturedAtMs: expect.any(Number),
          clockOffsetMs: expect.any(Number),
        }),
        { isGuest: false }
      );
    });

    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="host"
            stage={reviewStageWithDelta}
            partnerName="Alex"
            api={{ together: { getServerTime, submitShot } }}
            onStageUpdated={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(document.querySelector('[data-together-sync-delta="true"]')).toHaveTextContent(
      'Sync: 42 ms'
    );
  });

  it('lets a signed-in guest save to their own Library on approval and keeps Download usable if save fails (TOG-11)', async () => {
    const mutualStage = makeStage({
      host: { cameraState: 'sharing', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
      capture: {
        phase: 'review',
        shots: [
          {
            index: 0,
            host: {
              capturedAt: '2026-12-16T06:10:00.000Z',
              transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM },
              snapshotDataUrl: null,
            },
            guest: {
              capturedAt: '2026-12-16T06:10:00.000Z',
              transform: { ...TOGETHER_DEFAULT_GUEST_TRANSFORM },
              snapshotDataUrl: null,
            },
            paired: true,
            captureDeltaMs: 12,
          },
        ],
        resultVersion: 1,
        approvals: { host: true, guest: true },
        mutuallyApproved: true,
      },
    });

    const presignBatch = vi
      .fn()
      .mockRejectedValueOnce(new Error('Storage quota exceeded'))
      .mockResolvedValueOnce({
        items: [{ photoId: 'guest_photo_1', uploadUrl: 'https://cdn.example/up', fields: {} }],
      });
    const uploadBinary = vi.fn().mockResolvedValue(undefined);
    const complete = vi.fn().mockResolvedValue({ photo: { id: 'guest_photo_1' } });
    const signedInGuestApi = {
      together: {},
      photos: { presignBatch, uploadBinary, complete },
    };

    const { rerender } = renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="guest"
        stage={mutualStage}
        partnerName="Maya"
        api={signedInGuestApi}
        canSaveToLibrary
        onStageUpdated={vi.fn()}
      />
    );

    const saveBtn = screen.getByRole('button', { name: /Save to Library/i });
    expect(saveBtn).toBeEnabled();

    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Storage quota exceeded/i);
    });
    expect(screen.getByRole('button', { name: /Download/i })).toBeEnabled();

    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(complete).toHaveBeenCalledWith('guest_photo_1');
    });
    expect(document.querySelector('[data-together-review-panel="true"]')).toHaveTextContent(
      /Saved to your Library\./i
    );

    // Logged-out guest keeps Download only and sees no Save to Library button
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <TogetherStagePanel
            roomId="tgr_room1"
            role="guest"
            stage={mutualStage}
            partnerName="Maya"
            api={signedInGuestApi}
            canSaveToLibrary={false}
            onStageUpdated={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(screen.queryByRole('button', { name: /Save to Library/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download/i })).toBeEnabled();
  });

  it('retains post-exit approved keepsake download after room end/leave and discards pre-approval results (TOG-12)', async () => {
    const approvedStage = makeStage({
      host: { cameraState: 'sharing', shareConsentGiven: true },
      guest: { cameraState: 'sharing', shareConsentGiven: true },
      capture: {
        phase: 'review',
        shots: [
          {
            index: 0,
            host: {
              capturedAt: '2026-12-16T06:12:00.000Z',
              transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM },
              snapshotDataUrl: null,
            },
            guest: {
              capturedAt: '2026-12-16T06:12:00.000Z',
              transform: { ...TOGETHER_DEFAULT_GUEST_TRANSFORM },
              snapshotDataUrl: null,
            },
            paired: true,
            captureDeltaMs: 18,
          },
        ],
        resultVersion: 2,
        approvals: { host: true, guest: true },
        mutuallyApproved: true,
      },
    });

    // Guest admitted with mutually approved result, then leaves -> keepsake remains downloadable
    const guestApi = {
      together: {
        submitJoinRequest: vi.fn().mockResolvedValue({
          request: {
            id: 'req_1',
            roomId: 'tgr_room1',
            guestName: 'Alex',
            status: 'pending',
            createdAt: '2026-12-16T06:30:00.000Z',
          },
        }),
        getGuestStatus: vi.fn().mockResolvedValueOnce({ status: 'open', hostDisplayName: 'Maya' }).mockResolvedValue({
          status: 'approved',
          roomId: 'tgr_room1',
          requestId: 'req_1',
          guestName: 'Alex',
          hostDisplayName: 'Maya',
          roomStatus: 'active',
          inviteStatus: 'consumed',
          stage: approvedStage,
          reason: null,
        }),
        leaveRoom: vi.fn().mockResolvedValue({ left: true, roomId: 'tgr_room1' }),
      },
    };

    const guestView = renderWithQuery(<TogetherGuestView token="tok_1234567890abcdef" api={guestApi} />);
    await waitFor(() => {
      expect(screen.getByLabelText(/Your name/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Your name/i), { target: { value: 'Alex' } });
    fireEvent.click(screen.getByRole('button', { name: /Request to join/i }));

    await waitFor(() => {
      expect(screen.getByText(/You're in with Maya!/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Leave room/i }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Leave Room' }));
    await waitFor(() => {
      expect(document.querySelector('[data-together-guest-state="left"]')).toHaveTextContent(
        /You left the Together Booth room\./i
      );
    });
    expect(document.querySelector('[data-together-post-exit-keepsake="true"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download approved photo/i })).toBeEnabled();
    guestView.unmount();

    // Host ends room BEFORE mutual approval -> no keepsake shown; host ends AFTER approval -> keepsake shown
    const activeUnapprovedRoom = makeRoom({
      id: 'tgr_unapproved',
      status: 'active',
      inviteStatus: 'consumed',
      guest: { displayName: 'Alex', joinedAt: '2026-12-16T06:10:00.000Z' },
      stage: makeStage({ host: { cameraState: 'sharing', shareConsentGiven: true } }),
    });
    const endedUnapprovedRoom = { ...activeUnapprovedRoom, status: 'ended', endedAt: '2026-12-16T06:20:00.000Z' };

    const hostApi1 = {
      together: {
        createRoom: vi.fn().mockResolvedValue({ room: activeUnapprovedRoom }),
        getRoom: vi.fn().mockResolvedValue({ room: activeUnapprovedRoom }),
        endRoom: vi.fn().mockResolvedValue({ room: endedUnapprovedRoom }),
      },
    };
    const lobby1 = renderWithQuery(<TogetherHostLobby api={hostApi1} pollIntervalMs={60_000} />);
    fireEvent.click(screen.getByRole('button', { name: /Create private invite link/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /End room/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /End room/i }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'End Room' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start a new invite/i })).toBeInTheDocument();
    });
    expect(document.querySelector('[data-together-post-exit-keepsake="true"]')).not.toBeInTheDocument();
    lobby1.unmount();

    const activeApprovedRoom = makeRoom({
      id: 'tgr_approved',
      status: 'active',
      inviteStatus: 'consumed',
      guest: { displayName: 'Alex', joinedAt: '2026-12-16T06:10:00.000Z' },
      stage: approvedStage,
    });
    const endedApprovedRoom = { ...activeApprovedRoom, status: 'ended', endedAt: '2026-12-16T06:25:00.000Z' };
    const hostApi2 = {
      together: {
        createRoom: vi.fn().mockResolvedValue({ room: activeApprovedRoom }),
        getRoom: vi.fn().mockResolvedValue({ room: activeApprovedRoom }),
        endRoom: vi.fn().mockResolvedValue({ room: endedApprovedRoom }),
      },
    };
    renderWithQuery(<TogetherHostLobby api={hostApi2} pollIntervalMs={60_000} />);
    fireEvent.click(screen.getByRole('button', { name: /Create private invite link/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /End room/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /End room/i }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'End Room' }));
    await waitFor(() => {
      expect(document.querySelector('[data-together-post-exit-keepsake="true"]')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Download approved photo/i })).toBeEnabled();
  });

  it('supports direct own-slot pointer drag, pinch scale math, and keyboard arrow nudging without moving partner (TOG-06)', async () => {
    const dragged = applyPointerDragToTransform(TOGETHER_DEFAULT_HOST_TRANSFORM, {
      dxPx: 240,
      dyPx: -80,
      stageWidthPx: 1200,
      stageHeightPx: 800,
    });
    expect(dragged).toMatchObject({ x: -0.02, y: -0.1, scale: 1 });

    const pinched = applyPinchScaleToTransform(TOGETHER_DEFAULT_HOST_TRANSFORM, {
      startDistancePx: 100,
      currentDistancePx: 250,
    });
    expect(pinched.scale).toBe(1.8);

    const updateParticipant = vi
      .fn()
      .mockResolvedValue({ role: 'host', roomId: 'tgr_room1', stage: makeStage() });

    renderWithQuery(
      <TogetherStagePanel
        roomId="tgr_room1"
        role="host"
        stage={makeStage({
          host: { cameraState: 'sharing', shareConsentGiven: true },
          guest: { cameraState: 'sharing', shareConsentGiven: true },
        })}
        partnerName="Alex"
        api={{ together: { updateParticipant } }}
        onStageUpdated={vi.fn()}
      />
    );

    const hostSlot = document.querySelector('[data-together-stage-slot="host"]');
    const guestSlot = document.querySelector('[data-together-stage-slot="guest"]');
    expect(hostSlot).toHaveAttribute('data-together-draggable-slot', 'true');
    expect(guestSlot).not.toHaveAttribute('data-together-draggable-slot');

    const dispatchPointer = (el, type, { pointerId = 1, clientX = 0, clientY = 0 } = {}) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY });
      Object.defineProperty(ev, 'pointerId', { value: pointerId });
      fireEvent(el, ev);
    };

    dispatchPointer(hostSlot, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
    dispatchPointer(hostSlot, 'pointermove', { pointerId: 1, clientX: 220, clientY: 100 });
    dispatchPointer(hostSlot, 'pointerup', { pointerId: 1, clientX: 220, clientY: 100 });

    await waitFor(() => {
      expect(updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM, x: -0.12 } },
        { isGuest: false }
      );
    });

    fireEvent.keyDown(hostSlot, { key: 'ArrowRight' });
    await waitFor(() => {
      expect(updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM, x: -0.16 } },
        { isGuest: false }
      );
    });

    fireEvent.keyDown(hostSlot, { key: '+' });
    await waitFor(() => {
      expect(updateParticipant).toHaveBeenCalledWith(
        'tgr_room1',
        { transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM, scale: 1.15 } },
        { isGuest: false }
      );
    });
  });
});
