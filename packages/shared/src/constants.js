/** Maximum size per single uploaded image (20 MB). */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Maximum files allowed in a single presign upload batch. */
export const MAX_BATCH_FILES = 25;

/** Default per-user storage quota (5 GB), excluding system-generated thumbnails. */
export const DEFAULT_QUOTA_BYTES = 5 * 1024 * 1024 * 1024;

/** Minutes before an incomplete pending upload stops reserving user quota. */
export const PENDING_UPLOAD_TTL_MINUTES = 15;

/** Days soft-deleted photos remain recoverable in Trash before automatic purge. */
export const TRASH_RETENTION_DAYS = 30;

/** Allowed upload MIME types before magic-byte verification. */
export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

/** Allowed date-axis modes when filtering gallery photos. */
export const PHOTO_DATE_MODES = ['uploaded', 'captured'];

/** Allowed file-format filter values for gallery search. */
export const PHOTO_FORMAT_FILTERS = ['jpeg', 'png', 'webp', 'heic'];

/** Allowed file-size bucket filters for gallery search. */
export const PHOTO_SIZE_BUCKETS = ['lt_100kb', '100kb_1mb', 'gt_1mb'];

/** Allowed image orientation filters for gallery search. */
export const PHOTO_ORIENTATIONS = ['landscape', 'portrait', 'square'];
