/** Shared API mount prefix proxied in dev (Vite) and production (Render Static Site). */
export const API_PREFIX = '/api';

/** Canonical REST endpoint paths shared between apps/server and apps/client. */
export const API_ENDPOINTS = {
  HEALTH: '/health',
  AUTH_BASE: '/auth',
  AUTH_ME: '/auth/me',
  PHOTOS_BASE: '/photos',
  photosList({ limit, offset } = {}) {
    const params = new URLSearchParams();
    if (limit !== undefined) {
      params.set('limit', String(limit));
    }
    if (offset !== undefined) {
      params.set('offset', String(offset));
    }
    const qs = params.toString();
    return qs ? `/photos?${qs}` : '/photos';
  },
  photosPresignBatch: () => '/photos/presign-batch',
  photoComplete: (id) => `/photos/${encodeURIComponent(id)}/complete`,
  photoById: (id) => `/photos/${encodeURIComponent(id)}`,
};
