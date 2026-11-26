import crypto from 'node:crypto';
import { MIME_TO_EXTENSION, mapPhotoRowToDto } from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';

export function sanitizeKeySegment(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function buildPhotoObjectKeys({ userId, photoId, mimeType }) {
  const safeUserId = sanitizeKeySegment(userId);
  const ext = MIME_TO_EXTENSION[mimeType] ?? 'bin';
  return {
    originalKey: `originals/${safeUserId}/${photoId}.${ext}`,
    editedKey: `edited/${safeUserId}/${photoId}.${ext}`,
    thumbnailKey: `thumbnails/${safeUserId}/${photoId}.webp`,
  };
}

export function buildPendingPhotoInserts(userId, files) {
  return files.map((file) => {
    const photoId = `photo_${crypto.randomUUID().replace(/-/g, '')}`;
    const { originalKey } = buildPhotoObjectKeys({ userId, photoId, mimeType: file.mimeType });
    return {
      id: photoId,
      filename: file.filename,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      capturedAt: file.capturedAt ?? null,
      originalKey,
    };
  });
}

export function assertQuotaAvailable({
  usedBytes,
  pendingBytes = 0,
  additionalBytes,
  quotaBytes,
}) {
  const totalAfterUpload = Number(usedBytes) + pendingBytes + additionalBytes;
  if (totalAfterUpload > Number(quotaBytes)) {
    throw new HttpError(
      413,
      'QUOTA_EXCEEDED',
      'Upload exceeds your remaining 5 GB storage quota'
    );
  }
}

export function assertPendingPhoto(photo) {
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

export function toIsoTimestamp(value) {
  return value instanceof Date ? value.toISOString() : String(value);
}

export async function toSignedPhotoDto(objectStorage, row) {
  const viewKey = row.edited_key ?? row.original_key;
  const [thumbnailUrl, viewUrl] = await Promise.all([
    row.thumbnail_key
      ? objectStorage.presignGet({ key: row.thumbnail_key })
      : Promise.resolve(null),
    viewKey ? objectStorage.presignGet({ key: viewKey }) : Promise.resolve(null),
  ]);
  return mapPhotoRowToDto(row, { thumbnailUrl, viewUrl });
}

export async function toPresignedUploadItem(objectStorage, row) {
  const signed = await objectStorage.presignPut({
    key: row.original_key,
    contentType: row.mime_type,
  });

  return {
    photoId: row.id,
    filename: row.filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    objectKey: row.original_key,
    ...signed,
  };
}
