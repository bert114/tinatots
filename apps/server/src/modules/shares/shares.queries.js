import crypto from 'node:crypto';
import { query } from '../../db/pool.js';

const SHARE_LINK_COLUMNS = `
  id, user_id, target_type, target_id, token, password_hash,
  allow_download, strip_exif, expires_at, revoked_at, created_at
`;

const PUBLIC_PHOTO_COLUMNS = `
  p.id, p.user_id, p.original_key, p.edited_key, p.filename,
  p.mime_type, p.width, p.height, p.caption, p.created_at
`;

/** Creates parameterized PostgreSQL queries for the `share_links` module (`SHR-01`). */
export function createSharesQueries(db = { query }) {
  return {
    async findOwnedPhotoTarget({ photoId, userId }) {
      const result = await db.query(
        `SELECT id
         FROM photos
         WHERE id = $1
           AND user_id = $2
           AND status = 'ready'
           AND is_trashed = FALSE`,
        [photoId, userId]
      );
      return result.rows[0] ?? null;
    },

    async findOwnedAlbumTarget({ albumId, userId }) {
      const result = await db.query(
        `SELECT id
         FROM albums
         WHERE id = $1
           AND user_id = $2`,
        [albumId, userId]
      );
      return result.rows[0] ?? null;
    },

    async createShareLink({
      id = `shr_${crypto.randomUUID().replace(/-/g, '')}`,
      userId,
      targetType,
      targetId,
      token,
      passwordHash = null,
      allowDownload = true,
      stripExif = true,
      expiresAt = null,
    }) {
      const result = await db.query(
        `INSERT INTO share_links (
           id, user_id, target_type, target_id, token, password_hash,
           allow_download, strip_exif, expires_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING ${SHARE_LINK_COLUMNS}`,
        [
          id,
          userId,
          targetType,
          targetId,
          token,
          passwordHash,
          Boolean(allowDownload),
          Boolean(stripExif),
          expiresAt ?? null,
        ]
      );
      return result.rows[0] ?? null;
    },

    async listByUser({ userId, targetType = null, targetId = null }) {
      const params = [userId];
      const clauses = ['user_id = $1'];

      if (targetType) {
        params.push(targetType);
        clauses.push(`target_type = $${params.length}`);
      }
      if (targetId) {
        params.push(targetId);
        clauses.push(`target_id = $${params.length}`);
      }

      const result = await db.query(
        `SELECT ${SHARE_LINK_COLUMNS}
         FROM share_links
         WHERE ${clauses.join(' AND ')}
         ORDER BY created_at DESC, id DESC`,
        params
      );
      return result.rows;
    },

    async revokeByIdForUser({ shareId, userId }) {
      const result = await db.query(
        `UPDATE share_links
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE id = $1
           AND user_id = $2
         RETURNING ${SHARE_LINK_COLUMNS}`,
        [shareId, userId]
      );
      return result.rows[0] ?? null;
    },

    async findByToken({ token }) {
      const result = await db.query(
        `SELECT ${SHARE_LINK_COLUMNS}
         FROM share_links
         WHERE token = $1`,
        [token]
      );
      return result.rows[0] ?? null;
    },

    async findReadyPhotoByIdForOwner({ photoId, userId }) {
      const result = await db.query(
        `SELECT ${PUBLIC_PHOTO_COLUMNS}
         FROM photos p
         WHERE p.id = $1
           AND p.user_id = $2
           AND p.status = 'ready'
           AND p.is_trashed = FALSE`,
        [photoId, userId]
      );
      return result.rows[0] ?? null;
    },

    async findAlbumWithReadyPhotosForOwner({ albumId, userId }) {
      const albumResult = await db.query(
        `SELECT id, user_id, title, description, custom_date
         FROM albums
         WHERE id = $1
           AND user_id = $2`,
        [albumId, userId]
      );
      const album = albumResult.rows[0] ?? null;
      if (!album) {
        return null;
      }

      const photosResult = await db.query(
        `SELECT ${PUBLIC_PHOTO_COLUMNS}
         FROM album_photos ap
         JOIN photos p ON p.id = ap.photo_id
         WHERE ap.album_id = $1
           AND p.user_id = $2
           AND p.status = 'ready'
           AND p.is_trashed = FALSE
         ORDER BY ap.position ASC, ap.added_at DESC, p.id DESC`,
        [albumId, userId]
      );
      return { album, photos: photosResult.rows };
    },

    async findSharedAlbumPhoto({ albumId, photoId, userId }) {
      const result = await db.query(
        `SELECT ${PUBLIC_PHOTO_COLUMNS}
         FROM album_photos ap
         JOIN photos p ON p.id = ap.photo_id
         WHERE ap.album_id = $1
           AND p.id = $2
           AND p.user_id = $3
           AND p.status = 'ready'
           AND p.is_trashed = FALSE`,
        [albumId, photoId, userId]
      );
      return result.rows[0] ?? null;
    },
  };
}
