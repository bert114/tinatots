import Joi from 'joi';

export const TOGETHER_INVITE_TTL_MS = 15 * 60 * 1000;
export const TOGETHER_MAX_DISPLAY_NAME_LENGTH = 40;
export const TOGETHER_MAX_GUEST_NAME_LENGTH = TOGETHER_MAX_DISPLAY_NAME_LENGTH;

/** Hide both public invite URLs and their API equivalents in diagnostics. */
export function redactTogetherInviteUrl(url) {
  return typeof url === 'string'
    ? url.replace(/(\/together\/(?:invites\/)?)[a-z0-9_-]{16,}(?=[/?#]|$)/gi, '$1[REDACTED]')
    : url;
}

export const TOGETHER_ROOM_STATUSES = ['waiting_for_guest', 'active', 'ended'];
export const TOGETHER_INVITE_STATUSES = ['open', 'consumed', 'revoked', 'expired'];
export const TOGETHER_REQUEST_STATUSES = ['pending', 'approved', 'declined', 'cancelled'];
export const TOGETHER_DECISIONS = ['approve', 'decline'];

export const TOGETHER_SCENES = Object.freeze([
  { id: 'cozy_cafe', label: 'Cozy Café' },
  { id: 'sunset_beach', label: 'Sunset Beach' },
  { id: 'cherry_blossom_garden', label: 'Cherry Blossom Garden' },
  { id: 'romantic_evening_sky', label: 'Romantic Evening Sky' },
  { id: 'classic_photo_studio', label: 'Classic Photo Studio' },
  { id: 'cozy_living_room', label: 'Cozy Living Room' },
]);
export const TOGETHER_SCENE_IDS = TOGETHER_SCENES.map((scene) => scene.id);
export const TOGETHER_SHOT_COUNTS = [1, 3];
export const TOGETHER_CAMERA_STATES = [
  'off',
  'previewing_privately',
  'sharing',
  'paused_error',
  'reconnecting',
];
export const TOGETHER_TRANSFORM_LIMITS = Object.freeze({
  minX: -0.45,
  maxX: 0.45,
  minY: -0.35,
  maxY: 0.35,
  minScale: 0.5,
  maxScale: 1.8,
});
export const TOGETHER_DEFAULT_HOST_TRANSFORM = Object.freeze({
  x: -0.22,
  y: 0,
  scale: 1,
  mirrored: false,
});
export const TOGETHER_DEFAULT_GUEST_TRANSFORM = Object.freeze({
  x: 0.22,
  y: 0,
  scale: 1,
  mirrored: false,
});
export const TOGETHER_STAGE_PHASES = ['posing', 'countdown', 'review'];
export const TOGETHER_COUNTDOWN_MS = 3000;
export const TOGETHER_MAX_SYNC_DELTA_MS = 150;
export const TOGETHER_RETAKE_MODES = ['single_shot', 'restart'];
export const TOGETHER_SIGNAL_TYPES = ['offer', 'answer', 'ice_candidate'];
export const TOGETHER_MAX_BUFFERED_SIGNALS = 64;
export const TOGETHER_POSE_PROMPTS = Object.freeze([
  {
    id: 'half_heart',
    label: 'Half Heart',
    prompt: 'Make half a heart each. Bring your fingertips together.',
  },
  {
    id: 'virtual_hug',
    label: 'Virtual Hug',
    prompt: 'Reach toward each other and wrap your arms around the middle.',
  },
  {
    id: 'lean_on_me',
    label: 'Lean on Me',
    prompt: 'Line up your shoulders and lean in.',
  },
  {
    id: 'copy_my_pose',
    label: 'Copy My Pose',
    prompt: 'Take turns making a face. Can the other person match it?',
  },
  {
    id: 'silly_together',
    label: 'Silly Together',
    prompt: 'Try to surprise each other on the last count.',
  },
]);
export const TOGETHER_POSE_PROMPT_IDS = TOGETHER_POSE_PROMPTS.map((item) => item.id);
export const TOGETHER_POSE_PROMPT_ACTIONS = ['select', 'skip', 'clear'];
export const TOGETHER_FILTERS = Object.freeze([
  { id: 'original', label: 'Original' },
  { id: 'warm', label: 'Warm Glow' },
  { id: 'vivid', label: 'Vivid Pop' },
  { id: 'soft_glow', label: 'Soft Glow' },
  { id: 'retro_film', label: 'Retro Film' },
  { id: 'bw', label: 'Classic B&W' },
]);
export const TOGETHER_FILTER_IDS = TOGETHER_FILTERS.map((item) => item.id);
export const TOGETHER_PROPS = Object.freeze([
  { id: 'none', label: 'No prop' },
  { id: 'hearts_halo', label: 'Heart Halo' },
  { id: 'sparkle_stars', label: 'Sparkle Stars' },
  { id: 'blossom_petals', label: 'Blossom Petals' },
  { id: 'matching_shades', label: 'Matching Shades' },
]);
export const TOGETHER_PROP_IDS = TOGETHER_PROPS.map((item) => item.id);
export const TOGETHER_FRAMES = Object.freeze([
  { id: 'none', label: 'No frame' },
  { id: 'blossom_border', label: 'Blossom Stationery' },
  { id: 'polaroid_clean', label: 'Classic Polaroid' },
  { id: 'film_strip', label: 'Retro Film Strip' },
  { id: 'evening_gold', label: 'Evening Gold' },
]);
export const TOGETHER_FRAME_IDS = TOGETHER_FRAMES.map((item) => item.id);

const resourceIdRule = Joi.string()
  .trim()
  .min(1)
  .max(128)
  .pattern(/^[a-zA-Z0-9_-]+$/);

const inviteTokenRule = Joi.string()
  .trim()
  .min(16)
  .max(128)
  .pattern(/^[a-zA-Z0-9_-]+$/);

const displayNameRule = Joi.string().trim().min(1).max(TOGETHER_MAX_DISPLAY_NAME_LENGTH);

export const togetherRoomIdParamSchema = Joi.object({
  roomId: resourceIdRule.required(),
});

export const togetherRequestParamsSchema = Joi.object({
  roomId: resourceIdRule.required(),
  requestId: resourceIdRule.required(),
});

export const togetherInviteTokenParamSchema = Joi.object({
  token: inviteTokenRule.required(),
});

export const createTogetherRoomRequestSchema = Joi.object({
  hostDisplayName: displayNameRule.optional(),
}).default({});

export const togetherJoinRequestBodySchema = Joi.object({
  guestName: displayNameRule.required(),
});

export const togetherDecisionRequestSchema = Joi.object({
  decision: Joi.string()
    .valid(...TOGETHER_DECISIONS)
    .required(),
});

const transformXRule = Joi.number()
  .min(TOGETHER_TRANSFORM_LIMITS.minX)
  .max(TOGETHER_TRANSFORM_LIMITS.maxX);
const transformYRule = Joi.number()
  .min(TOGETHER_TRANSFORM_LIMITS.minY)
  .max(TOGETHER_TRANSFORM_LIMITS.maxY);
const transformScaleRule = Joi.number()
  .min(TOGETHER_TRANSFORM_LIMITS.minScale)
  .max(TOGETHER_TRANSFORM_LIMITS.maxScale);

export const togetherTransformDtoSchema = Joi.object({
  x: transformXRule.required(),
  y: transformYRule.required(),
  scale: transformScaleRule.required(),
  mirrored: Joi.boolean().required(),
});

export const togetherTransformPatchSchema = Joi.object({
  x: transformXRule.optional(),
  y: transformYRule.optional(),
  scale: transformScaleRule.optional(),
  mirrored: Joi.boolean().optional(),
}).min(1);

export const togetherParticipantStageDtoSchema = Joi.object({
  displayName: Joi.string().required(),
  cameraState: Joi.string()
    .valid(...TOGETHER_CAMERA_STATES)
    .required(),
  micMuted: Joi.boolean().required(),
  shareConsentGiven: Joi.boolean().required(),
  ready: Joi.boolean().required(),
  transform: togetherTransformDtoSchema.required(),
});

export const togetherShotContributionDtoSchema = Joi.object({
  capturedAt: Joi.string().isoDate().required(),
  transform: togetherTransformDtoSchema.required(),
  snapshotDataUrl: Joi.string().max(150_000).allow(null).required(),
});

export const togetherShotDtoSchema = Joi.object({
  index: Joi.number().integer().min(0).max(2).required(),
  host: togetherShotContributionDtoSchema.allow(null).required(),
  guest: togetherShotContributionDtoSchema.allow(null).required(),
  paired: Joi.boolean().required(),
  captureDeltaMs: Joi.number().integer().min(0).allow(null).default(null),
});

export const togetherCaptureStateDtoSchema = Joi.object({
  phase: Joi.string()
    .valid(...TOGETHER_STAGE_PHASES)
    .required(),
  countdownEndsAt: Joi.string().isoDate().allow(null).required(),
  activeShotIndex: Joi.number().integer().min(0).max(2).allow(null).required(),
  retakingShotIndex: Joi.number().integer().min(0).max(2).allow(null).required(),
  shots: Joi.array().items(togetherShotDtoSchema).max(3).required(),
  resultVersion: Joi.number().integer().min(0).required(),
  approvals: Joi.object({
    host: Joi.boolean().required(),
    guest: Joi.boolean().required(),
  }).required(),
  mutuallyApproved: Joi.boolean().required(),
});

export const togetherStageDtoSchema = Joi.object({
  sceneId: Joi.string()
    .valid(...TOGETHER_SCENE_IDS)
    .required(),
  shotCount: Joi.number()
    .integer()
    .valid(...TOGETHER_SHOT_COUNTS)
    .required(),
  posePromptId: Joi.string()
    .valid(...TOGETHER_POSE_PROMPT_IDS)
    .allow(null)
    .default(null),
  filterId: Joi.string()
    .valid(...TOGETHER_FILTER_IDS)
    .default('original'),
  propId: Joi.string()
    .valid(...TOGETHER_PROP_IDS)
    .default('none'),
  frameId: Joi.string()
    .valid(...TOGETHER_FRAME_IDS)
    .default('none'),
  host: togetherParticipantStageDtoSchema.required(),
  guest: togetherParticipantStageDtoSchema.allow(null).required(),
  capture: togetherCaptureStateDtoSchema.required(),
});

export const updateTogetherPosePromptRequestSchema = Joi.object({
  action: Joi.string()
    .valid(...TOGETHER_POSE_PROMPT_ACTIONS)
    .required(),
  posePromptId: Joi.when('action', {
    is: 'select',
    then: Joi.string()
      .valid(...TOGETHER_POSE_PROMPT_IDS)
      .required(),
    otherwise: Joi.forbidden(),
  }),
});

export const submitTogetherShotRequestSchema = Joi.object({
  shotIndex: Joi.number().integer().min(0).max(2).required(),
  snapshotDataUrl: Joi.string().max(150_000).allow(null).optional(),
  clientCapturedAtMs: Joi.number().integer().min(0).optional(),
  clockOffsetMs: Joi.number().integer().min(-86_400_000).max(86_400_000).optional(),
});

export const retakeTogetherRequestSchema = Joi.object({
  mode: Joi.string()
    .valid(...TOGETHER_RETAKE_MODES)
    .required(),
  shotIndex: Joi.when('mode', {
    is: 'single_shot',
    then: Joi.number().integer().min(0).max(2).required(),
    otherwise: Joi.forbidden(),
  }),
});

export const approveTogetherResultRequestSchema = Joi.object({
  resultVersion: Joi.number().integer().min(1).required(),
  approved: Joi.boolean().required(),
});

export const updateTogetherSceneRequestSchema = Joi.object({
  sceneId: Joi.string()
    .valid(...TOGETHER_SCENE_IDS)
    .optional(),
  shotCount: Joi.number()
    .integer()
    .valid(...TOGETHER_SHOT_COUNTS)
    .optional(),
  filterId: Joi.string()
    .valid(...TOGETHER_FILTER_IDS)
    .optional(),
  propId: Joi.string()
    .valid(...TOGETHER_PROP_IDS)
    .optional(),
  frameId: Joi.string()
    .valid(...TOGETHER_FRAME_IDS)
    .optional(),
}).min(1);

export const updateTogetherParticipantRequestSchema = Joi.object({
  cameraState: Joi.string()
    .valid(...TOGETHER_CAMERA_STATES)
    .optional(),
  micMuted: Joi.boolean().optional(),
  shareConsentGiven: Joi.boolean().optional(),
  ready: Joi.boolean().optional(),
  transform: togetherTransformPatchSchema.optional(),
  resetTransform: Joi.boolean().optional(),
}).min(1);

export const togetherParticipantUpdateResponseSchema = Joi.object({
  role: Joi.string().valid('host', 'guest').required(),
  roomId: Joi.string().required(),
  stage: togetherStageDtoSchema.required(),
});

export const togetherParticipantDtoSchema = Joi.object({
  id: Joi.string().required(),
  displayName: Joi.string().required(),
  joinedAt: Joi.string().isoDate().required(),
});

export const togetherPendingRequestDtoSchema = Joi.object({
  id: Joi.string().required(),
  guestName: Joi.string().required(),
  status: Joi.string()
    .valid(...TOGETHER_REQUEST_STATUSES)
    .required(),
  createdAt: Joi.string().isoDate().required(),
});

export const togetherRoomDtoSchema = Joi.object({
  id: Joi.string().required(),
  status: Joi.string()
    .valid(...TOGETHER_ROOM_STATUSES)
    .required(),
  inviteToken: Joi.string().allow(null).required(),
  inviteStatus: Joi.string()
    .valid(...TOGETHER_INVITE_STATUSES)
    .required(),
  inviteExpiresAt: Joi.string().isoDate().required(),
  host: togetherParticipantDtoSchema.required(),
  guest: togetherParticipantDtoSchema.allow(null).required(),
  pendingRequest: togetherPendingRequestDtoSchema.allow(null).required(),
  maxParticipants: Joi.number().integer().valid(2).required(),
  stage: togetherStageDtoSchema.required(),
  createdAt: Joi.string().isoDate().required(),
  endedAt: Joi.string().isoDate().allow(null).required(),
});

export const togetherRoomResponseSchema = Joi.object({
  room: togetherRoomDtoSchema.required(),
});

export const togetherInviteInfoResponseSchema = Joi.object({
  invite: Joi.object({
    status: Joi.string()
      .valid(...TOGETHER_INVITE_STATUSES)
      .required(),
    hostDisplayName: Joi.string().allow(null).required(),
    expiresAt: Joi.string().isoDate().allow(null).required(),
    canRequestEntry: Joi.boolean().required(),
    reason: Joi.string().allow(null).required(),
  }).required(),
});

export const togetherJoinRequestResponseSchema = Joi.object({
  request: Joi.object({
    id: Joi.string().required(),
    roomId: Joi.string().required(),
    guestName: Joi.string().required(),
    status: Joi.string()
      .valid(...TOGETHER_REQUEST_STATUSES)
      .required(),
    createdAt: Joi.string().isoDate().required(),
  }).required(),
});

export const togetherGuestStatusResponseSchema = Joi.object({
  status: Joi.string()
    .valid('open', 'hosting', 'pending', 'approved', 'declined', 'cancelled', 'ended', 'unavailable')
    .required(),
  roomId: Joi.string().allow(null).required(),
  requestId: Joi.string().allow(null).required(),
  guestName: Joi.string().allow(null).required(),
  hostDisplayName: Joi.string().allow(null).required(),
  roomStatus: Joi.string()
    .valid(...TOGETHER_ROOM_STATUSES)
    .allow(null)
    .required(),
  inviteStatus: Joi.string()
    .valid(...TOGETHER_INVITE_STATUSES)
    .allow(null)
    .required(),
  stage: togetherStageDtoSchema.allow(null).required(),
  reason: Joi.string().allow(null).required(),
});

export const togetherLeaveResponseSchema = Joi.object({
  left: Joi.boolean().required(),
  roomId: Joi.string().required(),
});

export const sendTogetherSignalRequestSchema = Joi.object({
  type: Joi.string()
    .valid(...TOGETHER_SIGNAL_TYPES)
    .required(),
  payload: Joi.object({
    sdp: Joi.string().max(65_536).optional(),
    type: Joi.string().valid('offer', 'answer').optional(),
    candidate: Joi.string().max(4096).allow('').optional(),
    sdpMid: Joi.string().max(128).allow(null, '').optional(),
    sdpMLineIndex: Joi.number().integer().min(0).max(32).allow(null).optional(),
  })
    .unknown(false)
    .required(),
});

export const listTogetherSignalsQuerySchema = Joi.object({
  afterSeq: Joi.number().integer().min(0).default(0),
});

export const togetherSignalDtoSchema = Joi.object({
  seq: Joi.number().integer().min(1).required(),
  fromRole: Joi.string().valid('host', 'guest').required(),
  type: Joi.string()
    .valid(...TOGETHER_SIGNAL_TYPES)
    .required(),
  payload: Joi.object().required(),
  createdAt: Joi.string().isoDate().required(),
});

export const sendTogetherSignalResponseSchema = Joi.object({
  signal: togetherSignalDtoSchema.required(),
});

export const listTogetherSignalsResponseSchema = Joi.object({
  signals: Joi.array().items(togetherSignalDtoSchema).required(),
  latestSeq: Joi.number().integer().min(0).required(),
});

export const togetherTimeResponseSchema = Joi.object({
  serverNowMs: Joi.number().integer().min(0).required(),
  serverNow: Joi.string().isoDate().required(),
});
