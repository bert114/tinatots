import Joi from 'joi';

export const userDtoSchema = Joi.object({
  id: Joi.string().required(),
  email: Joi.string().allow(null).required(),
  username: Joi.string().allow(null).required(),
  storageUsedBytes: Joi.number().integer().min(0).required(),
  storageQuotaBytes: Joi.number().integer().min(0).required(),
  createdAt: Joi.string().isoDate().required(),
});

export const meResponseSchema = Joi.object({
  user: userDtoSchema.required(),
});

/**
 * Maps a PostgreSQL `users` table row (keyed by Clerk user ID) into a client DTO.
 * Converts pg BIGINT string columns (`storage_used_bytes`, `storage_quota_bytes`) with Number(...).
 */
export function mapUserRowToDto(row) {
  return {
    id: row.id,
    email: row.email ?? null,
    username: row.username ?? null,
    storageUsedBytes: Number(row.storage_used_bytes),
    storageQuotaBytes: Number(row.storage_quota_bytes),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}
