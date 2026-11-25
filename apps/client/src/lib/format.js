import { ALLOWED_IMAGE_MIMES, MAX_UPLOAD_BYTES, TRASH_RETENTION_DAYS } from '@photostudio/shared';

const EXTENSION_TO_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

/** Formats byte counts into readable B / KB / MB / GB labels. */
export function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value === 0) {
    return '0 B';
  }
  if (value < 1024) {
    return `${value} B`;
  }
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  if (value < 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Resolves a canonical allowed image MIME type from File.type or filename extension fallback. */
export function resolveImageMimeType(file) {
  const rawType = file?.type?.toLowerCase().trim();
  const normalizedType = rawType === 'image/jpg' ? 'image/jpeg' : rawType;
  if (normalizedType && ALLOWED_IMAGE_MIMES.includes(normalizedType)) {
    return normalizedType;
  }

  const ext = file?.name?.split('.').pop()?.toLowerCase();
  if (ext && EXTENSION_TO_MIME[ext]) {
    return EXTENSION_TO_MIME[ext];
  }

  return null;
}

/** Validates an individual File object before requesting a presigned upload URL. */
export function validateClientPhotoFile(file) {
  const mimeType = resolveImageMimeType(file);
  if (!mimeType) {
    return { valid: false, reason: 'Unsupported format (use JPEG, PNG, WebP, or HEIC)' };
  }
  if (file.size <= 0) {
    return { valid: false, reason: 'File is empty' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, reason: `Exceeds ${formatBytes(MAX_UPLOAD_BYTES)} per-file limit` };
  }
  return { valid: true, mimeType };
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Formats remaining 30-day Trash retention time for a soft-deleted photo. */
export function formatTrashDaysRemaining(trashedAt, nowMs = Date.now()) {
  if (!trashedAt) {
    return `${TRASH_RETENTION_DAYS} days left`;
  }
  const trashedMs = new Date(trashedAt).getTime();
  if (Number.isNaN(trashedMs)) {
    return `${TRASH_RETENTION_DAYS} days left`;
  }
  const elapsedMs = Math.max(0, nowMs - trashedMs);
  const remainingMs = TRASH_RETENTION_DAYS * MS_PER_DAY - elapsedMs;
  const days = Math.ceil(remainingMs / MS_PER_DAY);
  if (days <= 0) {
    return 'Expiring soon';
  }
  if (days === 1) {
    return '1 day left';
  }
  return `${Math.min(TRASH_RETENTION_DAYS, days)} days left`;
}
