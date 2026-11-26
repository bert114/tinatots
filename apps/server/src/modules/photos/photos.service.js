import { MAX_UPLOAD_BYTES, mapUserRowToDto } from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';
import {
  assertPendingPhoto,
  buildPendingPhotoInserts,
  buildPhotoObjectKeys,
  toIsoTimestamp,
  toPresignedUploadItem,
  toSignedPhotoDto,
} from './photos.helpers.js';

async function cleanupFailedUpload({ photosQueries, objectStorage, photoId, userId, keys }) {
  await Promise.allSettled([
    objectStorage.deleteObjects(keys),
    photosQueries.deletePendingById({ photoId, userId }),
  ]);
}

async function downloadAndProcessUploadedImage({
  photoId,
  userId,
  originalKey,
  photosQueries,
  objectStorage,
  imageProcessor,
}) {
  let rawBuffer;
  try {
    rawBuffer = await objectStorage.getObjectBuffer(originalKey, {
      maxBytes: MAX_UPLOAD_BYTES,
    });
  } catch (err) {
    if (err instanceof HttpError && err.code === 'FILE_TOO_LARGE') {
      await cleanupFailedUpload({
        photosQueries,
        objectStorage,
        photoId,
        userId,
        keys: [originalKey],
      });
    }
    throw err;
  }

  try {
    return await imageProcessor.processUploadedImage(rawBuffer);
  } catch (err) {
    await cleanupFailedUpload({
      photosQueries,
      objectStorage,
      photoId,
      userId,
      keys: [originalKey],
    });
    throw err;
  }
}

async function finalizePhotoRecord({
  photoId,
  userId,
  originalKey,
  thumbnailKey,
  processed,
  photosQueries,
  objectStorage,
}) {
  try {
    return await photosQueries.completePendingPhoto({
      photoId,
      userId,
      actualSizeBytes: processed.sizeBytes,
      mimeType: processed.mimeType,
      thumbnailKey,
      width: processed.width,
      height: processed.height,
    });
  } catch (err) {
    if (
      err instanceof HttpError &&
      (err.code === 'QUOTA_EXCEEDED' || err.code === 'FILE_TOO_LARGE')
    ) {
      await cleanupFailedUpload({
        photosQueries,
        objectStorage,
        photoId,
        userId,
        keys: [originalKey, thumbnailKey],
      });
    }
    throw err;
  }
}

/** Coordinates photo upload presigning, media processing, listing, and soft deletion. */
export function createPhotoService({
  photosQueries,
  photosRepo,
  objectStorage,
  storageService,
  imageProcessor,
}) {
  const queries = photosQueries ?? photosRepo;
  const storage = objectStorage ?? storageService;

  return {
    async presignBatch({ userId, files }) {
      const preparedItems = buildPendingPhotoInserts(userId, files);
      const reservedRows = await queries.reservePendingBatch({
        userId,
        items: preparedItems,
      });
      const items = await Promise.all(
        reservedRows.map((row) => toPresignedUploadItem(storage, row))
      );

      return { items };
    },

    async completeUpload({ photoId, userId }) {
      const existing = await queries.findByIdForUser({ photoId, userId });
      const pendingPhoto = assertPendingPhoto(existing);

      const processed = await downloadAndProcessUploadedImage({
        photoId,
        userId,
        originalKey: pendingPhoto.original_key,
        photosQueries: queries,
        objectStorage: storage,
        imageProcessor,
      });

      const { thumbnailKey } = buildPhotoObjectKeys({ userId, photoId });
      await storage.putObjectBuffer({
        key: thumbnailKey,
        body: processed.thumbnailBuffer,
        contentType: 'image/webp',
      });

      const completed = await finalizePhotoRecord({
        photoId,
        userId,
        originalKey: pendingPhoto.original_key,
        thumbnailKey,
        processed,
        photosQueries: queries,
        objectStorage: storage,
      });

      return {
        photo: await toSignedPhotoDto(storage, completed.photo),
        user: mapUserRowToDto(completed.user),
      };
    },

    async listPhotos({
      userId,
      limit,
      offset,
      trashed = false,
      q,
      dateMode,
      from,
      to,
      format,
      sizeBucket,
      orientation,
    }) {
      const { photos, total } = await queries.listReadyByUser({
        userId,
        limit,
        offset,
        trashed,
        q,
        dateMode,
        from,
        to,
        format,
        sizeBucket,
        orientation,
      });
      const signedPhotos = await Promise.all(
        photos.map((row) => toSignedPhotoDto(storage, row))
      );

      return { photos: signedPhotos, total };
    },

    async getPhotoById({ photoId, userId }) {
      const photo = await queries.findByIdForUser({ photoId, userId });
      if (!photo || photo.status !== 'ready' || photo.is_trashed) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }

      return { photo: await toSignedPhotoDto(storage, photo) };
    },

    async updatePhotoMetadata({ photoId, userId, patch }) {
      const updated = await queries.updateMetadataById({
        photoId,
        userId,
        patch,
      });
      if (!updated) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }

      return {
        photo: await toSignedPhotoDto(storage, updated),
      };
    },

    async softDeletePhoto({ photoId, userId }) {
      const trashed = await queries.softDeleteById({ photoId, userId });
      if (!trashed) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }

      return {
        deleted: true,
        id: trashed.id,
        trashedAt: toIsoTimestamp(trashed.trashed_at),
      };
    },

    async restorePhoto({ photoId, userId }) {
      const restored = await queries.restoreById({ photoId, userId });
      if (!restored) {
        throw new HttpError(404, 'NOT_FOUND', 'Trashed photo not found');
      }

      return {
        restored: true,
        id: restored.id,
      };
    },

    async permanentDeletePhoto({ photoId, userId }) {
      const existing = await queries.findByIdForUser({ photoId, userId });
      if (!existing || existing.status !== 'ready') {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }
      if (!existing.is_trashed) {
        throw new HttpError(
          409,
          'PHOTO_NOT_TRASHED',
          'Photo must be in Trash before permanent deletion'
        );
      }

      await storage.deleteObjects([
        existing.original_key,
        existing.edited_key,
        existing.thumbnail_key,
      ]);

      const { user, reclaimedBytes } = await queries.permanentDeleteTrashedById({
        photoId,
        userId,
      });

      return {
        deleted: true,
        id: photoId,
        reclaimedBytes,
        user: mapUserRowToDto(user),
      };
    },
  };
}
