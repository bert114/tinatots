import Joi from 'joi';
import { ALBUM_DELETE_MODES, ALBUM_SORT_PREFERENCES } from './constants.js';
import { photoDtoSchema } from './photos.js';

function toIsoStringOrNull(value) {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

const resourceIdRule = Joi.string()
  .trim()
  .min(1)
  .max(128)
  .pattern(/^[a-zA-Z0-9_-]+$/);

export const albumIdParamSchema = Joi.object({
  id: resourceIdRule.required(),
});

export const albumPhotoParamsSchema = Joi.object({
  id: resourceIdRule.required(),
  photoId: resourceIdRule.required(),
});

export const createAlbumRequestSchema = Joi.object({
  title: Joi.string().trim().min(1).max(120).required(),
  description: Joi.string().trim().max(500).allow('', null).optional(),
  customDate: Joi.string().isoDate().allow(null).optional(),
  coverPhotoId: resourceIdRule.allow(null).optional(),
  sortPreference: Joi.string()
    .valid(...ALBUM_SORT_PREFERENCES)
    .default('date_taken_desc'),
  photoIds: Joi.array().items(resourceIdRule).max(100).unique().default([]),
});

export const updateAlbumRequestSchema = Joi.object({
  title: Joi.string().trim().min(1).max(120).optional(),
  description: Joi.string().trim().max(500).allow('', null).optional(),
  customDate: Joi.string().isoDate().allow(null).optional(),
  coverPhotoId: resourceIdRule.allow(null).optional(),
  sortPreference: Joi.string()
    .valid(...ALBUM_SORT_PREFERENCES)
    .optional(),
}).min(1);

export const albumPhotosModifyRequestSchema = Joi.object({
  photoIds: Joi.array().items(resourceIdRule).min(1).max(100).unique().required(),
});

export const reorderAlbumPhotosRequestSchema = Joi.object({
  photoIds: Joi.array().items(resourceIdRule).min(1).max(1000).unique().required(),
});

export const deleteAlbumQuerySchema = Joi.object({
  mode: Joi.string()
    .valid(...ALBUM_DELETE_MODES)
    .default('album_only'),
});

export const albumDtoSchema = Joi.object({
  id: Joi.string().required(),
  title: Joi.string().required(),
  description: Joi.string().allow(null).required(),
  customDate: Joi.string().isoDate().allow(null).required(),
  coverPhotoId: Joi.string().allow(null).required(),
  coverThumbnailUrl: Joi.string().uri().allow(null).required(),
  sortPreference: Joi.string()
    .valid(...ALBUM_SORT_PREFERENCES)
    .required(),
  photoCount: Joi.number().integer().min(0).required(),
  createdAt: Joi.string().isoDate().required(),
  updatedAt: Joi.string().isoDate().required(),
});

export const listAlbumsResponseSchema = Joi.object({
  albums: Joi.array().items(albumDtoSchema).required(),
});

export const albumResponseSchema = Joi.object({
  album: albumDtoSchema.required(),
});

export const albumDetailResponseSchema = Joi.object({
  album: albumDtoSchema.required(),
  photos: Joi.array().items(photoDtoSchema).required(),
});

export const albumPhotosModifyResponseSchema = Joi.object({
  album: albumDtoSchema.required(),
  addedCount: Joi.number().integer().min(0).optional(),
  removed: Joi.boolean().optional(),
});

export const deleteAlbumResponseSchema = Joi.object({
  deleted: Joi.boolean().required(),
  id: Joi.string().required(),
  mode: Joi.string()
    .valid(...ALBUM_DELETE_MODES)
    .required(),
  trashedPhotosCount: Joi.number().integer().min(0).default(0),
});

/** Maps a PostgreSQL `albums` row plus signed cover thumbnail URL into a public DTO. */
export function mapAlbumRowToDto(row, { coverThumbnailUrl = null } = {}) {
  return {
    id: row.id,
    title: row.title,
    description: row.description ? String(row.description) : null,
    customDate: toIsoStringOrNull(row.custom_date),
    coverPhotoId: row.cover_photo_id ?? null,
    coverThumbnailUrl,
    sortPreference: row.sort_preference ?? 'date_taken_desc',
    photoCount: Number(row.photo_count ?? 0),
    createdAt: toIsoStringOrNull(row.created_at),
    updatedAt: toIsoStringOrNull(row.updated_at),
  };
}
