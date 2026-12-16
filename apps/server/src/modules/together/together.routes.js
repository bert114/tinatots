import {
  approveTogetherResultRequestSchema,
  createTogetherRoomRequestSchema,
  listTogetherSignalsQuerySchema,
  retakeTogetherRequestSchema,
  sendTogetherSignalRequestSchema,
  submitTogetherShotRequestSchema,
  togetherDecisionRequestSchema,
  togetherInviteTokenParamSchema,
  togetherJoinRequestBodySchema,
  togetherRequestParamsSchema,
  togetherRoomIdParamSchema,
  updateTogetherParticipantRequestSchema,
  updateTogetherPosePromptRequestSchema,
  updateTogetherSceneRequestSchema,
} from '@photostudio/shared';
import { Router } from 'express';
import { ensureLocalUser, requireClerkAuth } from '../../middleware/clerk-auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import {
  approveTogetherResult,
  cancelTogetherCountdown,
  createTogetherRoom,
  decideTogetherJoinRequest,
  endTogetherRoom,
  getTogetherGuestStatus,
  getTogetherInviteInfo,
  getTogetherRoom,
  getTogetherServerTime,
  interruptTogetherParticipant,
  leaveTogetherRoom,
  listTogetherSignals,
  resumeTogetherParticipant,
  retakeTogetherReview,
  revokeTogetherInvite,
  sendTogetherSignal,
  submitTogetherJoinRequest,
  submitTogetherShot,
  updateTogetherParticipant,
  updateTogetherPosePrompt,
  updateTogetherScene,
} from './together.controller.js';

export const togetherRouter = Router();

togetherRouter.use((_req, res, next) => {
  // Responses vary by the caller's session and can include private stage data.
  res.set('Cache-Control', 'private, no-store');
  next();
});

togetherRouter.get('/time', getTogetherServerTime);

// Host routes (authenticated via Clerk + JIT local user)
togetherRouter.post(
  '/rooms',
  requireClerkAuth,
  ensureLocalUser,
  validateBody(createTogetherRoomRequestSchema),
  createTogetherRoom
);
togetherRouter.get(
  '/rooms/:roomId',
  requireClerkAuth,
  ensureLocalUser,
  validateParams(togetherRoomIdParamSchema),
  getTogetherRoom
);
togetherRouter.post(
  '/rooms/:roomId/revoke',
  requireClerkAuth,
  ensureLocalUser,
  validateParams(togetherRoomIdParamSchema),
  revokeTogetherInvite
);
togetherRouter.post(
  '/rooms/:roomId/requests/:requestId/decision',
  requireClerkAuth,
  ensureLocalUser,
  validateParams(togetherRequestParamsSchema),
  validateBody(togetherDecisionRequestSchema),
  decideTogetherJoinRequest
);
togetherRouter.post(
  '/rooms/:roomId/end',
  requireClerkAuth,
  ensureLocalUser,
  validateParams(togetherRoomIdParamSchema),
  endTogetherRoom
);
togetherRouter.patch(
  '/rooms/:roomId/scene',
  requireClerkAuth,
  ensureLocalUser,
  validateParams(togetherRoomIdParamSchema),
  validateBody(updateTogetherSceneRequestSchema),
  updateTogetherScene
);
togetherRouter.patch(
  '/rooms/:roomId/pose-prompt',
  validateParams(togetherRoomIdParamSchema),
  validateBody(updateTogetherPosePromptRequestSchema),
  updateTogetherPosePrompt
);
togetherRouter.patch(
  '/rooms/:roomId/participant',
  validateParams(togetherRoomIdParamSchema),
  validateBody(updateTogetherParticipantRequestSchema),
  updateTogetherParticipant
);
togetherRouter.post(
  '/rooms/:roomId/capture/cancel',
  validateParams(togetherRoomIdParamSchema),
  cancelTogetherCountdown
);
togetherRouter.post(
  '/rooms/:roomId/capture/shot',
  validateParams(togetherRoomIdParamSchema),
  validateBody(submitTogetherShotRequestSchema),
  submitTogetherShot
);
togetherRouter.post(
  '/rooms/:roomId/review/retake',
  validateParams(togetherRoomIdParamSchema),
  validateBody(retakeTogetherRequestSchema),
  retakeTogetherReview
);
togetherRouter.post(
  '/rooms/:roomId/review/approve',
  validateParams(togetherRoomIdParamSchema),
  validateBody(approveTogetherResultRequestSchema),
  approveTogetherResult
);
togetherRouter.post(
  '/rooms/:roomId/signals',
  validateParams(togetherRoomIdParamSchema),
  validateBody(sendTogetherSignalRequestSchema),
  sendTogetherSignal
);
togetherRouter.get(
  '/rooms/:roomId/signals',
  validateParams(togetherRoomIdParamSchema),
  validateQuery(listTogetherSignalsQuerySchema),
  listTogetherSignals
);
togetherRouter.post(
  '/rooms/:roomId/interrupt',
  validateParams(togetherRoomIdParamSchema),
  interruptTogetherParticipant
);
togetherRouter.post(
  '/rooms/:roomId/resume',
  validateParams(togetherRoomIdParamSchema),
  resumeTogetherParticipant
);

// Public guest routes (no Clerk account required; bound via HttpOnly guest cookie)
togetherRouter.get(
  '/invites/:token',
  validateParams(togetherInviteTokenParamSchema),
  getTogetherInviteInfo
);
togetherRouter.post(
  '/invites/:token/join-request',
  validateParams(togetherInviteTokenParamSchema),
  validateBody(togetherJoinRequestBodySchema),
  submitTogetherJoinRequest
);
togetherRouter.get(
  '/invites/:token/status',
  validateParams(togetherInviteTokenParamSchema),
  getTogetherGuestStatus
);
togetherRouter.post(
  '/rooms/:roomId/leave',
  validateParams(togetherRoomIdParamSchema),
  leaveTogetherRoom
);

export default togetherRouter;
