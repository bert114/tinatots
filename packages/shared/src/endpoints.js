/** Shared API mount prefix proxied in dev (Vite) and production (Render Static Site). */
export const API_PREFIX = '/api';

/** Canonical REST endpoint paths shared between apps/server and apps/client. */
export const API_ENDPOINTS = {
  HEALTH: '/health',
  AUTH_BASE: '/auth',
  AUTH_ME: '/auth/me',
  PHOTOS_BASE: '/photos',
  photosList({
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
  } = {}) {
    const params = new URLSearchParams();
    if (limit !== undefined) {
      params.set('limit', String(limit));
    }
    if (offset !== undefined) {
      params.set('offset', String(offset));
    }
    if (trashed === true) {
      params.set('trashed', 'true');
    }
    if (q) {
      params.set('q', String(q).trim());
    }
    if (dateMode && dateMode !== 'uploaded') {
      params.set('dateMode', String(dateMode));
    }
    if (from) {
      params.set('from', String(from));
    }
    if (to) {
      params.set('to', String(to));
    }
    if (format) {
      params.set('format', String(format));
    }
    if (sizeBucket) {
      params.set('sizeBucket', String(sizeBucket));
    }
    if (orientation) {
      params.set('orientation', String(orientation));
    }
    const qs = params.toString();
    return qs ? `/photos?${qs}` : '/photos';
  },
  photosPresignBatch: () => '/photos/presign-batch',
  photoComplete: (id) => `/photos/${encodeURIComponent(id)}/complete`,
  photoRestore: (id) => `/photos/${encodeURIComponent(id)}/restore`,
  photoPermanentDelete: (id) => `/photos/${encodeURIComponent(id)}/permanent`,
  photoById: (id) => `/photos/${encodeURIComponent(id)}`,
};
