import {
  MAX_UPLOAD_BYTES,
  PENDING_UPLOAD_TTL_MINUTES,
} from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';
import { query, withTransaction } from '../../db/pool.js';
import { assertQuotaAvailable } from './photos.helpers.js';

const PHOTO_COLUMNS = `
  id, user_id, status, original_key, edited_key, thumbnail_key,
  filename, mime_type, size_bytes, edited_bytes, width, height,
  captured_at, is_trashed, trashed_at, created_at, updated_at
`;

const USER_COLUMNS = `
  id, email, username,
  storage_used_bytes, storage_quota_bytes,
  created_at, updated_at
`;

async function lockUserQuotaRow(client, userId) {
  const result = await client.query(
    `SELECT ${USER_COLUMNS}
     FROM users
     WHERE id = $1
     FOR UPDATE`,
    [userId]
  );

  const userRow = result.rows[0];
  if (!userRow) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User quota record not found');
  }

  return userRow;
}

async function fetchActivePendingBytes(client, userId) {
  const result = await client.query(
    `SELECT COALESCE(SUM(size_bytes), 0) AS pending_bytes
     FROM photos
     WHERE user_id = $1
       AND status = 'pending'
       AND created_at > NOW() - $2::interval`,
    [userId, `${PENDING_UPLOAD_TTL_MINUTES} minutes`]
  );

  return Number(result.rows[0]?.pending_bytes ?? 0);
}

async function insertPendingPhotoRow(client, userId, item) {
  const result = await client.query(
    `INSERT INTO photos (
       id, user_id, status, original_key, filename, mime_type, size_bytes, captured_at
     )
     VALUES ($1, $2, 'pending', $3, $4, $5, $6, $7)
     RETURNING ${PHOTO_COLUMNS}`,
    [
      item.id,
      userId,
      item.originalKey,
      item.filename,
      item.mimeType,
      item.sizeBytes,
      item.capturedAt ?? null,
    ]
  );

  return result.rows[0];
}

async function lockPendingPhotoRow(client, { photoId, userId }) {
  const result = await client.query(
    `SELECT ${PHOTO_COLUMNS}
     FROM photos
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [photoId, userId]
  );

  const photo = result.rows[0];
  if (!photo) {
    throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
  }
  if (photo.status !== 'pending') {
    throw new HttpError(
      409,
      'PHOTO_ALREADY_COMPLETED',
      'Photo upload has already been finalized'
    );
  }

  return photo;
}

async function markPhotoReady(
  client,
  { photoId, userId, actualSizeBytes, mimeType, thumbnailKey, width, height }
) {
  const result = await client.query(
    `UPDATE photos
     SET status = 'ready',
         mime_type = $1,
         size_bytes = $2,
         thumbnail_key = $3,
         width = $4,
         height = $5,
         updated_at = NOW()
     WHERE id = $6 AND user_id = $7
     RETURNING ${PHOTO_COLUMNS}`,
    [mimeType, actualSizeBytes, thumbnailKey, width, height, photoId, userId]
  );

  return result.rows[0];
}

async function incrementUserQuotaUsage(client, userId, addedBytes) {
  const result = await client.query(
    `UPDATE users
     SET storage_used_bytes = storage_used_bytes + $1,
         updated_at = NOW()
     WHERE id = $2
     RETURNING ${USER_COLUMNS}`,
    [addedBytes, userId]
  );

  return result.rows[0];
}

/** Creates parameterized PostgreSQL queries for the `photos` module. */
export function createPhotosQueries(db = { query, withTransaction }) {
  return {
    async reservePendingBatch({ userId, items }) {
      const batchBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);

      return db.withTransaction(async (client) => {
        const userRow = await lockUserQuotaRow(client, userId);
        const pendingBytes = await fetchActivePendingBytes(client, userId);

        assertQuotaAvailable({
          usedBytes: userRow.storage_used_bytes,
          pendingBytes,
          additionalBytes: batchBytes,
          quotaBytes: userRow.storage_quota_bytes,
        });

        const insertedRows = [];
        for (const item of items) {
          insertedRows.push(await insertPendingPhotoRow(client, userId, item));
        }

        return insertedRows;
      });
    },

    async findByIdForUser({ photoId, userId }) {
      const result = await db.query(
        `SELECT ${PHOTO_COLUMNS} FROM photos WHERE id = $1 AND user_id = $2`,
        [photoId, userId]
      );
      return result.rows[0] ?? null;
    },

    async completePendingPhoto(input) {
      if (input.actualSizeBytes > MAX_UPLOAD_BYTES) {
        throw new HttpError(
          413,
          'FILE_TOO_LARGE',
          `Uploaded file exceeds maximum ${MAX_UPLOAD_BYTES} bytes limit`
        );
      }

      return db.withTransaction(async (client) => {
        await lockPendingPhotoRow(client, { photoId: input.photoId, userId: input.userId });
        const userRow = await lockUserQuotaRow(client, input.userId);

        assertQuotaAvailable({
          usedBytes: userRow.storage_used_bytes,
          additionalBytes: input.actualSizeBytes,
          quotaBytes: userRow.storage_quota_bytes,
        });

        const photo = await markPhotoReady(client, input);
        const user = await incrementUserQuotaUsage(client, input.userId, input.actualSizeBytes);

        return { photo, user };
      });
    },

    async listReadyByUser({ userId, limit = 60, offset = 0, trashed = false }) {
      const isTrashed = Boolean(trashed);
      const orderBy = isTrashed ? 'trashed_at DESC NULLS LAST, id DESC' : 'created_at DESC, id DESC';

      const [rowsResult, countResult] = await Promise.all([
        db.query(
          `SELECT ${PHOTO_COLUMNS}
           FROM photos
           WHERE user_id = $1 AND status = 'ready' AND is_trashed = $2
           ORDER BY ${orderBy}
           LIMIT $3 OFFSET $4`,
          [userId, isTrashed, limit, offset]
        ),
        db.query(
          `SELECT COUNT(*)::text AS total
           FROM photos
           WHERE user_id = $1 AND status = 'ready' AND is_trashed = $2`,
          [userId, isTrashed]
        ),
      ]);

      return {
        photos: rowsResult.rows,
        total: Number(countResult.rows[0]?.total ?? 0),
      };
    },

    async softDeleteById({ photoId, userId }) {
      const result = await db.query(
        `UPDATE photos
         SET is_trashed = TRUE,
             trashed_at = NOW(),
             updated_at = NOW()
         WHERE id = $1
           AND user_id = $2
           AND status = 'ready'
           AND is_trashed = FALSE
         RETURNING id, trashed_at`,
        [photoId, userId]
      );
      return result.rows[0] ?? null;
    },

    async restoreById({ photoId, userId }) {
      const result = await db.query(
        `UPDATE photos
         SET is_trashed = FALSE,
             trashed_at = NULL,
             updated_at = NOW()
         WHERE id = $1
           AND user_id = $2
           AND status = 'ready'
           AND is_trashed = TRUE
         RETURNING id`,
        [photoId, userId]
      );
      return result.rows[0] ?? null;
    },

    async permanentDeleteTrashedById({ photoId, userId }) {
      return db.withTransaction(async (client) => {
        const photoResult = await client.query(
          `SELECT ${PHOTO_COLUMNS}
           FROM photos
           WHERE id = $1 AND user_id = $2
           FOR UPDATE`,
          [photoId, userId]
        );

        const photo = photoResult.rows[0];
        if (!photo || photo.status !== 'ready') {
          throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
        }
        if (!photo.is_trashed) {
          throw new HttpError(
            409,
            'PHOTO_NOT_TRASHED',
            'Photo must be in Trash before permanent deletion'
          );
        }

        await lockUserQuotaRow(client, userId);

        const reclaimedBytes = Number(photo.size_bytes) + Number(photo.edited_bytes ?? 0);

        await client.query(`DELETE FROM photos WHERE id = $1 AND user_id = $2`, [
          photoId,
          userId,
        ]);

        const userResult = await client.query(
          `UPDATE users
           SET storage_used_bytes = GREATEST(0, storage_used_bytes - $1),
               updated_at = NOW()
           WHERE id = $2
           RETURNING ${USER_COLUMNS}`,
          [reclaimedBytes, userId]
        );

        return {
          photo,
          user: userResult.rows[0],
          reclaimedBytes,
        };
      });
    },

    async deletePendingById({ photoId, userId }) {
      const result = await db.query(
        `DELETE FROM photos
         WHERE id = $1 AND user_id = $2 AND status = 'pending'
         RETURNING id, original_key`,
        [photoId, userId]
      );
      return result.rows[0] ?? null;
    },
  };
}
