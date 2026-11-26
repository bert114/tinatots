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
  captured_at, caption, tags, is_trashed, trashed_at, created_at, updated_at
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

    async listReadyByUser({
      userId,
      limit = 60,
      offset = 0,
      trashed = false,
      q,
      dateMode = 'uploaded',
      from,
      to,
      format,
      sizeBucket,
      orientation,
    }) {
      const isTrashed = Boolean(trashed);
      const whereClauses = ['user_id = $1', "status = 'ready'", 'is_trashed = $2'];
      const filterParams = [userId, isTrashed];

      if (q) {
        filterParams.push(`%${q}%`);
        const idx = filterParams.length;
        whereClauses.push(
          `(filename ILIKE $${idx} OR COALESCE(caption, '') ILIKE $${idx} OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE t ILIKE $${idx}))`
        );
      }

      const dateExpr = dateMode === 'captured' ? 'COALESCE(captured_at, created_at)' : 'created_at';
      if (from) {
        filterParams.push(from);
        whereClauses.push(`${dateExpr} >= $${filterParams.length}::timestamptz`);
      }
      if (to) {
        filterParams.push(to);
        whereClauses.push(`${dateExpr} <= $${filterParams.length}::timestamptz`);
      }

      if (format === 'heic') {
        filterParams.push(['image/heic', 'image/heif']);
        whereClauses.push(`mime_type = ANY($${filterParams.length}::text[])`);
      } else if (format) {
        filterParams.push(`image/${format}`);
        whereClauses.push(`mime_type = $${filterParams.length}`);
      }

      if (sizeBucket === 'lt_100kb') {
        whereClauses.push('size_bytes < 102400');
      } else if (sizeBucket === '100kb_1mb') {
        whereClauses.push('size_bytes >= 102400 AND size_bytes <= 1048576');
      } else if (sizeBucket === 'gt_1mb') {
        whereClauses.push('size_bytes > 1048576');
      }

      if (orientation === 'landscape') {
        whereClauses.push('width > height');
      } else if (orientation === 'portrait') {
        whereClauses.push('height > width');
      } else if (orientation === 'square') {
        whereClauses.push('width = height AND width > 0');
      }

      const whereSql = whereClauses.join(' AND ');
      const orderBy = isTrashed
        ? 'trashed_at DESC NULLS LAST, id DESC'
        : dateMode === 'captured'
          ? 'COALESCE(captured_at, created_at) DESC, id DESC'
          : 'created_at DESC, id DESC';

      const listParams = [...filterParams, limit, offset];
      const limitIdx = filterParams.length + 1;
      const offsetIdx = filterParams.length + 2;

      const [rowsResult, countResult] = await Promise.all([
        db.query(
          `SELECT ${PHOTO_COLUMNS}
           FROM photos
           WHERE ${whereSql}
           ORDER BY ${orderBy}
           LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
          listParams
        ),
        db.query(
          `SELECT COUNT(*)::text AS total
           FROM photos
           WHERE ${whereSql}`,
          filterParams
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

    async updateMetadataById({ photoId, userId, patch }) {
      const setClauses = [];
      const params = [];

      if (patch.filename !== undefined) {
        params.push(patch.filename);
        setClauses.push(`filename = $${params.length}`);
      }
      if (patch.caption !== undefined) {
        params.push(patch.caption ? patch.caption : null);
        setClauses.push(`caption = $${params.length}`);
      }
      if (patch.tags !== undefined) {
        params.push(patch.tags);
        setClauses.push(`tags = $${params.length}`);
      }
      if (patch.capturedAt !== undefined) {
        params.push(patch.capturedAt);
        setClauses.push(`captured_at = $${params.length}`);
      }

      if (setClauses.length === 0) {
        return this.findByIdForUser({ photoId, userId });
      }

      params.push(photoId);
      const idIdx = params.length;
      params.push(userId);
      const userIdx = params.length;

      const result = await db.query(
        `UPDATE photos
         SET ${setClauses.join(', ')},
             updated_at = NOW()
         WHERE id = $${idIdx}
           AND user_id = $${userIdx}
           AND status = 'ready'
           AND is_trashed = FALSE
         RETURNING ${PHOTO_COLUMNS}`,
        params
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
