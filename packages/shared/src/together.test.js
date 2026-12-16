import { describe, expect, it } from 'vitest';
import {
  API_ENDPOINTS,
  TOGETHER_COUNTDOWN_MS,
  TOGETHER_DEFAULT_GUEST_TRANSFORM,
  TOGETHER_DEFAULT_HOST_TRANSFORM,
  TOGETHER_FILTERS,
  TOGETHER_FRAMES,
  TOGETHER_INVITE_TTL_MS,
  TOGETHER_MAX_DISPLAY_NAME_LENGTH,
  TOGETHER_MAX_SYNC_DELTA_MS,
  TOGETHER_POSE_PROMPTS,
  TOGETHER_PROPS,
  TOGETHER_SCENES,
  TOGETHER_SIGNAL_TYPES,
  approveTogetherResultRequestSchema,
  createTogetherRoomRequestSchema,
  listTogetherSignalsQuerySchema,
  listTogetherSignalsResponseSchema,
  retakeTogetherRequestSchema,
  sendTogetherSignalRequestSchema,
  sendTogetherSignalResponseSchema,
  submitTogetherShotRequestSchema,
  redactTogetherInviteUrl,
  togetherDecisionRequestSchema,
  togetherGuestStatusResponseSchema,
  togetherInviteInfoResponseSchema,
  togetherInviteTokenParamSchema,
  togetherJoinRequestBodySchema,
  togetherJoinRequestResponseSchema,
  togetherLeaveResponseSchema,
  togetherParticipantUpdateResponseSchema,
  togetherRequestParamsSchema,
  togetherRoomIdParamSchema,
  togetherRoomResponseSchema,
  togetherTimeResponseSchema,
  updateTogetherParticipantRequestSchema,
  updateTogetherPosePromptRequestSchema,
  updateTogetherSceneRequestSchema,
} from './index.js';

describe('shared Together Booth contracts', () => {
  it('keeps invite secrets out of public and API request diagnostics', () => {
    expect(redactTogetherInviteUrl('https://example.test/together/tok_0123456789ABCDEF')).toBe(
      'https://example.test/together/[REDACTED]'
    );
    expect(redactTogetherInviteUrl('/api/together/invites/tok_0123456789ABCDEF/status')).toBe(
      '/api/together/invites/[REDACTED]/status'
    );
    expect(redactTogetherInviteUrl('/api/together/rooms')).toBe('/api/together/rooms');
  });

  it('defines expected invite TTL and endpoint builders', () => {
    expect(TOGETHER_INVITE_TTL_MS).toBe(15 * 60 * 1000);
    expect(API_ENDPOINTS.TOGETHER_BASE).toBe('/together');
    expect(API_ENDPOINTS.togetherTime()).toBe('/together/time');
    expect(TOGETHER_MAX_SYNC_DELTA_MS).toBe(150);
    expect(API_ENDPOINTS.togetherRooms()).toBe('/together/rooms');
    expect(API_ENDPOINTS.togetherRoomById('room_1')).toBe('/together/rooms/room_1');
    expect(API_ENDPOINTS.togetherRoomRevoke('room_1')).toBe('/together/rooms/room_1/revoke');
    expect(API_ENDPOINTS.togetherRoomDecision('room_1', 'req_2')).toBe(
      '/together/rooms/room_1/requests/req_2/decision'
    );
    expect(API_ENDPOINTS.togetherRoomEnd('room_1')).toBe('/together/rooms/room_1/end');
    expect(API_ENDPOINTS.togetherRoomLeave('room_1')).toBe('/together/rooms/room_1/leave');
    expect(API_ENDPOINTS.togetherRoomPosePrompt('room_1')).toBe('/together/rooms/room_1/pose-prompt');
    expect(API_ENDPOINTS.togetherRoomScene('room_1')).toBe('/together/rooms/room_1/scene');
    expect(API_ENDPOINTS.togetherRoomParticipant('room_1')).toBe(
      '/together/rooms/room_1/participant'
    );
    expect(API_ENDPOINTS.togetherRoomCaptureCancel('room_1')).toBe(
      '/together/rooms/room_1/capture/cancel'
    );
    expect(API_ENDPOINTS.togetherRoomCaptureShot('room_1')).toBe(
      '/together/rooms/room_1/capture/shot'
    );
    expect(API_ENDPOINTS.togetherRoomReviewRetake('room_1')).toBe(
      '/together/rooms/room_1/review/retake'
    );
    expect(API_ENDPOINTS.togetherRoomReviewApprove('room_1')).toBe(
      '/together/rooms/room_1/review/approve'
    );
    expect(API_ENDPOINTS.togetherRoomSignals('room_1')).toBe('/together/rooms/room_1/signals');
    expect(API_ENDPOINTS.togetherRoomSignals('room_1', { afterSeq: 4 })).toBe(
      '/together/rooms/room_1/signals?afterSeq=4'
    );
    expect(API_ENDPOINTS.togetherRoomInterrupt('room_1')).toBe('/together/rooms/room_1/interrupt');
    expect(API_ENDPOINTS.togetherRoomResume('room_1')).toBe('/together/rooms/room_1/resume');
    expect(API_ENDPOINTS.togetherInviteInfo('tok_abc1234567890123')).toBe(
      '/together/invites/tok_abc1234567890123'
    );
    expect(API_ENDPOINTS.togetherInviteJoinRequest('tok_abc1234567890123')).toBe(
      '/together/invites/tok_abc1234567890123/join-request'
    );
    expect(API_ENDPOINTS.togetherInviteStatus('tok_abc1234567890123')).toBe(
      '/together/invites/tok_abc1234567890123/status'
    );
  });

  it('validates room, invite, join-request, and decision payloads', () => {
    expect(createTogetherRoomRequestSchema.validate({}).error).toBeUndefined();
    expect(
      createTogetherRoomRequestSchema.validate({ hostDisplayName: '  Maya  ' }).value.hostDisplayName
    ).toBe('Maya');

    expect(togetherRoomIdParamSchema.validate({ roomId: 'room_123' }).error).toBeUndefined();
    expect(
      togetherRequestParamsSchema.validate({ roomId: 'room_123', requestId: 'req_456' }).error
    ).toBeUndefined();
    expect(
      togetherInviteTokenParamSchema.validate({ token: 'abcdefghijklmnop' }).error
    ).toBeUndefined();
    expect(togetherInviteTokenParamSchema.validate({ token: 'short' }).error).toBeDefined();

    const guestOk = togetherJoinRequestBodySchema.validate({ guestName: '  Alex  ' });
    expect(guestOk.error).toBeUndefined();
    expect(guestOk.value.guestName).toBe('Alex');

    const guestTooLong = togetherJoinRequestBodySchema.validate({
      guestName: 'x'.repeat(TOGETHER_MAX_DISPLAY_NAME_LENGTH + 1),
    });
    expect(guestTooLong.error).toBeDefined();

    expect(togetherDecisionRequestSchema.validate({ decision: 'approve' }).error).toBeUndefined();
    expect(togetherDecisionRequestSchema.validate({ decision: 'decline' }).error).toBeUndefined();
    expect(togetherDecisionRequestSchema.validate({ decision: 'ignore' }).error).toBeDefined();

    expect(TOGETHER_SCENES).toHaveLength(6);
    expect(
      updateTogetherSceneRequestSchema.validate({ sceneId: 'sunset_beach', shotCount: 3 }).error
    ).toBeUndefined();
    expect(
      updateTogetherSceneRequestSchema.validate({ sceneId: 'unknown_scene' }).error
    ).toBeDefined();
    expect(updateTogetherSceneRequestSchema.validate({}).error).toBeDefined();

    expect(
      updateTogetherParticipantRequestSchema.validate({
        cameraState: 'sharing',
        shareConsentGiven: true,
        transform: { x: 0.15, mirrored: true },
      }).error
    ).toBeUndefined();
    expect(
      updateTogetherParticipantRequestSchema.validate({
        transform: { scale: 3.5 },
      }).error
    ).toBeDefined();
    expect(updateTogetherParticipantRequestSchema.validate({}).error).toBeDefined();

    expect(TOGETHER_COUNTDOWN_MS).toBe(3000);
    expect(submitTogetherShotRequestSchema.validate({ shotIndex: 0 }).error).toBeUndefined();
    expect(submitTogetherShotRequestSchema.validate({ shotIndex: 3 }).error).toBeDefined();
    expect(
      retakeTogetherRequestSchema.validate({ mode: 'single_shot', shotIndex: 1 }).error
    ).toBeUndefined();
    expect(retakeTogetherRequestSchema.validate({ mode: 'single_shot' }).error).toBeDefined();
    expect(retakeTogetherRequestSchema.validate({ mode: 'restart' }).error).toBeUndefined();
    expect(
      retakeTogetherRequestSchema.validate({ mode: 'restart', shotIndex: 0 }).error
    ).toBeDefined();
    expect(
      approveTogetherResultRequestSchema.validate({ resultVersion: 1, approved: true }).error
    ).toBeUndefined();
    expect(
      approveTogetherResultRequestSchema.validate({ resultVersion: 0, approved: true }).error
    ).toBeDefined();

    expect(TOGETHER_SIGNAL_TYPES).toEqual(['offer', 'answer', 'ice_candidate']);
    expect(
      sendTogetherSignalRequestSchema.validate({
        type: 'offer',
        payload: { type: 'offer', sdp: 'v=0...' },
      }).error
    ).toBeUndefined();
    expect(
      sendTogetherSignalRequestSchema.validate({
        type: 'ice_candidate',
        payload: { candidate: 'candidate:1 1 UDP 123', sdpMid: '0', sdpMLineIndex: 0 },
      }).error
    ).toBeUndefined();
    expect(
      sendTogetherSignalRequestSchema.validate({
        type: 'offer',
        payload: { extraKey: 'forbidden' },
      }).error
    ).toBeDefined();
    expect(listTogetherSignalsQuerySchema.validate({}).value).toEqual({ afterSeq: 0 });
    expect(listTogetherSignalsQuerySchema.validate({ afterSeq: 5 }).value).toEqual({ afterSeq: 5 });
  });

  it('validates server/client DTO response schemas', () => {
    const nowIso = '2026-12-16T05:30:00.000Z';
    const expiresIso = '2026-12-16T05:45:00.000Z';
    const sampleStage = {
      sceneId: 'cozy_cafe',
      shotCount: 1,
      host: {
        displayName: 'Maya',
        cameraState: 'off',
        micMuted: true,
        shareConsentGiven: false,
        ready: false,
        transform: { ...TOGETHER_DEFAULT_HOST_TRANSFORM },
      },
      guest: {
        displayName: 'Alex',
        cameraState: 'sharing',
        micMuted: true,
        shareConsentGiven: true,
        ready: false,
        transform: { ...TOGETHER_DEFAULT_GUEST_TRANSFORM },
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
      },
    };

    expect(
      togetherRoomResponseSchema.validate({
        room: {
          id: 'room_1',
          status: 'waiting_for_guest',
          inviteToken: 'tok_0123456789abcdef',
          inviteStatus: 'open',
          inviteExpiresAt: expiresIso,
          host: { id: 'user_1', displayName: 'Maya', joinedAt: nowIso },
          guest: null,
          pendingRequest: null,
          maxParticipants: 2,
          stage: { ...sampleStage, guest: null },
          createdAt: nowIso,
          endedAt: null,
        },
      }).error
    ).toBeUndefined();

    expect(
      togetherParticipantUpdateResponseSchema.validate({
        role: 'host',
        roomId: 'room_1',
        stage: sampleStage,
      }).error
    ).toBeUndefined();

    expect(
      togetherInviteInfoResponseSchema.validate({
        invite: {
          status: 'open',
          hostDisplayName: 'Maya',
          expiresAt: expiresIso,
          canRequestEntry: true,
          reason: null,
        },
      }).error
    ).toBeUndefined();

    expect(
      togetherJoinRequestResponseSchema.validate({
        request: {
          id: 'req_1',
          roomId: 'room_1',
          guestName: 'Alex',
          status: 'pending',
          createdAt: nowIso,
        },
      }).error
    ).toBeUndefined();

    expect(
      togetherGuestStatusResponseSchema.validate({
        status: 'approved',
        roomId: 'room_1',
        requestId: 'req_1',
        guestName: 'Alex',
        hostDisplayName: 'Maya',
        roomStatus: 'active',
        inviteStatus: 'consumed',
        stage: sampleStage,
        reason: null,
      }).error
    ).toBeUndefined();

    expect(
      togetherGuestStatusResponseSchema.validate({
        status: 'cancelled',
        roomId: 'room_1',
        requestId: 'req_1',
        guestName: 'Alex',
        hostDisplayName: 'Maya',
        roomStatus: 'waiting_for_guest',
        inviteStatus: 'revoked',
        stage: null,
        reason: 'The host revoked this invitation.',
      }).error
    ).toBeUndefined();

    expect(
      togetherLeaveResponseSchema.validate({
        left: true,
        roomId: 'room_1',
      }).error
    ).toBeUndefined();

    expect(
      sendTogetherSignalResponseSchema.validate({
        signal: {
          seq: 1,
          fromRole: 'host',
          type: 'offer',
          payload: { type: 'offer', sdp: 'v=0' },
          createdAt: nowIso,
        },
      }).error
    ).toBeUndefined();

    expect(
      listTogetherSignalsResponseSchema.validate({
        signals: [
          {
            seq: 2,
            fromRole: 'guest',
            type: 'answer',
            payload: { type: 'answer', sdp: 'v=0' },
            createdAt: nowIso,
          },
        ],
        latestSeq: 2,
      }).error
    ).toBeUndefined();

    expect(TOGETHER_POSE_PROMPTS).toHaveLength(5);
    expect(
      updateTogetherPosePromptRequestSchema.validate({
        action: 'select',
        posePromptId: 'half_heart',
      }).error
    ).toBeUndefined();
    expect(updateTogetherPosePromptRequestSchema.validate({ action: 'skip' }).error).toBeUndefined();
    expect(updateTogetherPosePromptRequestSchema.validate({ action: 'clear' }).error).toBeUndefined();
    expect(
      updateTogetherPosePromptRequestSchema.validate({
        action: 'select',
        posePromptId: 'unknown_pose',
      }).error
    ).toBeDefined();
    expect(
      updateTogetherPosePromptRequestSchema.validate({
        action: 'skip',
        posePromptId: 'half_heart',
      }).error
    ).toBeDefined();

    expect(TOGETHER_FILTERS.length).toBeGreaterThanOrEqual(6);
    expect(TOGETHER_PROPS.length).toBeGreaterThanOrEqual(5);
    expect(TOGETHER_FRAMES.length).toBeGreaterThanOrEqual(5);
    expect(
      updateTogetherSceneRequestSchema.validate({
        filterId: 'warm',
        propId: 'hearts_halo',
        frameId: 'blossom_border',
      }).error
    ).toBeUndefined();
    expect(
      updateTogetherSceneRequestSchema.validate({
        filterId: 'invalid_filter',
      }).error
    ).toBeDefined();

    expect(
      togetherTimeResponseSchema.validate({
        serverNowMs: 1765862400000,
        serverNow: nowIso,
      }).error
    ).toBeUndefined();
    expect(
      submitTogetherShotRequestSchema.validate({
        shotIndex: 0,
        clientCapturedAtMs: 1765862400000,
        clockOffsetMs: -125,
      }).error
    ).toBeUndefined();
  });
});
