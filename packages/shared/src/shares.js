import Joi from 'joi';

export const SHARE_TARGET_TYPES = ['photo', 'album'];
export const SHARE_LINK_STATUSES = ['active', 'expired', 'revoked'];
export const SHARE_PIN_MIN_LENGTH = 4;
export const SHARE_PIN_MAX_LENGTH = 32;
export const SHARE_PIN_MAX_ATTEMPTS = 5;
export const SHARE_PIN_WINDOW_MS = 15 * 60 * 1000;

const resourceIdRule = Joi.string()
  .trim()
  .min(1)
  .max(128)
  .pattern(/^[a-zA-Z0-9_-]+$/);

const shareTokenRule = Joi.string()
  .trim()
  .min(16)
  .max(128)
  .pattern(/^[a-zA-Z0-9_-]+$/);

export const shareLinkIdParamSchema = Joi.object({
  id: resourceIdRule.required(),
});

export const createShareLinkRequestSchema = Joi.object({
  targetType: Joi.string()
    .valid(...SHARE_TARGET_TYPES)
    .required(),
  targetId: resourceIdRule.required(),
  pin: Joi.string()
    .trim()
    .min(SHARE_PIN_MIN_LENGTH)
    .max(SHARE_PIN_MAX_LENGTH)
    .allow(null, '')
    .optional(),
  expiresAt: Joi.string().isoDate().allow(null).optional(),
  allowDownload: Joi.boolean().default(true),
  stripExif: Joi.boolean().default(true),
});

export const listShareLinksQuerySchema = Joi.object({
  targetType: Joi.string()
    .valid(...SHARE_TARGET_TYPES)
    .optional(),
  targetId: resourceIdRule.optional(),
});

export const shareLinkDtoSchema = Joi.object({
  id: Joi.string().required(),
  targetType: Joi.string()
    .valid(...SHARE_TARGET_TYPES)
    .required(),
  targetId: Joi.string().required(),
  token: Joi.string().required(),
  hasPin: Joi.boolean().required(),
  allowDownload: Joi.boolean().required(),
  stripExif: Joi.boolean().required(),
  status: Joi.string()
    .valid(...SHARE_LINK_STATUSES)
    .required(),
  expiresAt: Joi.string().isoDate().allow(null).required(),
  revokedAt: Joi.string().isoDate().allow(null).required(),
  createdAt: Joi.string().isoDate().required(),
});

export const shareLinkResponseSchema = Joi.object({
  shareLink: shareLinkDtoSchema.required(),
});

export const listShareLinksResponseSchema = Joi.object({
  shareLinks: Joi.array().items(shareLinkDtoSchema).required(),
});

export const shareTokenParamSchema = Joi.object({
  token: shareTokenRule.required(),
});

export const sharePublicMediaParamsSchema = Joi.object({
  token: shareTokenRule.required(),
  photoId: resourceIdRule.required(),
});

export const unlockShareLinkRequestSchema = Joi.object({
  pin: Joi.string()
    .trim()
    .min(SHARE_PIN_MIN_LENGTH)
    .max(SHARE_PIN_MAX_LENGTH)
    .required(),
});

export const publicShareMediaQuerySchema = Joi.object({
  download: Joi.boolean().default(false),
});

export const publicSharedPhotoDtoSchema = Joi.object({
  id: Joi.string().required(),
  filename: Joi.string().required(),
  mimeType: Joi.string().required(),
  width: Joi.number().integer().positive().allow(null).required(),
  height: Joi.number().integer().positive().allow(null).required(),
  caption: Joi.string().allow(null).required(),
  mediaPath: Joi.string().required(),
  downloadPath: Joi.string().allow(null).required(),
  createdAt: Joi.string().isoDate().required(),
});

export const publicSharedAlbumDtoSchema = Joi.object({
  id: Joi.string().required(),
  title: Joi.string().required(),
  description: Joi.string().allow(null).required(),
  customDate: Joi.string().isoDate().allow(null).required(),
  photos: Joi.array().items(publicSharedPhotoDtoSchema).required(),
});

export const publicShareDtoSchema = Joi.object({
  token: Joi.string().required(),
  targetType: Joi.string()
    .valid(...SHARE_TARGET_TYPES)
    .required(),
  requiresPin: Joi.boolean().required(),
  unlocked: Joi.boolean().required(),
  allowDownload: Joi.boolean().required(),
  stripExif: Joi.boolean().required(),
  expiresAt: Joi.string().isoDate().allow(null).required(),
  photo: publicSharedPhotoDtoSchema.allow(null).required(),
  album: publicSharedAlbumDtoSchema.allow(null).required(),
});

export const publicShareResponseSchema = Joi.object({
  share: publicShareDtoSchema.required(),
});
