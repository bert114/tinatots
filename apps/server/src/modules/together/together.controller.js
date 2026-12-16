import { getAuth } from '@clerk/express';
import { createTogetherService } from './together.service.js';
import { createTogetherStore } from './together.store.js';

export const TOGETHER_GUEST_COOKIE_NAME = 'photostudio_together_guest';
const GUEST_COOKIE_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const defaultTogetherStore = createTogetherStore();
const defaultTogetherService = createTogetherService({ store: defaultTogetherStore });

function resolveTogetherService(req) {
  return req.app?.locals?.deps?.togetherService ?? defaultTogetherService;
}

function resolveCookieOptions(req) {
  const nodeEnv = req.app?.locals?.deps?.nodeEnv ?? process.env.NODE_ENV;
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: nodeEnv === 'production',
    path: '/api/together',
  };
}

function readGuestSessionToken(req) {
  const raw = req.cookies?.[TOGETHER_GUEST_COOKIE_NAME];
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

function readOptionalClerkUserId(req) {
  const getAuthFn = req.app?.locals?.deps?.getAuthFn ?? getAuth;
  try {
    const auth = getAuthFn(req);
    return typeof auth?.userId === 'string' && auth.userId.length > 0 ? auth.userId : null;
  } catch {
    return null;
  }
}

export async function createTogetherRoom(req, res) {
  const hostDisplayName =
    req.body?.hostDisplayName || req.localUser?.username || 'Host';
  const result = resolveTogetherService(req).createRoom({
    hostUserId: req.auth.userId,
    hostDisplayName,
  });
  res.status(201).json(result);
}

export async function getTogetherRoom(req, res) {
  const result = resolveTogetherService(req).getHostRoom({
    hostUserId: req.auth.userId,
    roomId: req.params.roomId,
  });
  res.status(200).json(result);
}

export async function revokeTogetherInvite(req, res) {
  const result = resolveTogetherService(req).revokeInvite({
    hostUserId: req.auth.userId,
    roomId: req.params.roomId,
  });
  res.status(200).json(result);
}

export async function decideTogetherJoinRequest(req, res) {
  const result = resolveTogetherService(req).decideJoinRequest({
    hostUserId: req.auth.userId,
    roomId: req.params.roomId,
    requestId: req.params.requestId,
    decision: req.body.decision,
  });
  res.status(200).json(result);
}

export async function endTogetherRoom(req, res) {
  const result = resolveTogetherService(req).endRoom({
    hostUserId: req.auth.userId,
    roomId: req.params.roomId,
  });
  res.status(200).json(result);
}

export async function updateTogetherScene(req, res) {
  const result = resolveTogetherService(req).updateScene({
    hostUserId: req.auth.userId,
    roomId: req.params.roomId,
    sceneId: req.body.sceneId,
    shotCount: req.body.shotCount,
    filterId: req.body.filterId,
    propId: req.body.propId,
    frameId: req.body.frameId,
  });
  res.status(200).json(result);
}

export async function updateTogetherParticipant(req, res) {
  const result = resolveTogetherService(req).updateParticipantState({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
    patch: req.body,
  });
  res.status(200).json(result);
}

export async function cancelTogetherCountdown(req, res) {
  const result = resolveTogetherService(req).cancelCountdown({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
  });
  res.status(200).json(result);
}

export async function getTogetherServerTime(req, res) {
  const result = resolveTogetherService(req).getServerTime();
  res.status(200).json(result);
}

export async function submitTogetherShot(req, res) {
  const result = resolveTogetherService(req).submitShot({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
    shotIndex: req.body.shotIndex,
    snapshotDataUrl: req.body.snapshotDataUrl,
    clientCapturedAtMs: req.body.clientCapturedAtMs,
    clockOffsetMs: req.body.clockOffsetMs,
  });
  res.status(200).json(result);
}

export async function retakeTogetherReview(req, res) {
  const result = resolveTogetherService(req).retakeReview({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
    mode: req.body.mode,
    shotIndex: req.body.shotIndex,
  });
  res.status(200).json(result);
}

export async function approveTogetherResult(req, res) {
  const result = resolveTogetherService(req).approveResult({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
    resultVersion: req.body.resultVersion,
    approved: req.body.approved,
  });
  res.status(200).json(result);
}

export async function sendTogetherSignal(req, res) {
  const result = resolveTogetherService(req).sendSignal({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
    type: req.body.type,
    payload: req.body.payload,
  });
  res.status(201).json(result);
}

export async function listTogetherSignals(req, res) {
  const result = resolveTogetherService(req).listSignals({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
    afterSeq: req.validatedQuery?.afterSeq ?? 0,
  });
  res.status(200).json(result);
}

export async function interruptTogetherParticipant(req, res) {
  const result = resolveTogetherService(req).interruptParticipant({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
  });
  res.status(200).json(result);
}

export async function resumeTogetherParticipant(req, res) {
  const result = resolveTogetherService(req).resumeParticipant({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
  });
  res.status(200).json(result);
}

export async function updateTogetherPosePrompt(req, res) {
  const result = resolveTogetherService(req).updatePosePrompt({
    roomId: req.params.roomId,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
    action: req.body.action,
    posePromptId: req.body.posePromptId,
  });
  res.status(200).json(result);
}

export async function getTogetherInviteInfo(req, res) {
  const result = resolveTogetherService(req).getInviteInfo({
    inviteToken: req.params.token,
  });
  res.status(200).json(result);
}

export async function submitTogetherJoinRequest(req, res) {
  const { request: joinRequest, sessionToken } = resolveTogetherService(req).submitJoinRequest({
    inviteToken: req.params.token,
    guestName: req.body.guestName,
    guestSessionToken: readGuestSessionToken(req),
  });

  res.cookie(TOGETHER_GUEST_COOKIE_NAME, sessionToken, {
    ...resolveCookieOptions(req),
    maxAge: GUEST_COOKIE_MAX_AGE_MS,
  });
  res.status(201).json({ request: joinRequest });
}

export async function getTogetherGuestStatus(req, res) {
  const result = resolveTogetherService(req).getGuestStatus({
    inviteToken: req.params.token,
    hostUserId: readOptionalClerkUserId(req),
    guestSessionToken: readGuestSessionToken(req),
  });
  res.status(200).json(result);
}

export async function leaveTogetherRoom(req, res) {
  const result = resolveTogetherService(req).leaveRoom({
    roomId: req.params.roomId,
    guestSessionToken: readGuestSessionToken(req),
  });
  res.clearCookie(TOGETHER_GUEST_COOKIE_NAME, resolveCookieOptions(req));
  res.status(200).json(result);
}
