import { mapAlbumRowToDto } from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';
import { toSignedPhotoDto } from '../photos/photos.helpers.js';

async function toSignedAlbumDto(storage, row) {
  const coverThumbnailUrl = row.effective_cover_thumbnail_key
    ? await storage.presignGet({ key: row.effective_cover_thumbnail_key })
    : null;
  return mapAlbumRowToDto(row, { coverThumbnailUrl });
}

/** Coordinates customizable album CRUD, cover resolution, sorting, and safe deletion. */
export function createAlbumService({ albumsQueries, albumsRepo, objectStorage, storageService }) {
  const queries = albumsQueries ?? albumsRepo;
  const storage = objectStorage ?? storageService;

  return {
    async listAlbums({ userId }) {
      const rows = await queries.listByUser({ userId });
      const albums = await Promise.all(rows.map((row) => toSignedAlbumDto(storage, row)));
      return { albums };
    },

    async createAlbum({ userId, payload }) {
      const row = await queries.createAlbum({
        userId,
        title: payload.title,
        description: payload.description,
        customDate: payload.customDate,
        coverPhotoId: payload.coverPhotoId,
        sortPreference: payload.sortPreference,
        photoIds: payload.photoIds,
      });
      return { album: await toSignedAlbumDto(storage, row) };
    },

    async getAlbumDetail({ albumId, userId }) {
      const row = await queries.findByIdForUser({ albumId, userId });
      if (!row) {
        throw new HttpError(404, 'NOT_FOUND', 'Album not found');
      }

      const photoRows = await queries.listPhotosInAlbum({
        albumId,
        userId,
        sortPreference: row.sort_preference,
      });

      const [album, photos] = await Promise.all([
        toSignedAlbumDto(storage, row),
        Promise.all(photoRows.map((photoRow) => toSignedPhotoDto(storage, photoRow))),
      ]);

      return { album, photos };
    },

    async updateAlbum({ albumId, userId, patch }) {
      const updated = await queries.updateById({ albumId, userId, patch });
      if (!updated) {
        throw new HttpError(404, 'NOT_FOUND', 'Album not found');
      }
      return { album: await toSignedAlbumDto(storage, updated) };
    },

    async addPhotos({ albumId, userId, photoIds }) {
      const result = await queries.addPhotos({ albumId, userId, photoIds });
      if (!result) {
        throw new HttpError(404, 'NOT_FOUND', 'Album not found');
      }
      return {
        album: await toSignedAlbumDto(storage, result.album),
        addedCount: result.addedCount,
      };
    },

    async removePhoto({ albumId, userId, photoId }) {
      const result = await queries.removePhoto({ albumId, userId, photoId });
      if (!result) {
        throw new HttpError(404, 'NOT_FOUND', 'Album not found');
      }
      return {
        album: await toSignedAlbumDto(storage, result.album),
        removed: result.removed,
      };
    },

    async reorderPhotos({ albumId, userId, photoIds }) {
      const row = await queries.reorderPhotos({ albumId, userId, photoIds });
      if (!row) {
        throw new HttpError(404, 'NOT_FOUND', 'Album not found');
      }

      const photoRows = await queries.listPhotosInAlbum({
        albumId,
        userId,
        sortPreference: row.sort_preference,
      });

      const [album, photos] = await Promise.all([
        toSignedAlbumDto(storage, row),
        Promise.all(photoRows.map((photoRow) => toSignedPhotoDto(storage, photoRow))),
      ]);

      return { album, photos };
    },

    async deleteAlbum({ albumId, userId, mode = 'album_only' }) {
      const result = await queries.deleteById({ albumId, userId, mode });
      if (!result) {
        throw new HttpError(404, 'NOT_FOUND', 'Album not found');
      }
      return result;
    },
  };
}
