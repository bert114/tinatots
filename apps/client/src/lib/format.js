import { ALLOWED_IMAGE_MIMES, MAX_UPLOAD_BYTES } from '@photostudio/shared';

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
