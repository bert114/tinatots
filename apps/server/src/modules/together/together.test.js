import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUOTA_BYTES,
  TOGETHER_INVITE_TTL_MS,
  listTogetherSignalsResponseSchema,
  sendTogetherSignalResponseSchema,
  togetherGuestStatusResponseSchema,
  togetherInviteInfoResponseSchema,
  togetherJoinRequestResponseSchema,
  togetherLeaveResponseSchema,
  togetherParticipantUpdateResponseSchema,
  togetherRoomResponseSchema,
} from '@photostudio/shared';
import { createApp } from '../../app.js';
import { createTogetherService } from './together.service.js';
import { createTogetherStore } from './together.store.js';

function createMemoryUsersRepo() {
  const rows = new Map();
  return {
    async findById(id) {
      return rows.get(id) ?? null;
    },
    async ensureUser({ id, email, username }) {
      const existing = rows.get(id);
      if (existing) {
        return existing;
      }
      const created = {
        id,
        email: email ?? null,
        username: username ?? (id === 'user_host' ? 'Maya' : 'OtherUser'),
        storage_used_bytes: '0',
        storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
        created_at: new Date('2026-12-16T05:00:00.000Z'),
        updated_at: new Date('2026-12-16T05:00:00.000Z'),
      };
      rows.set(id, created);
      return created;
    },
  };
}

function createTestContext({ startTimeMs = Date.parse('2026-12-16T05:00:00.000Z') } = {}) {
  let currentMs = startTimeMs;
  const now = () => currentMs;
  const togetherStore = createTogetherStore({ now });
  const togetherService = createTogetherService({ store: togetherStore, now });

  const app = createApp({
    usersRepo: createMemoryUsersRepo(),
    togetherStore,
    togetherService,
    authMiddleware: (_req, _res, next) => next(),
    getAuthFn: (req) => {
      const testUser = req.headers['x-test-user-id'];
      return typeof testUser === 'string' && testUser ? { userId: testUser } : { userId: null };
    },
    canFetchClerkProfile: false,
    checkDb: async () => ({ connected: true, migrationsApplied: 1 }),
  });

  return {
    app,
    advanceTime(ms) {
      currentMs += ms;
    },
  };
}

describe('Together Booth API (/api/together, TOG-01 & TOG-02)', () => {
  it('returns 401 UNAUTHORIZED when logged-out callers access host room endpoints', async () => {
    const { app } = createTestContext();

    const createRes = await request(app).post('/api/together/rooms').send({});
    expect(createRes.status).toBe(401);
    expect(createRes.body.error.code).toBe('UNAUTHORIZED');

    const getRes = await request(app).get('/api/together/rooms/tgr_missing');
    expect(getRes.status).toBe(401);

    const revokeRes = await request(app).post('/api/together/rooms/tgr_missing/revoke');
    expect(revokeRes.status).toBe(401);

    const decideRes = await request(app)
      .post('/api/together/rooms/tgr_missing/requests/req_1/decision')
      .send({ decision: 'approve' });
    expect(decideRes.status).toBe(401);

    const endRes = await request(app).post('/api/together/rooms/tgr_missing/end');
    expect(endRes.status).toBe(401);
  });

  it('prevents another authenticated user from managing someone else’s room', async () => {
    const { app } = createTestContext();
    const createRes = await request(app)
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });
    expect(createRes.status).toBe(201);

    const roomId = createRes.body.room.id;

    const getOther = await request(app)
      .get(`/api/together/rooms/${roomId}`)
      .set('x-test-user-id', 'user_stranger');
    expect(getOther.status).toBe(403);

    const revokeOther = await request(app)
      .post(`/api/together/rooms/${roomId}/revoke`)
      .set('x-test-user-id', 'user_stranger');
    expect(revokeOther.status).toBe(403);

    const endOther = await request(app)
      .post(`/api/together/rooms/${roomId}/end`)
      .set('x-test-user-id', 'user_stranger');
    expect(endOther.status).toBe(403);
  });

  it('admits one approved guest, consumes the invite, blocks a third device, and isolates guest cookies from Library', async () => {
    const { app } = createTestContext();
    const hostAgent = request.agent(app);
    const guestAgent = request.agent(app);
    const thirdDeviceAgent = request.agent(app);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });

    expect(createRes.status).toBe(201);
    expect(togetherRoomResponseSchema.validate(createRes.body).error).toBeUndefined();

    const { id: roomId, inviteToken } = createRes.body.room;
    expect(inviteToken).toBeTruthy();

    const statusUrl = `/api/together/invites/${inviteToken}/status`;
    const hostStatus = await hostAgent.get(statusUrl).set('x-test-user-id', 'user_host');
    expect(togetherGuestStatusResponseSchema.validate(hostStatus.body).error).toBeUndefined();
    expect(hostStatus.body).toMatchObject({ status: 'hosting', roomId, stage: null });
    const visitor = await thirdDeviceAgent.get(statusUrl).set('x-test-user-id', 'user_other');
    expect(visitor.body).toMatchObject({ status: 'open', stage: null });

    // Guest opens invite without any Clerk session
    const inviteRes = await guestAgent.get(`/api/together/invites/${inviteToken}`);
    expect(inviteRes.status).toBe(200);
    expect(togetherInviteInfoResponseSchema.validate(inviteRes.body).error).toBeUndefined();
    expect(inviteRes.body.invite).toMatchObject({
      status: 'open',
      hostDisplayName: 'Maya',
      canRequestEntry: true,
    });

    // Guest requests entry
    const joinRes = await guestAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'Alex' });
    expect(joinRes.status).toBe(201);
    expect(togetherJoinRequestResponseSchema.validate(joinRes.body).error).toBeUndefined();
    expect(joinRes.headers['set-cookie'][0]).toMatch(/Path=\/api\/together;.*HttpOnly; SameSite=Lax/);
    const requestId = joinRes.body.request.id;
    const waiting = await guestAgent.get(statusUrl);
    expect(waiting.body).toMatchObject({ status: 'pending', roomId, requestId, stage: null });

    // Concurrent pending request from a 3rd device is blocked while host reviews
    const thirdPendingRes = await thirdDeviceAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'ThirdPerson' });
    expect(thirdPendingRes.status).toBe(409);
    expect(thirdPendingRes.body.error.code).toBe('JOIN_REQUEST_PENDING');

    // Host polls room and sees pending request
    const hostRoomRes = await hostAgent
      .get(`/api/together/rooms/${roomId}`)
      .set('x-test-user-id', 'user_host');
    expect(hostRoomRes.status).toBe(200);
    expect(hostRoomRes.body.room.pendingRequest).toMatchObject({
      id: requestId,
      guestName: 'Alex',
      status: 'pending',
    });

    // Host approves guest -> invite consumed, room locked to 2 participants
    const approveRes = await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${requestId}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'approve' });
    expect(approveRes.status).toBe(200);
    expect(togetherRoomResponseSchema.validate(approveRes.body).error).toBeUndefined();
    expect(approveRes.body.room).toMatchObject({
      status: 'active',
      inviteStatus: 'consumed',
      inviteToken: null,
      maxParticipants: 2,
      guest: { displayName: 'Alex' },
      pendingRequest: null,
    });

    // Approved guest polls status and sees approved
    const guestStatusRes = await guestAgent.get(`/api/together/invites/${inviteToken}/status`);
    expect(guestStatusRes.status).toBe(200);
    expect(guestStatusRes.headers['cache-control']).toBe('private, no-store');
    expect(togetherGuestStatusResponseSchema.validate(guestStatusRes.body).error).toBeUndefined();
    expect(guestStatusRes.body).toMatchObject({
      status: 'approved',
      roomId,
      guestName: 'Alex',
      hostDisplayName: 'Maya',
      roomStatus: 'active',
      inviteStatus: 'consumed',
    });

    // Third device cannot view open invite or join once consumed
    const thirdInfoRes = await thirdDeviceAgent.get(`/api/together/invites/${inviteToken}`);
    expect(thirdInfoRes.status).toBe(200);
    expect(thirdInfoRes.body.invite).toMatchObject({
      status: 'consumed',
      canRequestEntry: false,
    });

    const thirdJoinRes = await thirdDeviceAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'ThirdPerson' });
    expect(thirdJoinRes.status).toBe(409);
    expect(thirdJoinRes.body.error.code).toBe('ROOM_FULL');

    const thirdStatusRes = await thirdDeviceAgent.get(`/api/together/invites/${inviteToken}/status`);
    expect(thirdStatusRes.status).toBe(200);
    expect(thirdStatusRes.body).toMatchObject({ status: 'unavailable', stage: null });
    const ownerReturn = await hostAgent.get(statusUrl).set('x-test-user-id', 'user_host');
    expect(ownerReturn.body).toMatchObject({ status: 'hosting', roomStatus: 'active', stage: null });
    const strangerReturn = await thirdDeviceAgent.get(statusUrl).set('x-test-user-id', 'user_other');
    expect(strangerReturn.body).toMatchObject({ status: 'unavailable', stage: null });

    // Guest cookie grants zero access to host Library or Albums
    const photosRes = await guestAgent.get('/api/photos');
    expect(photosRes.status).toBe(401);
    const albumsRes = await guestAgent.get('/api/albums');
    expect(albumsRes.status).toBe(401);

    // Approved guest leaves cleanly and room ends
    const leaveRes = await guestAgent.post(`/api/together/rooms/${roomId}/leave`);
    expect(leaveRes.status).toBe(200);
    expect(togetherLeaveResponseSchema.validate(leaveRes.body).error).toBeUndefined();
    expect(leaveRes.body).toEqual({ left: true, roomId });

    const roomAfterLeave = await hostAgent
      .get(`/api/together/rooms/${roomId}`)
      .set('x-test-user-id', 'user_host');
    expect(roomAfterLeave.status).toBe(200);
    expect(roomAfterLeave.body.room.status).toBe('ended');
  });

  it('supports host declining a request, revoking an unused link, and ending a room', async () => {
    const { app } = createTestContext();
    const hostAgent = request.agent(app);
    const declinedGuest = request.agent(app);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });
    const { id: roomId, inviteToken } = createRes.body.room;

    const joinRes = await declinedGuest
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'WrongGuest' });
    const requestId = joinRes.body.request.id;

    const declineRes = await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${requestId}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'decline' });
    expect(declineRes.status).toBe(200);
    expect(declineRes.body.room.inviteStatus).toBe('open');
    expect(declineRes.body.room.pendingRequest).toBeNull();

    const declinedStatus = await declinedGuest.get(`/api/together/invites/${inviteToken}/status`);
    expect(declinedStatus.status).toBe(200);
    expect(declinedStatus.body.status).toBe('declined');

    // Host revokes unused invite while a second guest request is pending
    const waitingGuest = request.agent(app);
    const waitingJoinRes = await waitingGuest
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'WaitingGuest' });
    expect(waitingJoinRes.status).toBe(201);

    const revokeRes = await hostAgent
      .post(`/api/together/rooms/${roomId}/revoke`)
      .set('x-test-user-id', 'user_host');
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.room.inviteStatus).toBe('revoked');

    const cancelledStatus = await waitingGuest.get(`/api/together/invites/${inviteToken}/status`);
    expect(cancelledStatus.status).toBe(200);
    expect(togetherGuestStatusResponseSchema.validate(cancelledStatus.body).error).toBeUndefined();
    expect(cancelledStatus.body).toMatchObject({
      status: 'cancelled',
      inviteStatus: 'revoked',
      reason: 'The host revoked this invitation.',
    });

    const inviteAfterRevoke = await request(app).get(`/api/together/invites/${inviteToken}`);
    expect(inviteAfterRevoke.status).toBe(200);
    expect(inviteAfterRevoke.body.invite).toMatchObject({
      status: 'revoked',
      canRequestEntry: false,
    });

    const joinAfterRevoke = await request(app)
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'LateGuest' });
    expect(joinAfterRevoke.status).toBe(410);
    expect(joinAfterRevoke.body.error.code).toBe('INVITE_REVOKED');

    // Host ends room
    const endRes = await hostAgent
      .post(`/api/together/rooms/${roomId}/end`)
      .set('x-test-user-id', 'user_host');
    expect(endRes.status).toBe(200);
    expect(endRes.body.room.status).toBe('ended');
  });

  it('expires unused invitations after 15 minutes and rejects entry requests', async () => {
    const ctx = createTestContext();
    const hostAgent = request.agent(ctx.app);
    const guestAgent = request.agent(ctx.app);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({});
    const { id: roomId, inviteToken } = createRes.body.room;

    // Guest submits request while invite is still valid
    const joinRes = await guestAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'Alex' });
    expect(joinRes.status).toBe(201);
    const requestId = joinRes.body.request.id;

    // Advance clock past 15 minutes
    ctx.advanceTime(TOGETHER_INVITE_TTL_MS + 1000);

    const infoAfterExpiry = await request(ctx.app).get(`/api/together/invites/${inviteToken}`);
    expect(infoAfterExpiry.status).toBe(200);
    expect(infoAfterExpiry.body.invite).toMatchObject({
      status: 'expired',
      canRequestEntry: false,
    });

    const approveAfterExpiry = await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${requestId}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'approve' });
    expect(approveAfterExpiry.status).toBe(410);
    expect(approveAfterExpiry.body.error.code).toBe('INVITE_EXPIRED');

    const newJoinAfterExpiry = await request(ctx.app)
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'NewGuest' });
    expect(newJoinAfterExpiry.status).toBe(410);
    expect(newJoinAfterExpiry.body.error.code).toBe('INVITE_EXPIRED');
  });

  it('enforces scene ownership, consent-before-sharing, own-slot framing, and readiness reset rules', async () => {
    const { app } = createTestContext();
    const hostAgent = request.agent(app);
    const guestAgent = request.agent(app);
    const thirdAgent = request.agent(app);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });
    const { id: roomId, inviteToken } = createRes.body.room;

    // Guest cannot update participant controls before approval
    const joinRes = await guestAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'Alex' });
    const requestId = joinRes.body.request.id;

    const pendingStatusRes = await guestAgent.get(`/api/together/invites/${inviteToken}/status`);
    expect(pendingStatusRes.body.stage).toBeNull();

    const preApprovePatch = await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ cameraState: 'previewing_privately' });
    expect(preApprovePatch.status).toBe(403);

    // Host approves guest
    await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${requestId}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'approve' });

    // Unauthenticated caller & 3rd device are rejected on scene & participant routes
    const unauthScene = await request(app)
      .patch(`/api/together/rooms/${roomId}/scene`)
      .send({ sceneId: 'sunset_beach' });
    expect(unauthScene.status).toBe(401);

    const guestSceneAttempt = await guestAgent
      .patch(`/api/together/rooms/${roomId}/scene`)
      .send({ sceneId: 'sunset_beach' });
    expect(guestSceneAttempt.status).toBe(401);

    const otherUserSceneAttempt = await thirdAgent
      .patch(`/api/together/rooms/${roomId}/scene`)
      .set('x-test-user-id', 'user_stranger')
      .send({ sceneId: 'sunset_beach' });
    expect(otherUserSceneAttempt.status).toBe(403);

    const unauthParticipant = await request(app)
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ cameraState: 'previewing_privately' });
    expect(unauthParticipant.status).toBe(401);

    const thirdParticipant = await thirdAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_stranger')
      .send({ cameraState: 'previewing_privately' });
    expect(thirdParticipant.status).toBe(403);

    // Sharing requires explicit shareConsentGiven: true
    const shareWithoutConsent = await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ cameraState: 'sharing' });
    expect(shareWithoutConsent.status).toBe(400);
    expect(shareWithoutConsent.body.error.code).toBe('SHARE_CONSENT_REQUIRED');

    // Host starts previewing and then shares with consent
    const hostShareRes = await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ shareConsentGiven: true, cameraState: 'sharing' });
    expect(hostShareRes.status).toBe(200);
    expect(togetherParticipantUpdateResponseSchema.validate(hostShareRes.body).error).toBeUndefined();
    expect(hostShareRes.body.role).toBe('host');

    // Cannot mark Ready until BOTH participants are sharing
    const earlyReadyRes = await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    expect(earlyReadyRes.status).toBe(409);
    expect(earlyReadyRes.body.error.code).toBe('PARTICIPANTS_NOT_SHARING');

    // Guest consents and shares, and adjusts own framing
    const guestShareRes = await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({
        shareConsentGiven: true,
        cameraState: 'sharing',
        transform: { x: 0.08, scale: 1.2, mirrored: true },
      });
    expect(guestShareRes.status).toBe(200);
    expect(guestShareRes.body.role).toBe('guest');
    expect(guestShareRes.body.stage.guest.transform).toEqual({
      x: 0.08,
      y: 0,
      scale: 1.2,
      mirrored: true,
    });

    // Both mark Ready
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    const bothReadyRes = await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ ready: true });
    expect(bothReadyRes.body.stage.host.ready).toBe(true);
    expect(bothReadyRes.body.stage.guest.ready).toBe(true);

    // Changing framing clears BOTH ready flags
    const moveHostRes = await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ transform: { x: -0.05 } });
    expect(moveHostRes.status).toBe(200);
    expect(moveHostRes.body.stage.host.ready).toBe(false);
    expect(moveHostRes.body.stage.guest.ready).toBe(false);

    // Re-ready both, then change scene -> clears both ready flags and syncs to guest polling
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ ready: true });

    const sceneRes = await hostAgent
      .patch(`/api/together/rooms/${roomId}/scene`)
      .set('x-test-user-id', 'user_host')
      .send({ sceneId: 'cherry_blossom_garden', shotCount: 3 });
    expect(sceneRes.status).toBe(200);
    expect(sceneRes.body.room.stage).toMatchObject({
      sceneId: 'cherry_blossom_garden',
      shotCount: 3,
      host: { ready: false },
      guest: { ready: false },
    });

    const guestPolled = await guestAgent.get(`/api/together/invites/${inviteToken}/status`);
    expect(guestPolled.status).toBe(200);
    expect(togetherGuestStatusResponseSchema.validate(guestPolled.body).error).toBeUndefined();
    expect(guestPolled.body.stage).toMatchObject({
      sceneId: 'cherry_blossom_garden',
      shotCount: 3,
      host: { transform: { x: -0.05 }, ready: false },
      guest: { transform: { x: 0.08, scale: 1.2, mirrored: true }, ready: false },
    });

    // Reset transform restores default guest framing
    const resetRes = await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ resetTransform: true });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.stage.guest.transform).toEqual({
      x: 0.22,
      y: 0,
      scale: 1,
      mirrored: false,
    });

    // Leaving 'sharing' clears readiness if previously ready
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ ready: true });

    const pauseRes = await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ cameraState: 'paused_error' });
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.stage.host.ready).toBe(false);
    expect(pauseRes.body.stage.guest.ready).toBe(false);
  });

  it('runs countdown, paired 3-shot strip capture, single-shot retake, and versioned mutual approval (TOG-08 to TOG-10)', async () => {
    const ctx = createTestContext();
    const hostAgent = request.agent(ctx.app);
    const guestAgent = request.agent(ctx.app);
    const strangerAgent = request.agent(ctx.app);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });
    const { id: roomId, inviteToken } = createRes.body.room;

    const joinRes = await guestAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'Alex' });
    await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${joinRes.body.request.id}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'approve' });

    // Host picks 3-shot strip; both consent & share
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/scene`)
      .set('x-test-user-id', 'user_host')
      .send({ shotCount: 3 });
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ shareConsentGiven: true, cameraState: 'sharing' });
    await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ shareConsentGiven: true, cameraState: 'sharing' });

    // Both ready starts countdown for shot 0
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    const countdownRes = await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ ready: true });
    expect(countdownRes.status).toBe(200);
    expect(countdownRes.body.stage.capture).toMatchObject({
      phase: 'countdown',
      activeShotIndex: 0,
    });

    // Host submits partial shot 0, then guest cancels countdown -> partial shot discarded & fresh ready required
    await hostAgent
      .post(`/api/together/rooms/${roomId}/capture/shot`)
      .set('x-test-user-id', 'user_host')
      .send({ shotIndex: 0 });
    const cancelRes = await guestAgent.post(`/api/together/rooms/${roomId}/capture/cancel`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.stage.capture.phase).toBe('posing');
    expect(cancelRes.body.stage.capture.shots[0]).toMatchObject({
      index: 0,
      host: null,
      guest: null,
      paired: false,
    });
    expect(cancelRes.body.stage.host.ready).toBe(false);
    expect(cancelRes.body.stage.guest.ready).toBe(false);

    // Re-ready both and complete all 3 shot pairs in order
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ ready: true });

    // Wrong shot index is rejected
    const wrongShot = await hostAgent
      .post(`/api/together/rooms/${roomId}/capture/shot`)
      .set('x-test-user-id', 'user_host')
      .send({ shotIndex: 2 });
    expect(wrongShot.status).toBe(409);
    expect(wrongShot.body.error.code).toBe('INVALID_SHOT_INDEX');

    // Pair shots 0, 1, 2
    for (let idx = 0; idx < 3; idx += 1) {
      await hostAgent
        .post(`/api/together/rooms/${roomId}/capture/shot`)
        .set('x-test-user-id', 'user_host')
        .send({ shotIndex: idx });
      const pairRes = await guestAgent
        .post(`/api/together/rooms/${roomId}/capture/shot`)
        .send({ shotIndex: idx });
      if (idx < 2) {
        expect(pairRes.body.stage.capture.phase).toBe('countdown');
        expect(pairRes.body.stage.capture.activeShotIndex).toBe(idx + 1);
      } else {
        expect(pairRes.body.stage.capture.phase).toBe('review');
        expect(pairRes.body.stage.capture.shots.every((s) => s.paired)).toBe(true);
      }
    }

    // 3rd device cannot retake or approve
    const strangerApprove = await strangerAgent
      .post(`/api/together/rooms/${roomId}/review/approve`)
      .set('x-test-user-id', 'user_stranger')
      .send({ resultVersion: 3, approved: true });
    expect(strangerApprove.status).toBe(403);

    // Host approves version 3 alone -> mutuallyApproved stays false
    const hostApproveOne = await hostAgent
      .post(`/api/together/rooms/${roomId}/review/approve`)
      .set('x-test-user-id', 'user_host')
      .send({ resultVersion: 3, approved: true });
    expect(hostApproveOne.status).toBe(200);
    expect(hostApproveOne.body.stage.capture.approvals).toEqual({ host: true, guest: false });
    expect(hostApproveOne.body.stage.capture.mutuallyApproved).toBe(false);

    // Guest retakes middle shot (index 1): shots 0 & 2 preserved, approvals cleared, resultVersion bumped
    const retakeMidRes = await guestAgent
      .post(`/api/together/rooms/${roomId}/review/retake`)
      .send({ mode: 'single_shot', shotIndex: 1 });
    expect(retakeMidRes.status).toBe(200);
    expect(retakeMidRes.body.stage.capture).toMatchObject({
      phase: 'posing',
      retakingShotIndex: 1,
      resultVersion: 4,
      approvals: { host: false, guest: false },
      mutuallyApproved: false,
    });
    expect(retakeMidRes.body.stage.capture.shots[0].paired).toBe(true);
    expect(retakeMidRes.body.stage.capture.shots[1].paired).toBe(false);
    expect(retakeMidRes.body.stage.capture.shots[2].paired).toBe(true);

    // Stale approval fails while in posing / wrong version
    const staleApprove = await hostAgent
      .post(`/api/together/rooms/${roomId}/review/approve`)
      .set('x-test-user-id', 'user_host')
      .send({ resultVersion: 3, approved: true });
    expect(staleApprove.status).toBe(409);

    // Re-ready both to recapture ONLY shot 1
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    const retakeCountdown = await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ ready: true });
    expect(retakeCountdown.body.stage.capture).toMatchObject({
      phase: 'countdown',
      activeShotIndex: 1,
    });

    await hostAgent
      .post(`/api/together/rooms/${roomId}/capture/shot`)
      .set('x-test-user-id', 'user_host')
      .send({ shotIndex: 1 });
    const backToReview = await guestAgent
      .post(`/api/together/rooms/${roomId}/capture/shot`)
      .send({ shotIndex: 1 });
    expect(backToReview.body.stage.capture).toMatchObject({
      phase: 'review',
      resultVersion: 5,
      mutuallyApproved: false,
    });

    // Stale version 3 is rejected with STALE_RESULT_VERSION
    const staleVersionRes = await hostAgent
      .post(`/api/together/rooms/${roomId}/review/approve`)
      .set('x-test-user-id', 'user_host')
      .send({ resultVersion: 3, approved: true });
    expect(staleVersionRes.status).toBe(409);
    expect(staleVersionRes.body.error.code).toBe('STALE_RESULT_VERSION');

    // Both approve version 5 -> mutuallyApproved true
    await hostAgent
      .post(`/api/together/rooms/${roomId}/review/approve`)
      .set('x-test-user-id', 'user_host')
      .send({ resultVersion: 5, approved: true });
    const mutualRes = await guestAgent
      .post(`/api/together/rooms/${roomId}/review/approve`)
      .send({ resultVersion: 5, approved: true });
    expect(mutualRes.status).toBe(200);
    expect(togetherParticipantUpdateResponseSchema.validate(mutualRes.body).error).toBeUndefined();
    expect(mutualRes.body.stage.capture.mutuallyApproved).toBe(true);
  });

  it('relays ephemeral signals between the original pair only, handles interruption mid-strip, and requires explicit resume (TOG-03 & TOG-12)', async () => {
    const ctx = createTestContext();
    const hostAgent = request.agent(ctx.app);
    const guestAgent = request.agent(ctx.app);
    const thirdAgent = request.agent(ctx.app);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });
    const { id: roomId, inviteToken } = createRes.body.room;

    const joinRes = await guestAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'Alex' });
    await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${joinRes.body.request.id}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'approve' });

    // Host sends offer; guest polls and sees it; host polling sees empty (only partner's signals)
    const offerRes = await hostAgent
      .post(`/api/together/rooms/${roomId}/signals`)
      .set('x-test-user-id', 'user_host')
      .send({ type: 'offer', payload: { type: 'offer', sdp: 'v=0-host-offer' } });
    expect(offerRes.status).toBe(201);
    expect(sendTogetherSignalResponseSchema.validate(offerRes.body).error).toBeUndefined();

    const guestPoll1 = await guestAgent.get(`/api/together/rooms/${roomId}/signals?afterSeq=0`);
    expect(guestPoll1.status).toBe(200);
    expect(listTogetherSignalsResponseSchema.validate(guestPoll1.body).error).toBeUndefined();
    expect(guestPoll1.body.signals).toHaveLength(1);
    expect(guestPoll1.body.signals[0]).toMatchObject({
      seq: 1,
      fromRole: 'host',
      type: 'offer',
    });

    const hostSelfPoll = await hostAgent
      .get(`/api/together/rooms/${roomId}/signals`)
      .set('x-test-user-id', 'user_host');
    expect(hostSelfPoll.status).toBe(200);
    expect(hostSelfPoll.body.signals).toHaveLength(0);

    // Guest sends answer; cursor afterSeq=1 filters older signals
    await guestAgent
      .post(`/api/together/rooms/${roomId}/signals`)
      .send({ type: 'answer', payload: { type: 'answer', sdp: 'v=0-guest-answer' } });
    const hostPoll = await hostAgent
      .get(`/api/together/rooms/${roomId}/signals?afterSeq=0`)
      .set('x-test-user-id', 'user_host');
    expect(hostPoll.body.signals).toHaveLength(1);
    expect(hostPoll.body.signals[0].fromRole).toBe('guest');

    const guestPollCursor = await guestAgent.get(
      `/api/together/rooms/${roomId}/signals?afterSeq=1`
    );
    expect(guestPollCursor.body.signals).toHaveLength(0);

    // 3rd device or unauthenticated caller is blocked from signaling and interrupt/resume
    const unauthSignal = await request(ctx.app).get(`/api/together/rooms/${roomId}/signals`);
    expect(unauthSignal.status).toBe(401);

    const thirdSignal = await thirdAgent
      .get(`/api/together/rooms/${roomId}/signals`)
      .set('x-test-user-id', 'user_stranger');
    expect(thirdSignal.status).toBe(403);

    const thirdInterrupt = await thirdAgent
      .post(`/api/together/rooms/${roomId}/interrupt`)
      .set('x-test-user-id', 'user_stranger');
    expect(thirdInterrupt.status).toBe(403);

    // Resume fails if not currently interrupted
    const prematureResume = await guestAgent.post(`/api/together/rooms/${roomId}/resume`);
    expect(prematureResume.status).toBe(409);
    expect(prematureResume.body.error.code).toBe('NOT_INTERRUPTED');

    // Start 3-shot strip, pair shot 0, submit partial shot 1, then guest interrupts
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/scene`)
      .set('x-test-user-id', 'user_host')
      .send({ shotCount: 3 });
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ shareConsentGiven: true, cameraState: 'sharing' });
    await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ shareConsentGiven: true, cameraState: 'sharing', micMuted: false });
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    const readyRes = await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ ready: true });
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.stage.capture.phase).toBe('countdown');

    await hostAgent
      .post(`/api/together/rooms/${roomId}/capture/shot`)
      .set('x-test-user-id', 'user_host')
      .send({ shotIndex: 0 });
    await guestAgent.post(`/api/together/rooms/${roomId}/capture/shot`).send({ shotIndex: 0 });
    await hostAgent
      .post(`/api/together/rooms/${roomId}/capture/shot`)
      .set('x-test-user-id', 'user_host')
      .send({ shotIndex: 1 });

    const interruptRes = await guestAgent.post(`/api/together/rooms/${roomId}/interrupt`);
    expect(interruptRes.status).toBe(200);
    expect(interruptRes.body.stage.guest.cameraState).toBe('reconnecting');
    expect(interruptRes.body.stage.guest.micMuted).toBe(true);
    expect(interruptRes.body.stage.host.ready).toBe(false);
    expect(interruptRes.body.stage.guest.ready).toBe(false);
    expect(interruptRes.body.stage.capture.phase).toBe('posing');
    expect(interruptRes.body.stage.capture.shots[0].paired).toBe(true);
    expect(interruptRes.body.stage.capture.shots[1]).toMatchObject({
      index: 1,
      host: null,
      guest: null,
      paired: false,
    });

    // Buffered signals were cleared on interrupt
    const postInterruptPoll = await hostAgent
      .get(`/api/together/rooms/${roomId}/signals?afterSeq=0`)
      .set('x-test-user-id', 'user_host');
    expect(postInterruptPoll.body.signals).toHaveLength(0);

    // Explicit resume moves guest to previewing_privately (never directly to sharing) and keeps mic muted
    const resumeRes = await guestAgent.post(`/api/together/rooms/${roomId}/resume`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.stage.guest.cameraState).toBe('previewing_privately');
    expect(resumeRes.body.stage.guest.micMuted).toBe(true);

    // Ending room clears buffered signals
    await hostAgent
      .post(`/api/together/rooms/${roomId}/signals`)
      .set('x-test-user-id', 'user_host')
      .send({ type: 'offer', payload: { type: 'offer', sdp: 'v=0-second' } });
    await hostAgent
      .post(`/api/together/rooms/${roomId}/end`)
      .set('x-test-user-id', 'user_host');
    const endedSignals = await hostAgent
      .get(`/api/together/rooms/${roomId}/signals`)
      .set('x-test-user-id', 'user_host');
    expect(endedSignals.status).toBe(409);
  });

  it('lets either host or approved guest pick, skip, or hide optional pose prompts without blocking access control (TOG-13)', async () => {
    const ctx = createTestContext();
    const hostAgent = request.agent(ctx.app);
    const guestAgent = request.agent(ctx.app);
    const thirdAgent = request.agent(ctx.app);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });
    expect(createRes.body.room.stage.posePromptId).toBeNull();
    const { id: roomId, inviteToken } = createRes.body.room;

    const joinRes = await guestAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'Alex' });
    await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${joinRes.body.request.id}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'approve' });

    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ shareConsentGiven: true, cameraState: 'sharing' });

    const selectRes = await hostAgent
      .patch(`/api/together/rooms/${roomId}/pose-prompt`)
      .set('x-test-user-id', 'user_host')
      .send({ action: 'select', posePromptId: 'half_heart' });
    expect(selectRes.status).toBe(200);
    expect(selectRes.body.stage.posePromptId).toBe('half_heart');
    expect(selectRes.body.stage.host.cameraState).toBe('sharing');

    // Guest can skip cyclically to next prompt (virtual_hug)
    const skipRes = await guestAgent
      .patch(`/api/together/rooms/${roomId}/pose-prompt`)
      .send({ action: 'skip' });
    expect(skipRes.status).toBe(200);
    expect(skipRes.body.stage.posePromptId).toBe('virtual_hug');

    // Guest can hide prompt back to null
    const clearRes = await guestAgent
      .patch(`/api/together/rooms/${roomId}/pose-prompt`)
      .send({ action: 'clear' });
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.stage.posePromptId).toBeNull();

    // Unauthenticated & third devices blocked; invalid prompt rejected
    const unauth = await request(ctx.app)
      .patch(`/api/together/rooms/${roomId}/pose-prompt`)
      .send({ action: 'skip' });
    expect(unauth.status).toBe(401);

    const third = await thirdAgent
      .patch(`/api/together/rooms/${roomId}/pose-prompt`)
      .set('x-test-user-id', 'user_stranger')
      .send({ action: 'skip' });
    expect(third.status).toBe(403);

    const badPrompt = await hostAgent
      .patch(`/api/together/rooms/${roomId}/pose-prompt`)
      .set('x-test-user-id', 'user_host')
      .send({ action: 'select', posePromptId: 'invalid_id' });
    expect(badPrompt.status).toBe(400);
  });

  it('synchronizes coordinated filters, props, and themed frames and clears readiness on change (TOG-14)', async () => {
    const ctx = createTestContext();
    const hostAgent = request.agent(ctx.app);
    const guestAgent = request.agent(ctx.app);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });
    expect(createRes.body.room.stage).toMatchObject({
      filterId: 'original',
      propId: 'none',
      frameId: 'none',
    });
    const { id: roomId, inviteToken } = createRes.body.room;

    const joinRes = await guestAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'Alex' });
    await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${joinRes.body.request.id}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'approve' });

    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ shareConsentGiven: true, cameraState: 'sharing' });
    await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ shareConsentGiven: true, cameraState: 'sharing' });
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });

    const styleRes = await hostAgent
      .patch(`/api/together/rooms/${roomId}/scene`)
      .set('x-test-user-id', 'user_host')
      .send({
        filterId: 'warm',
        propId: 'hearts_halo',
        frameId: 'blossom_border',
      });
    expect(styleRes.status).toBe(200);
    expect(styleRes.body.room.stage).toMatchObject({
      filterId: 'warm',
      propId: 'hearts_halo',
      frameId: 'blossom_border',
    });
    expect(styleRes.body.room.stage.host.ready).toBe(false);

    // Guest sees exact same coordinated look
    const guestStatus = await guestAgent.get(`/api/together/invites/${inviteToken}/status`);
    expect(guestStatus.status).toBe(200);
    expect(guestStatus.body.stage).toMatchObject({
      filterId: 'warm',
      propId: 'hearts_halo',
      frameId: 'blossom_border',
    });

    // Guest cannot mutate host scene style; invalid IDs rejected
    const guestForbidden = await guestAgent
      .patch(`/api/together/rooms/${roomId}/scene`)
      .send({ filterId: 'bw' });
    expect(guestForbidden.status).toBe(401);

    const badFilter = await hostAgent
      .patch(`/api/together/rooms/${roomId}/scene`)
      .set('x-test-user-id', 'user_host')
      .send({ filterId: 'unknown_filter' });
    expect(badFilter.status).toBe(400);
  });

  it('provides GET /api/together/time and records clock-offset compensated captureDeltaMs per shot', async () => {
    const ctx = createTestContext();
    const hostAgent = request.agent(ctx.app);
    const guestAgent = request.agent(ctx.app);

    const timeRes = await request(ctx.app).get('/api/together/time');
    expect(timeRes.status).toBe(200);
    expect(timeRes.body.serverNowMs).toBeGreaterThan(0);

    const createRes = await hostAgent
      .post('/api/together/rooms')
      .set('x-test-user-id', 'user_host')
      .send({ hostDisplayName: 'Maya' });
    const { id: roomId, inviteToken } = createRes.body.room;

    const joinRes = await guestAgent
      .post(`/api/together/invites/${inviteToken}/join-request`)
      .send({ guestName: 'Alex' });
    await hostAgent
      .post(`/api/together/rooms/${roomId}/requests/${joinRes.body.request.id}/decision`)
      .set('x-test-user-id', 'user_host')
      .send({ decision: 'approve' });

    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ shareConsentGiven: true, cameraState: 'sharing' });
    await guestAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .send({ shareConsentGiven: true, cameraState: 'sharing' });
    await hostAgent
      .patch(`/api/together/rooms/${roomId}/participant`)
      .set('x-test-user-id', 'user_host')
      .send({ ready: true });
    await guestAgent.patch(`/api/together/rooms/${roomId}/participant`).send({ ready: true });

    const baseServerMs = timeRes.body.serverNowMs;
    await hostAgent
      .post(`/api/together/rooms/${roomId}/capture/shot`)
      .set('x-test-user-id', 'user_host')
      .send({
        shotIndex: 0,
        clientCapturedAtMs: baseServerMs - 2000,
        clockOffsetMs: 2000,
      });

    const pairRes = await guestAgent
      .post(`/api/together/rooms/${roomId}/capture/shot`)
      .send({
        shotIndex: 0,
        clientCapturedAtMs: baseServerMs + 1535,
        clockOffsetMs: -1500,
      });

    expect(pairRes.status).toBe(200);
    expect(pairRes.body.stage.capture.shots[0].paired).toBe(true);
    expect(pairRes.body.stage.capture.shots[0].captureDeltaMs).toBe(35);
  });
});
