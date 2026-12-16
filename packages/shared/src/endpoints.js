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
    albumId,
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
    if (albumId) {
      params.set('albumId', String(albumId).trim());
    }
    const qs = params.toString();
    return qs ? `/photos?${qs}` : '/photos';
  },
  photosPresignBatch: () => '/photos/presign-batch',
  photoComplete: (id) => `/photos/${encodeURIComponent(id)}/complete`,
  photoRestore: (id) => `/photos/${encodeURIComponent(id)}/restore`,
  photoPermanentDelete: (id) => `/photos/${encodeURIComponent(id)}/permanent`,
  photoEditor: (id) => `/photos/${encodeURIComponent(id)}/editor`,
  photoSaveVersion: (id) => `/photos/${encodeURIComponent(id)}/save-version`,
  photoDownload(id, { version = 'edited', stripExif = true } = {}) {
    const params = new URLSearchParams();
    if (version) {
      params.set('version', String(version));
    }
    if (stripExif !== undefined) {
      params.set('stripExif', String(Boolean(stripExif)));
    }
    return `/photos/${encodeURIComponent(id)}/download?${params.toString()}`;
  },
  photoById: (id) => `/photos/${encodeURIComponent(id)}`,
  ALBUMS_BASE: '/albums',
  albumsList: () => '/albums',
  albumById: (id) => `/albums/${encodeURIComponent(id)}`,
  albumPhotos: (id) => `/albums/${encodeURIComponent(id)}/photos`,
  albumPhotosOrder: (id) => `/albums/${encodeURIComponent(id)}/photos/order`,
  albumPhotoById: (id, photoId) =>
    `/albums/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`,
  albumDelete(id, { mode = 'album_only' } = {}) {
    const params = new URLSearchParams();
    if (mode) {
      params.set('mode', String(mode));
    }
    const qs = params.toString();
    return qs
      ? `/albums/${encodeURIComponent(id)}?${qs}`
      : `/albums/${encodeURIComponent(id)}`;
  },
  EXPORTS_BASE: '/exports',
  exportsZip: () => '/exports/zip',
  SHARES_BASE: '/shares',
  sharesList({ targetType, targetId } = {}) {
    const params = new URLSearchParams();
    if (targetType) {
      params.set('targetType', String(targetType));
    }
    if (targetId) {
      params.set('targetId', String(targetId));
    }
    const qs = params.toString();
    return qs ? `/shares?${qs}` : '/shares';
  },
  shareById: (id) => `/shares/${encodeURIComponent(id)}`,
  sharePublicInfo: (token) => `/shares/public/${encodeURIComponent(token)}`,
  sharePublicUnlock: (token) => `/shares/public/${encodeURIComponent(token)}/unlock`,
  sharePublicPhotoMedia(token, photoId, { download = false } = {}) {
    const base = `/shares/public/${encodeURIComponent(token)}/photos/${encodeURIComponent(photoId)}/media`;
    return download ? `${base}?download=true` : base;
  },
  TOGETHER_BASE: '/together',
  togetherTime: () => '/together/time',
  togetherRooms: () => '/together/rooms',
  togetherRoomById: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}`,
  togetherRoomRevoke: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}/revoke`,
  togetherRoomDecision: (roomId, requestId) =>
    `/together/rooms/${encodeURIComponent(roomId)}/requests/${encodeURIComponent(requestId)}/decision`,
  togetherRoomEnd: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}/end`,
  togetherRoomLeave: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}/leave`,
  togetherRoomScene: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}/scene`,
  togetherRoomPosePrompt: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}/pose-prompt`,
  togetherRoomParticipant: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}/participant`,
  togetherRoomCaptureCancel: (roomId) =>
    `/together/rooms/${encodeURIComponent(roomId)}/capture/cancel`,
  togetherRoomCaptureShot: (roomId) =>
    `/together/rooms/${encodeURIComponent(roomId)}/capture/shot`,
  togetherRoomReviewRetake: (roomId) =>
    `/together/rooms/${encodeURIComponent(roomId)}/review/retake`,
  togetherRoomReviewApprove: (roomId) =>
    `/together/rooms/${encodeURIComponent(roomId)}/review/approve`,
  togetherRoomSignals(roomId, { afterSeq } = {}) {
    const base = `/together/rooms/${encodeURIComponent(roomId)}/signals`;
    if (Number.isInteger(afterSeq) && afterSeq > 0) {
      return `${base}?afterSeq=${afterSeq}`;
    }
    return base;
  },
  togetherRoomInterrupt: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}/interrupt`,
  togetherRoomResume: (roomId) => `/together/rooms/${encodeURIComponent(roomId)}/resume`,
  togetherInviteInfo: (token) => `/together/invites/${encodeURIComponent(token)}`,
  togetherInviteJoinRequest: (token) =>
    `/together/invites/${encodeURIComponent(token)}/join-request`,
  togetherInviteStatus: (token) => `/together/invites/${encodeURIComponent(token)}/status`,
};
