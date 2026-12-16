import Joi from 'joi';
import { userDtoSchema } from './auth.js';
import {
  BOOTH_FILTER_PRESETS,
  COMPRESS_OUTPUT_FORMATS,
  EDITOR_ASPECT_PRESETS,
  EDITOR_COLLAGE_TEMPLATES,
  EDITOR_LAYER_TYPES,
  EDITOR_SHAPE_TYPES,
  SAVE_VERSION_MODES,
} from './constants.js';
import { photoDtoSchema } from './photos.js';

function toIsoStringOrNull(value) {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

/** Baseline neutral adjustments for a non-destructive Studio Editor project. */
export const DEFAULT_EDITOR_ADJUSTMENTS = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  warmth: 0,
  sharpness: 0,
  vignette: 0,
  filterPreset: 'original',
  filterIntensity: 100,
  rotation: 0,
  fineAngle: 0,
  flipH: false,
  flipV: false,
  aspectPreset: 'original',
  collageTemplate: 'none',
  collageSlots: [],
};

export const editorCollageSlotSchema = Joi.object({
  slotIndex: Joi.number().integer().min(1).max(3).required(),
  photoId: Joi.string().trim().min(1).max(128).required(),
  url: Joi.string().uri().required(),
  filename: Joi.string().trim().max(255).allow('', null).optional(),
});

export const editorAdjustmentsSchema = Joi.object({
  brightness: Joi.number().min(-100).max(100).default(0),
  contrast: Joi.number().min(-100).max(100).default(0),
  saturation: Joi.number().min(-100).max(100).default(0),
  exposure: Joi.number().min(-100).max(100).default(0),
  highlights: Joi.number().min(-100).max(100).default(0),
  shadows: Joi.number().min(-100).max(100).default(0),
  warmth: Joi.number().min(-100).max(100).default(0),
  sharpness: Joi.number().min(0).max(100).default(0),
  vignette: Joi.number().min(0).max(100).default(0),
  filterPreset: Joi.string()
    .valid(...BOOTH_FILTER_PRESETS.map((p) => p.id))
    .default('original'),
  filterIntensity: Joi.number().min(0).max(100).default(100),
  rotation: Joi.number().valid(0, 90, 180, 270).default(0),
  fineAngle: Joi.number().min(-45).max(45).default(0),
  flipH: Joi.boolean().default(false),
  flipV: Joi.boolean().default(false),
  aspectPreset: Joi.string()
    .valid(...EDITOR_ASPECT_PRESETS)
    .default('original'),
  collageTemplate: Joi.string()
    .valid(...EDITOR_COLLAGE_TEMPLATES.map((t) => t.id))
    .default('none'),
  collageSlots: Joi.array().items(editorCollageSlotSchema).max(3).default([]),
});

export const editorLayerSchema = Joi.object({
  id: Joi.string().trim().min(1).max(128).required(),
  type: Joi.string()
    .valid(...EDITOR_LAYER_TYPES)
    .required(),
  x: Joi.number().min(0).max(100).default(50),
  y: Joi.number().min(0).max(100).default(50),
  scale: Joi.number().min(0.2).max(5).default(1),
  rotation: Joi.number().min(-180).max(180).default(0),
  opacity: Joi.number().min(0.1).max(1).default(1),
  locked: Joi.boolean().default(false),
  text: Joi.string().trim().max(200).allow('', null).optional(),
  color: Joi.string().trim().max(32).default('#ffffff'),
  emoji: Joi.string().trim().max(16).allow('', null).optional(),
  shapeType: Joi.string()
    .valid(...EDITOR_SHAPE_TYPES)
    .allow(null)
    .optional(),
  overlayUrl: Joi.string().uri().allow('', null).optional(),
  cornerRadius: Joi.number().min(0).max(100).default(0),
});

export const upsertEditProjectRequestSchema = Joi.object({
  adjustments: editorAdjustmentsSchema.required(),
  layers: Joi.array().items(editorLayerSchema).max(50).default([]),
});

export const editProjectDtoSchema = Joi.object({
  id: Joi.string().required(),
  photoId: Joi.string().required(),
  adjustments: editorAdjustmentsSchema.required(),
  layers: Joi.array().items(editorLayerSchema).required(),
  updatedAt: Joi.string().isoDate().required(),
});

export const editorStateResponseSchema = Joi.object({
  photo: photoDtoSchema.required(),
  project: editProjectDtoSchema.allow(null).required(),
});

export const savePhotoVersionRequestSchema = Joi.object({
  mode: Joi.string()
    .valid(...SAVE_VERSION_MODES)
    .required(),
  format: Joi.string()
    .valid(...COMPRESS_OUTPUT_FORMATS)
    .default('image/webp'),
  targetKb: Joi.number().integer().min(5).max(20480).allow(null).optional(),
  width: Joi.number().integer().min(16).max(10000).allow(null).optional(),
  height: Joi.number().integer().min(16).max(10000).allow(null).optional(),
  autoScale: Joi.boolean().default(true),
  adjustments: editorAdjustmentsSchema.default(DEFAULT_EDITOR_ADJUSTMENTS),
});

export const savePhotoVersionResponseSchema = Joi.object({
  photo: photoDtoSchema.required(),
  user: userDtoSchema.required(),
});

/** Maps a PostgreSQL `edit_projects` row into a public non-destructive editor DTO. */
export function mapEditProjectRowToDto(row) {
  return {
    id: row.id,
    photoId: row.photo_id,
    adjustments: {
      ...DEFAULT_EDITOR_ADJUSTMENTS,
      ...(row.adjustments_json ?? {}),
    },
    layers: Array.isArray(row.layers_json) ? row.layers_json : [],
    updatedAt: toIsoStringOrNull(row.updated_at),
  };
}
