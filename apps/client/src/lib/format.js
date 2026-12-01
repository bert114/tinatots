import { ALLOWED_IMAGE_MIMES, MAX_UPLOAD_BYTES, TRASH_RETENTION_DAYS } from '@photostudio/shared';

const EXTENSION_TO_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

const MIME_LABELS = {
  'image/jpeg': 'JPEG',
  'image/jpg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/heic': 'HEIC',
  'image/heif': 'HEIF',
};

const FILTER_FORMAT_LABELS = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
  heic: 'HEIC / HEIF',
};

const FILTER_SIZE_LABELS = {
  lt_100kb: '< 100 KB',
  '100kb_1mb': '100 KB – 1 MB',
  gt_1mb: '> 1 MB',
};

const FILTER_ORIENTATION_LABELS = {
  landscape: 'Landscape',
  portrait: 'Portrait',
  square: 'Square',
};

/** Formats an image MIME type into a concise user-facing label (e.g. `JPEG`, `HEIC`). */
export function formatMimeLabel(mimeType) {
  const normalized = String(mimeType ?? '').toLowerCase().trim();
  if (!normalized) {
    return '—';
  }
  if (MIME_LABELS[normalized]) {
    return MIME_LABELS[normalized];
  }
  const subtype = normalized.split('/')[1];
  return (subtype || normalized).toUpperCase();
}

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

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const temp = y;
    y = x % y;
    x = temp;
  }
  return x || 1;
}

/** Computes a simplified aspect ratio string (e.g. `16:9` or `3:2`) from pixel dimensions. */
export function formatAspectRatio(width, height) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return '—';
  }
  const divisor = gcd(Math.round(w), Math.round(h));
  return `${Math.round(w) / divisor}:${Math.round(h) / divisor}`;
}

/** Formats an ISO timestamp into a readable short date string or `—` if empty. */
export function formatShortDate(isoValue, { utc = false } = {}) {
  if (!isoValue) {
    return '—';
  }
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(utc ? { timeZone: 'UTC' } : {}),
  });
}

/** Formats a calendar-only ISO date (e.g. UTC-midnight event date) without local timezone drift. */
export function formatCalendarDate(isoValue) {
  return formatShortDate(isoValue, { utc: true });
}

/** Sanitizes a ZIP filename while preserving Unicode and emoji characters safely. */
export function sanitizeZipFilename(name, fallback = 'album') {
  const withoutControlChars = Array.from(String(name || fallback))
    .filter((ch) => {
      const codePoint = ch.codePointAt(0) ?? 0;
      return codePoint >= 0x20 && codePoint !== 0x7f;
    })
    .join('');
  const cleaned = withoutControlChars
    .replace(/[/\\:*?"<>|]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

/** Default empty state for gallery search and metadata filters. */
export const DEFAULT_PHOTO_FILTERS = {
  q: '',
  format: '',
  sizeBucket: '',
  orientation: '',
  dateMode: 'uploaded',
  from: '',
  to: '',
};

/** Returns true when at least one gallery search or metadata filter is active. */
export function hasActivePhotoFilters(filters = DEFAULT_PHOTO_FILTERS) {
  return Boolean(
    filters.q?.trim() ||
      filters.format ||
      filters.sizeBucket ||
      filters.orientation ||
      filters.from ||
      filters.to
  );
}

/** Builds removable display chips for currently active gallery filters. */
export function getActivePhotoFilterChips(filters = DEFAULT_PHOTO_FILTERS) {
  const chips = [];
  const trimmedQ = filters.q?.trim();
  if (trimmedQ) {
    chips.push({ key: 'q', label: `Search: "${trimmedQ}"`, removePatch: { q: '' } });
  }
  if (filters.format) {
    chips.push({
      key: 'format',
      label: `Format: ${FILTER_FORMAT_LABELS[filters.format] ?? filters.format.toUpperCase()}`,
      removePatch: { format: '' },
    });
  }
  if (filters.sizeBucket) {
    chips.push({
      key: 'sizeBucket',
      label: `Size: ${FILTER_SIZE_LABELS[filters.sizeBucket] ?? filters.sizeBucket}`,
      removePatch: { sizeBucket: '' },
    });
  }
  if (filters.orientation) {
    chips.push({
      key: 'orientation',
      label: `Orientation: ${FILTER_ORIENTATION_LABELS[filters.orientation] ?? filters.orientation}`,
      removePatch: { orientation: '' },
    });
  }
  if (filters.from || filters.to) {
    const datePrefix = filters.dateMode === 'captured' ? 'Captured' : 'Uploaded';
    const rangeLabel =
      filters.from && filters.to
        ? `${filters.from} – ${filters.to}`
        : filters.from
          ? `From ${filters.from}`
          : `Until ${filters.to}`;
    chips.push({
      key: 'date',
      label: `${datePrefix}: ${rangeLabel}`,
      removePatch: { from: '', to: '' },
    });
  }
  return chips;
}
