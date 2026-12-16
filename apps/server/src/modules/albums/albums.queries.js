import crypto from 'node:crypto';
import { query, withTransaction } from '../../db/pool.js';
import { HttpError } from '../../middleware/error-handler.js';

const SORT_ORDER_SQL = {
  date_taken_desc: 'COALESCE(p.captured_at, p.created_at) DESC, p.id DESC',
  date_added_desc: 'ap.added_at DESC, p.id DESC',
  name_asc: 'p.filename ASC, p.id ASC',
  size_desc: 'p.size_bytes DESC, p.id DESC',
  custom: 'ap.position ASC, ap.added_at ASC, p.id ASC',
};

const PHOTO_JOIN_COLUMNS = `
  p.id, p.user_id, p.status, p.original_key, p.edited_key, p.thumbnail_key,
  p.filename, p.mime_type, p.size_bytes, p.edited_bytes, p.width, p.height,
  p.captured_at, p.caption, p.tags, p.is_trashed, p.trashed_at, p.created_at, p.updated_at
`;

const ALBUM_WITH_STATS_SELECT = `
  SELECT
    a.id, a.user_id, a.title, a.description, a.custom_date,
    a.cover_photo_id, a.sort_preference, a.created_at, a.updated_at,
    (
      SELECT COUNT(*)::int
      FROM album_photos ap
      JOIN photos p ON p.id = ap.photo_id
      WHERE ap.album_id = a.id
        AND p.user_id = a.user_id
        AND p.status = 'ready'
        AND p.is_trashed = FALSE
    ) AS photo_count,
    COALESCE(
      (
        SELECT p.thumbnail_key
        FROM photos p
        WHERE p.id = a.cover_photo_id
          AND p.user_id = a.user_id
          AND p.status = 'ready'
          AND p.is_trashed = FALSE
          AND EXISTS (
            SELECT 1 FROM album_photos apc WHERE apc.album_id = a.id AND apc.photo_id = p.id
          )
      ),
      (
        SELECT p2.thumbnail_key
        FROM album_photos ap2
        JOIN photos p2 ON p2.id = ap2.photo_id
        WHERE ap2.album_id = a.id
          AND p2.user_id = a.user_id
          AND p2.status = 'ready'
          AND p2.is_trashed = FALSE
        ORDER BY ap2.position ASC, ap2.added_at DESC
        LIMIT 1
      )
    ) AS effective_cover_thumbnail_key
  FROM albums a
`;

/** Creates parameterized PostgreSQL queries for the `albums` module. */
export function createAlbumsQueries(db = { query, withTransaction }) {
  async function findAlbumRow({ albumId, userId }, executor = db) {
    const result = await executor.query(
      `${ALBUM_WITH_STATS_SELECT}
       WHERE a.id = $1 AND a.user_id = $2`,
      [albumId, userId]
    );
    return result.rows[0] ?? null;
  }

  return {
    async listByUser({ userId }) {
      const result = await db.query(
        `${ALBUM_WITH_STATS_SELECT}
         WHERE a.user_id = $1
         ORDER BY COALESCE(a.custom_date, a.created_at) DESC, a.created_at DESC, a.id DESC`,
        [userId]
      );
      return result.rows;
    },

    async findByIdForUser({ albumId, userId }) {
      return findAlbumRow({ albumId, userId });
    },

    async createAlbum({
      id = `album_${crypto.randomUUID().replace(/-/g, '')}`,
      userId,
      title,
      description = null,
      customDate = null,
      coverPhotoId = null,
      sortPreference = 'date_taken_desc',
      photoIds = [],
    }) {
      return db.withTransaction(async (client) => {
        await client.query(
          `INSERT INTO albums (
             id, user_id, title, description, custom_date, cover_photo_id, sort_preference
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            id,
            userId,
            title,
            description ? description : null,
            customDate ?? null,
            coverPhotoId ?? null,
            sortPreference,
          ]
        );

        if (Array.isArray(photoIds) && photoIds.length > 0) {
          await client.query(
            `INSERT INTO album_photos (album_id, photo_id, position)
             SELECT $1, p.id, 0
             FROM photos p
             WHERE p.user_id = $2
               AND p.id = ANY($3::text[])
               AND p.status = 'ready'
               AND p.is_trashed = FALSE
             ON CONFLICT (album_id, photo_id) DO NOTHING`,
            [id, userId, photoIds]
          );
        }

        return findAlbumRow({ albumId: id, userId }, client);
      });
    },

    async updateById({ albumId, userId, patch }) {
      const setClauses = [];
      const params = [];

      if (patch.title !== undefined) {
        params.push(patch.title);
        setClauses.push(`title = $${params.length}`);
      }
      if (patch.description !== undefined) {
        params.push(patch.description ? patch.description : null);
        setClauses.push(`description = $${params.length}`);
      }
      if (patch.customDate !== undefined) {
        params.push(patch.customDate);
        setClauses.push(`custom_date = $${params.length}`);
      }
      if (patch.coverPhotoId !== undefined) {
        params.push(patch.coverPhotoId);
        setClauses.push(`cover_photo_id = $${params.length}`);
      }
      if (patch.sortPreference !== undefined) {
        params.push(patch.sortPreference);
        setClauses.push(`sort_preference = $${params.length}`);
      }

      if (setClauses.length === 0) {
        return findAlbumRow({ albumId, userId });
      }

      params.push(albumId);
      const idIdx = params.length;
      params.push(userId);
      const userIdx = params.length;

      const updated = await db.query(
        `UPDATE albums
         SET ${setClauses.join(', ')},
             updated_at = NOW()
         WHERE id = $${idIdx} AND user_id = $${userIdx}
         RETURNING id`,
        params
      );

      if (updated.rowCount === 0) {
        return null;
      }

      return findAlbumRow({ albumId, userId });
    },

    async addPhotos({ albumId, userId, photoIds }) {
      const existing = await findAlbumRow({ albumId, userId });
      if (!existing) {
        return null;
      }

      const insertRes = await db.query(
        `INSERT INTO album_photos (album_id, photo_id, position)
         SELECT $1, p.id, 0
         FROM photos p
         WHERE p.user_id = $2
           AND p.id = ANY($3::text[])
           AND p.status = 'ready'
           AND p.is_trashed = FALSE
         ON CONFLICT (album_id, photo_id) DO NOTHING`,
        [albumId, userId, photoIds]
      );

      const album = await findAlbumRow({ albumId, userId });
      return {
        album,
        addedCount: insertRes.rowCount ?? 0,
      };
    },

    async removePhoto({ albumId, userId, photoId }) {
      const existing = await findAlbumRow({ albumId, userId });
      if (!existing) {
        return null;
      }

      const delRes = await db.query(
        `DELETE FROM album_photos
         WHERE album_id = $1 AND photo_id = $2`,
        [albumId, photoId]
      );

      const album = await findAlbumRow({ albumId, userId });
      return {
        album,
        removed: (delRes.rowCount ?? 0) > 0,
      };
    },

    async reorderPhotos({ albumId, userId, photoIds }) {
      return db.withTransaction(async (client) => {
        const lockRes = await client.query(
          `SELECT id
           FROM albums
           WHERE id = $1 AND user_id = $2
           FOR UPDATE`,
          [albumId, userId]
        );
        if (lockRes.rowCount === 0) {
          return null;
        }

        const activeRes = await client.query(
          `SELECT ap.photo_id
           FROM album_photos ap
           JOIN photos p ON p.id = ap.photo_id
           WHERE ap.album_id = $1
             AND p.user_id = $2
             AND p.status = 'ready'
             AND p.is_trashed = FALSE
           ORDER BY ap.position ASC, ap.added_at ASC, p.id ASC`,
          [albumId, userId]
        );

        const activeIds = activeRes.rows.map((r) => r.photo_id);
        const activeSet = new Set(activeIds);
        for (const pid of photoIds) {
          if (!activeSet.has(pid)) {
            throw new HttpError(
              400,
              'INVALID_PHOTO_ORDER',
              'One or more photos do not belong to this album'
            );
          }
        }

        const providedSet = new Set(photoIds);
        const orderedIds = [
          ...photoIds,
          ...activeIds.filter((pid) => !providedSet.has(pid)),
        ];

        await client.query(
          `UPDATE album_photos AS ap
           SET position = (ord.pos - 1)::int
           FROM unnest($2::text[]) WITH ORDINALITY AS ord(photo_id, pos)
           WHERE ap.album_id = $1
             AND ap.photo_id = ord.photo_id`,
          [albumId, orderedIds]
        );

        await client.query(
          `UPDATE albums
           SET sort_preference = 'custom',
               updated_at = NOW()
           WHERE id = $1 AND user_id = $2`,
          [albumId, userId]
        );

        return findAlbumRow({ albumId, userId }, client);
      });
    },

    async listPhotosInAlbum({ albumId, userId, sortPreference = 'date_taken_desc' }) {
      const orderSql = SORT_ORDER_SQL[sortPreference] ?? SORT_ORDER_SQL.date_taken_desc;
      const result = await db.query(
        `SELECT ${PHOTO_JOIN_COLUMNS}
         FROM album_photos ap
         JOIN photos p ON p.id = ap.photo_id
         WHERE ap.album_id = $1
           AND p.user_id = $2
           AND p.status = 'ready'
           AND p.is_trashed = FALSE
         ORDER BY ${orderSql}`,
        [albumId, userId]
      );
      return result.rows;
    },

    async deleteById({ albumId, userId, mode = 'album_only' }) {
      return db.withTransaction(async (client) => {
        const lockRes = await client.query(
          `SELECT id
           FROM albums
           WHERE id = $1 AND user_id = $2
           FOR UPDATE`,
          [albumId, userId]
        );
        if (lockRes.rowCount === 0) {
          return null;
        }

        let trashedPhotosCount = 0;
        if (mode === 'with_photos_trash') {
          const trashRes = await client.query(
            `UPDATE photos
             SET is_trashed = TRUE,
                 trashed_at = NOW(),
                 updated_at = NOW()
             WHERE user_id = $1
               AND status = 'ready'
               AND is_trashed = FALSE
               AND id IN (
                 SELECT photo_id FROM album_photos WHERE album_id = $2
               )`,
            [userId, albumId]
          );
          trashedPhotosCount = trashRes.rowCount ?? 0;
        }

        await client.query(`DELETE FROM albums WHERE id = $1 AND user_id = $2`, [
          albumId,
          userId,
        ]);

        return {
          deleted: true,
          id: albumId,
          mode,
          trashedPhotosCount,
        };
      });
    },
  };
}
