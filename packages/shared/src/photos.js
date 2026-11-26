import Joi from 'joi';
import { userDtoSchema } from './auth.js';
import {
  ALLOWED_IMAGE_MIMES,
  MAX_BATCH_FILES,
  MAX_UPLOAD_BYTES,
} from './constants.js';

/** Canonical file extension mapping for allowed image MIME types. */
export const MIME_TO_EXTENSION = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

function toIsoStringOrNull(value) {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

export const presignBatchItemSchema = Joi.object({
  filename: Joi.string().trim().min(1).max(255).required(),
  mimeType: Joi.string()
    .valid(...ALLOWED_IMAGE_MIMES)
    .required(),
  sizeBytes: Joi.number().integer().min(1).max(MAX_UPLOAD_BYTES).required(),
  capturedAt: Joi.string().isoDate().allow(null).optional(),
});

export const presignBatchRequestSchema = Joi.object({
  files: Joi.array().items(presignBatchItemSchema).min(1).max(MAX_BATCH_FILES).required(),
});

export const photoIdParamSchema = Joi.object({
  id: Joi.string()
    .trim()
    .min(1)
    .max(128)
    .pattern(/^[a-zA-Z0-9_-]+$/)
    .required(),
});

export const listPhotosQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(60),
  offset: Joi.number().integer().min(0).default(0),
  trashed: Joi.boolean().default(false),
});

export const photoDtoSchema = Joi.object({
  id: Joi.string().required(),
  filename: Joi.string().required(),
  mimeType: Joi.string().required(),
  sizeBytes: Joi.number().integer().min(0).required(),
  editedBytes: Joi.number().integer().min(0).required(),
  width: Joi.number().integer().min(0).required(),
  height: Joi.number().integer().min(0).required(),
  capturedAt: Joi.string().isoDate().allow(null).required(),
  isTrashed: Joi.boolean().required(),
  trashedAt: Joi.string().isoDate().allow(null).default(null),
  createdAt: Joi.string().isoDate().required(),
  updatedAt: Joi.string().isoDate().required(),
  thumbnailUrl: Joi.string().uri().allow(null).required(),
  viewUrl: Joi.string().uri().allow(null).required(),
});

export const presignItemDtoSchema = Joi.object({
  photoId: Joi.string().required(),
  filename: Joi.string().required(),
  mimeType: Joi.string()
    .valid(...ALLOWED_IMAGE_MIMES)
    .required(),
  sizeBytes: Joi.number().integer().min(1).max(MAX_UPLOAD_BYTES).required(),
  objectKey: Joi.string().required(),
  uploadUrl: Joi.string().uri().required(),
  method: Joi.string().valid('PUT', 'POST').required(),
  headers: Joi.object().pattern(Joi.string(), Joi.string()).required(),
  fields: Joi.object().pattern(Joi.string(), Joi.string()).optional(),
  expiresAt: Joi.string().isoDate().required(),
});

export const presignBatchResponseSchema = Joi.object({
  items: Joi.array().items(presignItemDtoSchema).required(),
});

export const completePhotoResponseSchema = Joi.object({
  photo: photoDtoSchema.required(),
  user: userDtoSchema.required(),
});

export const listPhotosResponseSchema = Joi.object({
  photos: Joi.array().items(photoDtoSchema).required(),
  total: Joi.number().integer().min(0).required(),
});

export const photoDetailResponseSchema = Joi.object({
  photo: photoDtoSchema.required(),
});

export const deletePhotoResponseSchema = Joi.object({
  deleted: Joi.boolean().required(),
  id: Joi.string().required(),
  trashedAt: Joi.string().isoDate().required(),
});

export const restorePhotoResponseSchema = Joi.object({
  restored: Joi.boolean().required(),
  id: Joi.string().required(),
});

export const permanentDeletePhotoResponseSchema = Joi.object({
  deleted: Joi.boolean().required(),
  id: Joi.string().required(),
  reclaimedBytes: Joi.number().integer().min(0).required(),
  user: userDtoSchema.required(),
});

/** Maps a PostgreSQL `photos` row plus short-lived signed media URLs into a public DTO. */
export function mapPhotoRowToDto(row, { thumbnailUrl = null, viewUrl = null } = {}) {
  return {
    id: row.id,
    filename: row.filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    editedBytes: Number(row.edited_bytes ?? 0),
    width: Number(row.width ?? 0),
    height: Number(row.height ?? 0),
    capturedAt: toIsoStringOrNull(row.captured_at),
    isTrashed: Boolean(row.is_trashed),
    trashedAt: toIsoStringOrNull(row.trashed_at),
    createdAt: toIsoStringOrNull(row.created_at),
    updatedAt: toIsoStringOrNull(row.updated_at),
    thumbnailUrl,
    viewUrl,
  };
}
