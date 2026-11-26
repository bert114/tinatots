import crypto from 'node:crypto';
import {
  MAX_UPLOAD_BYTES,
  MIME_TO_EXTENSION,
  mapEditProjectRowToDto,
  mapUserRowToDto,
} from '@photostudio/shared';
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
      albumId,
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
        albumId,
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

    async getEditorState({ photoId, userId }) {
      const photo = await queries.findByIdForUser({ photoId, userId });
      if (!photo || photo.status !== 'ready' || photo.is_trashed) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }

      const projectRow = await queries.findEditProjectByPhotoId({ photoId });
      return {
        photo: await toSignedPhotoDto(storage, photo),
        project: projectRow ? mapEditProjectRowToDto(projectRow) : null,
      };
    },

    async saveEditorState({ photoId, userId, adjustments, layers }) {
      const photo = await queries.findByIdForUser({ photoId, userId });
      if (!photo || photo.status !== 'ready' || photo.is_trashed) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }

      const projectRow = await queries.upsertEditProject({
        photoId,
        adjustments,
        layers,
      });

      return {
        photo: await toSignedPhotoDto(storage, photo),
        project: mapEditProjectRowToDto(projectRow),
      };
    },

    async savePhotoVersion({ photoId, userId, payload }) {
      const existing = await queries.findByIdForUser({ photoId, userId });
      if (!existing || existing.status !== 'ready' || existing.is_trashed) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }

      if (payload.mode === 'revert') {
        const reverted = await queries.revertToOriginalById({ photoId, userId });
        if (reverted.previousEditedKey) {
          await storage.deleteObjects([reverted.previousEditedKey]);
        }
        return {
          photo: await toSignedPhotoDto(storage, reverted.photo),
          user: mapUserRowToDto(reverted.user),
        };
      }

      const rawBuffer = await storage.getObjectBuffer(existing.original_key, {
        maxBytes: MAX_UPLOAD_BYTES,
      });
      const rendered = await imageProcessor.renderEditedVariant(rawBuffer, payload);

      if (payload.mode === 'overwrite') {
        const { editedKey } = buildPhotoObjectKeys({
          userId,
          photoId,
          mimeType: rendered.mimeType,
        });
        await storage.putObjectBuffer({
          key: editedKey,
          body: rendered.buffer,
          contentType: rendered.mimeType,
        });

        const saved = await queries.applyOverwriteVersion({
          photoId,
          userId,
          editedKey,
          newEditedBytes: rendered.sizeBytes,
          width: rendered.width,
          height: rendered.height,
        });

        return {
          photo: await toSignedPhotoDto(storage, saved.photo),
          user: mapUserRowToDto(saved.user),
        };
      }

      const copyPhotoId = `photo_${crypto.randomUUID().replace(/-/g, '')}`;
      const { originalKey, thumbnailKey } = buildPhotoObjectKeys({
        userId,
        photoId: copyPhotoId,
        mimeType: rendered.mimeType,
      });

      await Promise.all([
        storage.putObjectBuffer({
          key: originalKey,
          body: rendered.buffer,
          contentType: rendered.mimeType,
        }),
        storage.putObjectBuffer({
          key: thumbnailKey,
          body: rendered.thumbnailBuffer,
          contentType: 'image/webp',
        }),
      ]);

      const ext = rendered.mimeType === 'image/jpeg' ? 'jpg' : 'webp';
      const baseName = existing.filename.replace(/\.[a-zA-Z0-9]+$/, '');
      const copyFilename = `${baseName}-copy.${ext}`;

      const created = await queries.createReadyCopyPhoto({
        id: copyPhotoId,
        userId,
        filename: copyFilename,
        mimeType: rendered.mimeType,
        sizeBytes: rendered.sizeBytes,
        width: rendered.width,
        height: rendered.height,
        originalKey,
        thumbnailKey,
        capturedAt: existing.captured_at,
      });

      return {
        photo: await toSignedPhotoDto(storage, created.photo),
        user: mapUserRowToDto(created.user),
      };
    },

    async getDownloadPayload({ photoId, userId, version = 'edited', stripExif = true }) {
      const existing = await queries.findByIdForUser({ photoId, userId });
      if (!existing || existing.status !== 'ready' || existing.is_trashed) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }

      const useEdited = version === 'edited' && Boolean(existing.edited_key);
      const targetKey = useEdited ? existing.edited_key : existing.original_key;
      const rawBuffer = await storage.getObjectBuffer(targetKey, {
        maxBytes: MAX_UPLOAD_BYTES,
      });
      const prepared = await imageProcessor.prepareDownloadBuffer(rawBuffer, { stripExif });

      const ext = MIME_TO_EXTENSION[prepared.mimeType] ?? 'jpg';
      const baseName = String(existing.filename || 'photo').replace(/\.[a-zA-Z0-9]+$/, '');
      const filename = `${baseName}${useEdited ? '-edited' : ''}.${ext}`;

      return {
        buffer: prepared.buffer,
        mimeType: prepared.mimeType,
        filename,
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
