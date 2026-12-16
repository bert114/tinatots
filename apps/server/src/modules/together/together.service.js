import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  TOGETHER_COUNTDOWN_MS,
  TOGETHER_DEFAULT_GUEST_TRANSFORM,
  TOGETHER_DEFAULT_HOST_TRANSFORM,
  TOGETHER_INVITE_TTL_MS,
  TOGETHER_MAX_BUFFERED_SIGNALS,
  TOGETHER_POSE_PROMPT_IDS,
} from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';

function hashSessionToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

function tokensMatch(token, expectedHash) {
  if (!token || !expectedHash) {
    return false;
  }
  const actualBuf = Buffer.from(hashSessionToken(token), 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

function toIso(ms) {
  return new Date(ms).toISOString();
}

function createInitialParticipantStage(displayName, defaultTransform) {
  return {
    displayName,
    cameraState: 'off',
    micMuted: true,
    shareConsentGiven: false,
    ready: false,
    transform: { ...defaultTransform },
  };
}

function toParticipantStageDto(slot) {
  if (!slot) {
    return null;
  }
  return {
    displayName: slot.displayName,
    cameraState: slot.cameraState,
    micMuted: Boolean(slot.micMuted),
    shareConsentGiven: Boolean(slot.shareConsentGiven),
    ready: Boolean(slot.ready),
    transform: { ...slot.transform },
  };
}

function createInitialCaptureState() {
  return {
    phase: 'posing',
    countdownEndsAtMs: null,
    activeShotIndex: null,
    retakingShotIndex: null,
    shots: [],
    resultVersion: 0,
    approvals: {
      host: false,
      guest: false,
    },
  };
}

function toContributionDto(contribution) {
  if (!contribution) {
    return null;
  }
  return {
    capturedAt: toIso(contribution.capturedAtMs),
    transform: { ...contribution.transform },
    snapshotDataUrl: contribution.snapshotDataUrl ?? null,
  };
}

function toCaptureDto(capture) {
  const mutuallyApproved = Boolean(
    capture.phase === 'review' &&
      capture.shots.length > 0 &&
      capture.shots.every((shot) => shot.paired) &&
      capture.approvals.host &&
      capture.approvals.guest
  );
  return {
    phase: capture.phase,
    countdownEndsAt:
      typeof capture.countdownEndsAtMs === 'number' ? toIso(capture.countdownEndsAtMs) : null,
    activeShotIndex: capture.activeShotIndex,
    retakingShotIndex: capture.retakingShotIndex,
    shots: capture.shots.map((shot) => ({
      index: shot.index,
      host: toContributionDto(shot.host),
      guest: toContributionDto(shot.guest),
      paired: Boolean(shot.paired),
      captureDeltaMs: typeof shot.captureDeltaMs === 'number' ? shot.captureDeltaMs : null,
    })),
    resultVersion: capture.resultVersion,
    approvals: {
      host: Boolean(capture.approvals.host),
      guest: Boolean(capture.approvals.guest),
    },
    mutuallyApproved,
  };
}

function toStageDto(stage) {
  return {
    sceneId: stage.sceneId,
    shotCount: stage.shotCount,
    posePromptId: stage.posePromptId ?? null,
    filterId: stage.filterId ?? 'original',
    propId: stage.propId ?? 'none',
    frameId: stage.frameId ?? 'none',
    host: toParticipantStageDto(stage.host),
    guest: toParticipantStageDto(stage.guest),
    capture: toCaptureDto(stage.capture),
  };
}

function clearStageReadiness(room) {
  if (room.stage?.host) {
    room.stage.host.ready = false;
  }
  if (room.stage?.guest) {
    room.stage.guest.ready = false;
  }
}

function toRoomDto(room) {
  return {
    id: room.id,
    status: room.status,
    inviteToken: room.inviteStatus === 'consumed' ? null : room.inviteToken,
    inviteStatus: room.inviteStatus,
    inviteExpiresAt: toIso(room.inviteExpiresAtMs),
    host: {
      id: room.host.id,
      displayName: room.host.displayName,
      joinedAt: toIso(room.host.joinedAtMs),
    },
    guest: room.guest
      ? {
          id: room.guest.id,
          displayName: room.guest.displayName,
          joinedAt: toIso(room.guest.joinedAtMs),
        }
      : null,
    pendingRequest: room.pendingRequest
      ? {
          id: room.pendingRequest.id,
          guestName: room.pendingRequest.guestName,
          status: room.pendingRequest.status,
          createdAt: toIso(room.pendingRequest.createdAtMs),
        }
      : null,
    maxParticipants: 2,
    stage: toStageDto(room.stage),
    createdAt: toIso(room.createdAtMs),
    endedAt: typeof room.endedAtMs === 'number' ? toIso(room.endedAtMs) : null,
  };
}

/**
 * Manages Together Booth private rooms, 15-minute single-use invitations,
 * and strict 1-host / 1-guest admission enforcement (`TOG-01`, `TOG-02`).
 */
export function createTogetherService({
  store,
  now = () => Date.now(),
  inviteTtlMs = TOGETHER_INVITE_TTL_MS,
  countdownMs = TOGETHER_COUNTDOWN_MS,
} = {}) {
  if (!store) {
    throw new Error('createTogetherService requires a store instance');
  }

  function refreshRoomLifecycle(room) {
    const currentMs = now();
    if (room.inviteStatus === 'open' && currentMs >= room.inviteExpiresAtMs) {
      room.inviteStatus = 'expired';
      if (room.pendingRequest && room.pendingRequest.status === 'pending') {
        room.lastDecision = {
          requestId: room.pendingRequest.id,
          guestName: room.pendingRequest.guestName,
          status: 'cancelled',
          sessionTokenHash: room.pendingRequest.sessionTokenHash,
          decidedAtMs: currentMs,
        };
        room.pendingRequest = null;
      }
      store.saveRoom(room);
    }
    return room;
  }

  function requireOwnedRoom(roomId, hostUserId) {
    const room = store.getRoomById(roomId);
    if (!room) {
      throw new HttpError(404, 'ROOM_NOT_FOUND', 'Together Booth room was not found');
    }
    if (room.hostUserId !== hostUserId) {
      throw new HttpError(403, 'FORBIDDEN', 'Only the room host can manage this Together Booth');
    }
    return refreshRoomLifecycle(room);
  }

  function cancelActiveCountdown(room) {
    const capture = room.stage?.capture;
    if (!capture || capture.phase !== 'countdown') {
      return;
    }
    if (
      typeof capture.activeShotIndex === 'number' &&
      capture.shots[capture.activeShotIndex] &&
      !capture.shots[capture.activeShotIndex].paired
    ) {
      capture.shots[capture.activeShotIndex] = {
        index: capture.activeShotIndex,
        host: null,
        guest: null,
        paired: false,
        captureDeltaMs: null,
      };
    }
    capture.phase = 'posing';
    capture.activeShotIndex = null;
    capture.countdownEndsAtMs = null;
  }

  function startCountdown(room, currentMs) {
    const capture = room.stage.capture;
    if (capture.shots.length !== room.stage.shotCount) {
      capture.shots = Array.from({ length: room.stage.shotCount }, (_, index) => ({
        index,
        host: null,
        guest: null,
        paired: false,
        captureDeltaMs: null,
      }));
    }
    const targetIndex =
      typeof capture.retakingShotIndex === 'number'
        ? capture.retakingShotIndex
        : capture.shots.findIndex((shot) => !shot.paired);

    if (targetIndex < 0) {
      return;
    }

    capture.phase = 'countdown';
    capture.activeShotIndex = targetIndex;
    capture.countdownEndsAtMs = currentMs + countdownMs;
  }

  function resolveActiveParticipant(roomId, { hostUserId = null, guestSessionToken = null } = {}) {
    const rawRoom = store.getRoomById(roomId);
    if (!rawRoom) {
      throw new HttpError(404, 'ROOM_NOT_FOUND', 'Together Booth room was not found');
    }

    const room = refreshRoomLifecycle(rawRoom);

    let role = null;
    if (hostUserId && room.hostUserId === hostUserId) {
      role = 'host';
    } else if (
      guestSessionToken &&
      room.guest &&
      tokensMatch(guestSessionToken, room.guest.sessionTokenHash)
    ) {
      role = 'guest';
    } else if (!hostUserId && !guestSessionToken) {
      throw new HttpError(
        401,
        'UNAUTHORIZED',
        'Authentication or active guest session is required'
      );
    } else {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Only active room participants can update stage controls'
      );
    }

    if (room.status !== 'active') {
      throw new HttpError(
        409,
        'ROOM_NOT_ACTIVE',
        'Both host and guest must be in an active room to update stage controls'
      );
    }

    const slot = room.stage[role];
    if (!slot) {
      throw new HttpError(409, 'ROOM_NOT_ACTIVE', 'Participant stage slot is unavailable');
    }

    return { room, role, slot };
  }

  function clearRoomSignals(room) {
    if (!room.signaling) {
      room.signaling = { nextSeq: 1, messages: [] };
      return;
    }
    room.signaling.messages = [];
  }

  return {
    getServerTime() {
      const serverNowMs = now();
      return {
        serverNowMs,
        serverNow: toIso(serverNowMs),
      };
    },

    createRoom({ hostUserId, hostDisplayName = 'Host' }) {
      const currentMs = now();
      const id = `tgr_${randomUUID().replace(/-/g, '')}`;
      const inviteToken = randomBytes(24).toString('base64url');
      const cleanName = String(hostDisplayName || 'Host').trim().slice(0, 40) || 'Host';

      const room = {
        id,
        hostUserId,
        status: 'waiting_for_guest',
        inviteToken,
        inviteStatus: 'open',
        inviteExpiresAtMs: currentMs + inviteTtlMs,
        host: {
          id: hostUserId,
          displayName: cleanName,
          joinedAtMs: currentMs,
        },
        guest: null,
        pendingRequest: null,
        lastDecision: null,
        stage: {
          sceneId: 'cozy_cafe',
          shotCount: 1,
          posePromptId: null,
          filterId: 'original',
          propId: 'none',
          frameId: 'none',
          host: createInitialParticipantStage(cleanName, TOGETHER_DEFAULT_HOST_TRANSFORM),
          guest: null,
          capture: createInitialCaptureState(),
        },
        signaling: {
          nextSeq: 1,
          messages: [],
        },
        createdAtMs: currentMs,
        endedAtMs: null,
      };

      store.createRoom(room);
      return { room: toRoomDto(room) };
    },

    getHostRoom({ hostUserId, roomId }) {
      const room = requireOwnedRoom(roomId, hostUserId);
      return { room: toRoomDto(room) };
    },

    revokeInvite({ hostUserId, roomId }) {
      const room = requireOwnedRoom(roomId, hostUserId);
      const currentMs = now();

      if (room.status === 'ended') {
        throw new HttpError(409, 'ROOM_ENDED', 'This Together Booth room has already ended');
      }
      if (room.guest || room.inviteStatus === 'consumed') {
        throw new HttpError(
          409,
          'INVITE_ALREADY_CONSUMED',
          'This invitation has already been used to admit a partner'
        );
      }
      if (room.inviteStatus === 'expired') {
        throw new HttpError(410, 'INVITE_EXPIRED', 'This invitation has already expired');
      }

      room.inviteStatus = 'revoked';
      if (room.pendingRequest && room.pendingRequest.status === 'pending') {
        room.lastDecision = {
          requestId: room.pendingRequest.id,
          guestName: room.pendingRequest.guestName,
          status: 'cancelled',
          sessionTokenHash: room.pendingRequest.sessionTokenHash,
          decidedAtMs: currentMs,
        };
        room.pendingRequest = null;
      }

      store.saveRoom(room);
      return { room: toRoomDto(room) };
    },

    decideJoinRequest({ hostUserId, roomId, requestId, decision }) {
      const room = requireOwnedRoom(roomId, hostUserId);
      const currentMs = now();

      if (room.status === 'ended') {
        throw new HttpError(409, 'ROOM_ENDED', 'This Together Booth room has already ended');
      }
      if (room.inviteStatus === 'expired') {
        throw new HttpError(410, 'INVITE_EXPIRED', 'This invitation has expired');
      }
      if (room.inviteStatus === 'revoked') {
        throw new HttpError(410, 'INVITE_REVOKED', 'This invitation was revoked');
      }
      if (room.guest || room.inviteStatus === 'consumed') {
        throw new HttpError(409, 'ROOM_FULL', 'This private room already has an approved guest');
      }
      if (
        !room.pendingRequest ||
        room.pendingRequest.id !== requestId ||
        room.pendingRequest.status !== 'pending'
      ) {
        throw new HttpError(404, 'JOIN_REQUEST_NOT_FOUND', 'Pending join request was not found');
      }

      if (decision === 'approve') {
        const approvedGuest = {
          id: room.pendingRequest.id,
          displayName: room.pendingRequest.guestName,
          joinedAtMs: currentMs,
          sessionTokenHash: room.pendingRequest.sessionTokenHash,
        };
        room.guest = approvedGuest;
        room.pendingRequest = null;
        room.lastDecision = null;
        room.inviteStatus = 'consumed';
        room.status = 'active';
        room.stage.guest = createInitialParticipantStage(
          approvedGuest.displayName,
          TOGETHER_DEFAULT_GUEST_TRANSFORM
        );
        clearStageReadiness(room);
      } else {
        room.lastDecision = {
          requestId: room.pendingRequest.id,
          guestName: room.pendingRequest.guestName,
          status: 'declined',
          sessionTokenHash: room.pendingRequest.sessionTokenHash,
          decidedAtMs: currentMs,
        };
        room.pendingRequest = null;
      }

      store.saveRoom(room);
      return { room: toRoomDto(room) };
    },

    endRoom({ hostUserId, roomId }) {
      const room = requireOwnedRoom(roomId, hostUserId);
      const currentMs = now();

      if (room.status !== 'ended') {
        room.status = 'ended';
        room.endedAtMs = currentMs;
        if (room.inviteStatus === 'open') {
          room.inviteStatus = 'revoked';
        }
        if (room.pendingRequest && room.pendingRequest.status === 'pending') {
          room.lastDecision = {
            requestId: room.pendingRequest.id,
            guestName: room.pendingRequest.guestName,
            status: 'cancelled',
            sessionTokenHash: room.pendingRequest.sessionTokenHash,
            decidedAtMs: currentMs,
          };
          room.pendingRequest = null;
        }
        clearRoomSignals(room);
        store.saveRoom(room);
      }

      return { room: toRoomDto(room) };
    },

    updateScene({ hostUserId, roomId, sceneId, shotCount, filterId, propId, frameId }) {
      const room = requireOwnedRoom(roomId, hostUserId);
      if (room.status === 'ended') {
        throw new HttpError(409, 'ROOM_ENDED', 'This Together Booth room has already ended');
      }

      const capture = room.stage.capture;
      cancelActiveCountdown(room);

      let visualChanged = false;
      if (sceneId !== undefined && sceneId !== room.stage.sceneId) {
        room.stage.sceneId = sceneId;
        visualChanged = true;
      }
      if (filterId !== undefined && filterId !== room.stage.filterId) {
        room.stage.filterId = filterId;
        visualChanged = true;
      }
      if (propId !== undefined && propId !== room.stage.propId) {
        room.stage.propId = propId;
        visualChanged = true;
      }
      if (frameId !== undefined && frameId !== room.stage.frameId) {
        room.stage.frameId = frameId;
        visualChanged = true;
      }
      if (visualChanged && capture.phase === 'review') {
        capture.approvals = { host: false, guest: false };
        capture.resultVersion += 1;
      }
      if (shotCount !== undefined && shotCount !== room.stage.shotCount) {
        room.stage.shotCount = shotCount;
        if (capture.shots.length > 0) {
          capture.resultVersion += 1;
        }
        capture.shots = [];
        capture.retakingShotIndex = null;
        capture.approvals = { host: false, guest: false };
        capture.phase = 'posing';
      }
      clearStageReadiness(room);
      store.saveRoom(room);
      return { room: toRoomDto(room) };
    },

    updateParticipantState({ roomId, hostUserId = null, guestSessionToken = null, patch = {} }) {
      const { room, role, slot } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      const wasSharing = slot.cameraState === 'sharing';
      if (typeof patch.shareConsentGiven === 'boolean') {
        slot.shareConsentGiven = patch.shareConsentGiven;
        if (!patch.shareConsentGiven && slot.cameraState === 'sharing') {
          slot.cameraState = 'previewing_privately';
        }
      }

      if (patch.cameraState !== undefined) {
        if (patch.cameraState === 'sharing' && !slot.shareConsentGiven) {
          throw new HttpError(
            400,
            'SHARE_CONSENT_REQUIRED',
            'Confirm cutout sharing before sending your image'
          );
        }
        slot.cameraState = patch.cameraState;
      }

      if (typeof patch.micMuted === 'boolean') {
        slot.micMuted = patch.micMuted;
      }
      if (wasSharing && slot.cameraState !== 'sharing') {
        clearRoomSignals(room);
      }

      let framingChanged = false;
      if (patch.resetTransform === true) {
        const defaults =
          role === 'host' ? TOGETHER_DEFAULT_HOST_TRANSFORM : TOGETHER_DEFAULT_GUEST_TRANSFORM;
        slot.transform = { ...defaults };
        framingChanged = true;
      } else if (patch.transform) {
        slot.transform = {
          ...slot.transform,
          ...patch.transform,
        };
        framingChanged = true;
      }

      if (framingChanged || slot.cameraState !== 'sharing') {
        cancelActiveCountdown(room);
        clearStageReadiness(room);
      }

      if (patch.ready === true) {
        if (
          room.stage.host?.cameraState !== 'sharing' ||
          room.stage.guest?.cameraState !== 'sharing'
        ) {
          throw new HttpError(
            409,
            'PARTICIPANTS_NOT_SHARING',
            'Both cameras must be sharing before marking Ready'
          );
        }
        slot.ready = true;
        if (
          room.stage.host?.ready &&
          room.stage.guest?.ready &&
          room.stage.capture.phase === 'posing'
        ) {
          startCountdown(room, now());
        }
      } else if (patch.ready === false) {
        slot.ready = false;
        cancelActiveCountdown(room);
      }

      store.saveRoom(room);
      return {
        role,
        roomId: room.id,
        stage: toStageDto(room.stage),
      };
    },

    cancelCountdown({ roomId, hostUserId = null, guestSessionToken = null }) {
      const { room, role } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      if (room.stage.capture.phase !== 'countdown') {
        throw new HttpError(409, 'COUNTDOWN_NOT_ACTIVE', 'No countdown is currently running');
      }

      cancelActiveCountdown(room);
      clearStageReadiness(room);
      store.saveRoom(room);
      return {
        role,
        roomId: room.id,
        stage: toStageDto(room.stage),
      };
    },

    submitShot({
      roomId,
      hostUserId = null,
      guestSessionToken = null,
      shotIndex,
      snapshotDataUrl = null,
      clientCapturedAtMs = null,
      clockOffsetMs = 0,
    }) {
      const { room, role, slot } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      const capture = room.stage.capture;
      if (capture.phase !== 'countdown') {
        throw new HttpError(409, 'COUNTDOWN_NOT_ACTIVE', 'Countdown must be active to capture');
      }
      if (
        room.stage.host?.cameraState !== 'sharing' ||
        room.stage.guest?.cameraState !== 'sharing'
      ) {
        throw new HttpError(
          409,
          'PARTICIPANTS_NOT_SHARING',
          'Both cameras must be sharing to complete a shot'
        );
      }
      if (shotIndex !== capture.activeShotIndex) {
        throw new HttpError(
          409,
          'INVALID_SHOT_INDEX',
          'Shot index does not match the active countdown shot'
        );
      }

      const shot = capture.shots[shotIndex];
      if (!shot) {
        throw new HttpError(409, 'INVALID_SHOT_INDEX', 'Shot slot was not initialized');
      }

      const currentMs = now();
      const hasClientTimestamp =
        clientCapturedAtMs !== null &&
        clientCapturedAtMs !== undefined &&
        Number.isFinite(Number(clientCapturedAtMs));
      const adjustedCapturedAtMs = hasClientTimestamp
        ? Math.round(Number(clientCapturedAtMs) + (Number(clockOffsetMs) || 0))
        : currentMs;
      shot[role] = {
        capturedAtMs: currentMs,
        adjustedCapturedAtMs,
        transform: { ...slot.transform },
        snapshotDataUrl: snapshotDataUrl ?? null,
      };

      if (shot.host && shot.guest) {
        shot.paired = true;
        shot.captureDeltaMs = Math.abs(
          Math.round(
            (shot.host.adjustedCapturedAtMs ?? shot.host.capturedAtMs) -
              (shot.guest.adjustedCapturedAtMs ?? shot.guest.capturedAtMs)
          )
        );
        capture.approvals = { host: false, guest: false };
        capture.resultVersion += 1;

        if (capture.retakingShotIndex !== null) {
          capture.retakingShotIndex = null;
          capture.phase = 'review';
          capture.activeShotIndex = null;
          capture.countdownEndsAtMs = null;
          clearStageReadiness(room);
        } else {
          const nextUnpairedIndex = capture.shots.findIndex((item) => !item.paired);
          if (nextUnpairedIndex !== -1) {
            capture.activeShotIndex = nextUnpairedIndex;
            capture.countdownEndsAtMs = currentMs + countdownMs;
          } else {
            capture.phase = 'review';
            capture.activeShotIndex = null;
            capture.countdownEndsAtMs = null;
            clearStageReadiness(room);
          }
        }
      }

      store.saveRoom(room);
      return {
        role,
        roomId: room.id,
        stage: toStageDto(room.stage),
      };
    },

    retakeReview({ roomId, hostUserId = null, guestSessionToken = null, mode, shotIndex }) {
      const { room, role } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      const capture = room.stage.capture;
      if (capture.shots.length === 0) {
        throw new HttpError(409, 'NO_CAPTURED_SHOTS', 'No captured shots are available to retake');
      }

      if (mode === 'single_shot') {
        if (typeof shotIndex !== 'number' || shotIndex < 0 || shotIndex >= room.stage.shotCount) {
          throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid shot index for retake');
        }
        capture.shots[shotIndex] = {
          index: shotIndex,
          host: null,
          guest: null,
          paired: false,
          captureDeltaMs: null,
        };
        capture.retakingShotIndex = shotIndex;
      } else {
        capture.shots = [];
        capture.retakingShotIndex = null;
      }

      capture.phase = 'posing';
      capture.activeShotIndex = null;
      capture.countdownEndsAtMs = null;
      capture.approvals = { host: false, guest: false };
      capture.resultVersion += 1;
      clearStageReadiness(room);
      store.saveRoom(room);

      return {
        role,
        roomId: room.id,
        stage: toStageDto(room.stage),
      };
    },

    approveResult({
      roomId,
      hostUserId = null,
      guestSessionToken = null,
      resultVersion,
      approved,
    }) {
      const { room, role } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      const capture = room.stage.capture;
      if (
        capture.phase !== 'review' ||
        capture.shots.length !== room.stage.shotCount ||
        !capture.shots.every((shot) => shot.paired)
      ) {
        throw new HttpError(
          409,
          'INCOMPLETE_SHOT_PAIR',
          'All shots must be paired before approving the result'
        );
      }
      if (resultVersion !== capture.resultVersion) {
        throw new HttpError(
          409,
          'STALE_RESULT_VERSION',
          'This photo changed before your approval; review the latest version'
        );
      }

      capture.approvals[role] = Boolean(approved);
      store.saveRoom(room);

      return {
        role,
        roomId: room.id,
        stage: toStageDto(room.stage),
      };
    },

    sendSignal({ roomId, hostUserId = null, guestSessionToken = null, type, payload }) {
      const { room, role } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      if (!room.signaling) {
        room.signaling = { nextSeq: 1, messages: [] };
      }

      const seq = room.signaling.nextSeq;
      room.signaling.nextSeq += 1;
      const entry = {
        seq,
        fromRole: role,
        type,
        payload,
        createdAtMs: now(),
      };
      room.signaling.messages.push(entry);
      if (room.signaling.messages.length > TOGETHER_MAX_BUFFERED_SIGNALS) {
        room.signaling.messages.splice(
          0,
          room.signaling.messages.length - TOGETHER_MAX_BUFFERED_SIGNALS
        );
      }

      store.saveRoom(room);
      return {
        signal: {
          seq: entry.seq,
          fromRole: entry.fromRole,
          type: entry.type,
          payload: entry.payload,
          createdAt: toIso(entry.createdAtMs),
        },
      };
    },

    listSignals({ roomId, hostUserId = null, guestSessionToken = null, afterSeq = 0 }) {
      const { room, role } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      const signaling = room.signaling ?? { nextSeq: 1, messages: [] };
      const minSeq = Number(afterSeq) || 0;
      const signals = signaling.messages
        .filter((msg) => msg.fromRole !== role && msg.seq > minSeq)
        .map((msg) => ({
          seq: msg.seq,
          fromRole: msg.fromRole,
          type: msg.type,
          payload: msg.payload,
          createdAt: toIso(msg.createdAtMs),
        }));

      return {
        signals,
        latestSeq: Math.max(0, signaling.nextSeq - 1),
      };
    },

    interruptParticipant({ roomId, hostUserId = null, guestSessionToken = null }) {
      const { room, role, slot } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      slot.cameraState = 'reconnecting';
      slot.micMuted = true;
      cancelActiveCountdown(room);
      clearStageReadiness(room);
      clearRoomSignals(room);
      store.saveRoom(room);

      return {
        role,
        roomId: room.id,
        stage: toStageDto(room.stage),
      };
    },

    resumeParticipant({ roomId, hostUserId = null, guestSessionToken = null }) {
      const { room, role, slot } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      if (slot.cameraState !== 'reconnecting') {
        throw new HttpError(
          409,
          'NOT_INTERRUPTED',
          'Participant is not currently waiting to reconnect'
        );
      }

      slot.cameraState = 'previewing_privately';
      store.saveRoom(room);

      return {
        role,
        roomId: room.id,
        stage: toStageDto(room.stage),
      };
    },

    updatePosePrompt({
      roomId,
      hostUserId = null,
      guestSessionToken = null,
      action,
      posePromptId = null,
    }) {
      const { room, role } = resolveActiveParticipant(roomId, {
        hostUserId,
        guestSessionToken,
      });

      if (action === 'select') {
        room.stage.posePromptId = posePromptId;
      } else if (action === 'clear') {
        room.stage.posePromptId = null;
      } else if (action === 'skip') {
        const currentIdx = TOGETHER_POSE_PROMPT_IDS.indexOf(room.stage.posePromptId);
        const nextIdx =
          currentIdx < 0 ? 0 : (currentIdx + 1) % TOGETHER_POSE_PROMPT_IDS.length;
        room.stage.posePromptId = TOGETHER_POSE_PROMPT_IDS[nextIdx];
      }

      store.saveRoom(room);

      return {
        role,
        roomId: room.id,
        stage: toStageDto(room.stage),
      };
    },

    getInviteInfo({ inviteToken }) {
      const rawRoom = store.getRoomByInviteToken(inviteToken);
      if (!rawRoom) {
        throw new HttpError(
          404,
          'INVITE_NOT_FOUND',
          'This Together Booth invitation is invalid or unavailable'
        );
      }

      const room = refreshRoomLifecycle(rawRoom);
      let canRequestEntry = false;
      let reason = null;

      if (room.status === 'ended') {
        reason = 'The host ended this Together Booth room.';
      } else if (room.inviteStatus === 'expired') {
        reason = 'This invitation expired after 15 minutes.';
      } else if (room.inviteStatus === 'revoked') {
        reason = 'The host revoked this invitation.';
      } else if (room.inviteStatus === 'consumed' || room.guest) {
        reason = 'This private room is already full.';
      } else {
        canRequestEntry = true;
      }

      return {
        invite: {
          status: room.inviteStatus,
          hostDisplayName: room.host.displayName,
          expiresAt: toIso(room.inviteExpiresAtMs),
          canRequestEntry,
          reason,
        },
      };
    },

    submitJoinRequest({ inviteToken, guestName, guestSessionToken = null }) {
      const rawRoom = store.getRoomByInviteToken(inviteToken);
      if (!rawRoom) {
        throw new HttpError(
          404,
          'INVITE_NOT_FOUND',
          'This Together Booth invitation is invalid or unavailable'
        );
      }

      const room = refreshRoomLifecycle(rawRoom);
      const currentMs = now();

      if (room.status === 'ended') {
        throw new HttpError(410, 'ROOM_ENDED', 'The host ended this Together Booth room');
      }
      if (room.inviteStatus === 'expired') {
        throw new HttpError(410, 'INVITE_EXPIRED', 'This invitation has expired');
      }
      if (room.inviteStatus === 'revoked') {
        throw new HttpError(410, 'INVITE_REVOKED', 'This invitation was revoked by the host');
      }
      if (room.guest || room.inviteStatus === 'consumed') {
        throw new HttpError(409, 'ROOM_FULL', 'This private room already has two participants');
      }

      const cleanGuestName = String(guestName || '').trim().slice(0, 40);
      if (!cleanGuestName) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Guest name is required');
      }

      if (room.pendingRequest && room.pendingRequest.status === 'pending') {
        if (tokensMatch(guestSessionToken, room.pendingRequest.sessionTokenHash)) {
          return {
            request: {
              id: room.pendingRequest.id,
              roomId: room.id,
              guestName: room.pendingRequest.guestName,
              status: room.pendingRequest.status,
              createdAt: toIso(room.pendingRequest.createdAtMs),
            },
            sessionToken: guestSessionToken,
          };
        }
        throw new HttpError(
          409,
          'JOIN_REQUEST_PENDING',
          'Another guest request is currently waiting for the host'
        );
      }

      const sessionToken = guestSessionToken || randomBytes(24).toString('base64url');
      const sessionTokenHash = hashSessionToken(sessionToken);
      const requestRecord = {
        id: `req_${randomUUID().replace(/-/g, '')}`,
        guestName: cleanGuestName,
        status: 'pending',
        createdAtMs: currentMs,
        sessionTokenHash,
      };

      room.pendingRequest = requestRecord;
      if (room.lastDecision && tokensMatch(sessionToken, room.lastDecision.sessionTokenHash)) {
        room.lastDecision = null;
      }
      store.saveRoom(room);

      return {
        request: {
          id: requestRecord.id,
          roomId: room.id,
          guestName: requestRecord.guestName,
          status: requestRecord.status,
          createdAt: toIso(requestRecord.createdAtMs),
        },
        sessionToken,
      };
    },

    getGuestStatus({ inviteToken, hostUserId = null, guestSessionToken = null }) {
      const rawRoom = store.getRoomByInviteToken(inviteToken);
      if (!rawRoom) {
        return {
          status: 'unavailable',
          roomId: null,
          requestId: null,
          guestName: null,
          hostDisplayName: null,
          roomStatus: null,
          inviteStatus: null,
          stage: null,
          reason: 'This Together Booth invitation is invalid or unavailable.',
        };
      }

      const room = refreshRoomLifecycle(rawRoom);

      // The same link can return its signed-in owner to the protected host lobby.
      // Never return host controls, credentials or the stage through this branch.
      if (hostUserId && room.hostUserId === hostUserId &&
          (room.status === 'active' || room.inviteStatus === 'open')) {
        return {
          status: 'hosting',
          roomId: room.id,
          requestId: null,
          guestName: null,
          hostDisplayName: room.host.displayName,
          roomStatus: room.status,
          inviteStatus: room.inviteStatus,
          stage: null,
          reason: null,
        };
      }

      if (room.guest && tokensMatch(guestSessionToken, room.guest.sessionTokenHash)) {
        if (room.status === 'ended') {
          return {
            status: 'ended',
            roomId: room.id,
            requestId: room.guest.id,
            guestName: room.guest.displayName,
            hostDisplayName: room.host.displayName,
            roomStatus: room.status,
            inviteStatus: room.inviteStatus,
            stage: null,
            reason: 'The host ended this Together Booth room.',
          };
        }

        return {
          status: 'approved',
          roomId: room.id,
          requestId: room.guest.id,
          guestName: room.guest.displayName,
          hostDisplayName: room.host.displayName,
          roomStatus: room.status,
          inviteStatus: room.inviteStatus,
          stage: toStageDto(room.stage),
          reason: null,
        };
      }

      if (
        room.pendingRequest &&
        tokensMatch(guestSessionToken, room.pendingRequest.sessionTokenHash)
      ) {
        return {
          status: 'pending',
          roomId: room.id,
          requestId: room.pendingRequest.id,
          guestName: room.pendingRequest.guestName,
          hostDisplayName: room.host.displayName,
          roomStatus: room.status,
          inviteStatus: room.inviteStatus,
          stage: null,
          reason: null,
        };
      }

      if (
        room.lastDecision &&
        tokensMatch(guestSessionToken, room.lastDecision.sessionTokenHash)
      ) {
        if (room.status === 'ended') {
          return {
            status: 'ended',
            roomId: room.id,
            requestId: room.lastDecision.requestId,
            guestName: room.lastDecision.guestName,
            hostDisplayName: room.host.displayName,
            roomStatus: room.status,
            inviteStatus: room.inviteStatus,
            stage: null,
            reason: 'The host ended this Together Booth room.',
          };
        }

        return {
          status: room.lastDecision.status,
          roomId: room.id,
          requestId: room.lastDecision.requestId,
          guestName: room.lastDecision.guestName,
          hostDisplayName: room.host.displayName,
          roomStatus: room.status,
          inviteStatus: room.inviteStatus,
          stage: null,
          reason:
            room.lastDecision.status === 'declined'
              ? 'The host declined your entry request.'
              : room.inviteStatus === 'revoked'
                ? 'The host revoked this invitation.'
                : room.inviteStatus === 'expired'
                  ? 'This invitation expired after 15 minutes.'
                  : 'Your entry request was cancelled.',
        };
      }

      if (room.status === 'ended') {
        return {
          status: 'ended',
          roomId: room.id,
          requestId: null,
          guestName: null,
          hostDisplayName: room.host.displayName,
          roomStatus: room.status,
          inviteStatus: room.inviteStatus,
          stage: null,
          reason: 'The host ended this Together Booth room.',
        };
      }

      if (room.guest || room.inviteStatus === 'consumed') {
        return {
          status: 'unavailable',
          roomId: room.id,
          requestId: null,
          guestName: null,
          hostDisplayName: room.host.displayName,
          roomStatus: room.status,
          inviteStatus: room.inviteStatus,
          stage: null,
          reason: 'This private room is already full.',
        };
      }

      if (room.inviteStatus === 'expired') {
        return {
          status: 'unavailable',
          roomId: room.id,
          requestId: null,
          guestName: null,
          hostDisplayName: room.host.displayName,
          roomStatus: room.status,
          inviteStatus: room.inviteStatus,
          stage: null,
          reason: 'This invitation expired after 15 minutes.',
        };
      }

      if (room.inviteStatus === 'revoked') {
        return {
          status: 'unavailable',
          roomId: room.id,
          requestId: null,
          guestName: null,
          hostDisplayName: room.host.displayName,
          roomStatus: room.status,
          inviteStatus: room.inviteStatus,
          stage: null,
          reason: 'The host revoked this invitation.',
        };
      }

      return {
        status: 'open',
        roomId: room.id,
        requestId: null,
        guestName: null,
        hostDisplayName: room.host.displayName,
        roomStatus: room.status,
        inviteStatus: room.inviteStatus,
        stage: null,
        reason: null,
      };
    },

    leaveRoom({ roomId, guestSessionToken }) {
      const rawRoom = store.getRoomById(roomId);
      if (!rawRoom) {
        throw new HttpError(404, 'ROOM_NOT_FOUND', 'Together Booth room was not found');
      }

      const room = refreshRoomLifecycle(rawRoom);
      const currentMs = now();

      if (room.guest && tokensMatch(guestSessionToken, room.guest.sessionTokenHash)) {
        room.status = 'ended';
        room.endedAtMs = currentMs;
        clearRoomSignals(room);
        store.saveRoom(room);
        return { left: true, roomId: room.id };
      }

      if (
        room.pendingRequest &&
        tokensMatch(guestSessionToken, room.pendingRequest.sessionTokenHash)
      ) {
        room.lastDecision = {
          requestId: room.pendingRequest.id,
          guestName: room.pendingRequest.guestName,
          status: 'cancelled',
          sessionTokenHash: room.pendingRequest.sessionTokenHash,
          decidedAtMs: currentMs,
        };
        room.pendingRequest = null;
        store.saveRoom(room);
        return { left: true, roomId: room.id };
      }

      throw new HttpError(
        403,
        'FORBIDDEN',
        'No active Together Booth guest session matches this room'
      );
    },
  };
}
