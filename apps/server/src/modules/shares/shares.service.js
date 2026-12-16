import crypto from 'node:crypto';
import {
  API_PREFIX,
  MAX_UPLOAD_BYTES,
  MIME_TO_EXTENSION,
  SHARE_PIN_MAX_ATTEMPTS,
  SHARE_PIN_WINDOW_MS,
} from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';

function toIsoOrNull(value) {
  if (!value) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Hashes a share-link PIN using salted scrypt for timing-safe verification. */
export function hashSharePin(pin) {
  const cleanPin = String(pin ?? '').trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(cleanPin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

/** Verifies a candidate PIN against a salted scrypt hash in constant time. */
export function verifySharePin(pin, storedHash) {
  if (!pin || !storedHash || !String(storedHash).includes(':')) {
    return false;
  }
  const [salt, expectedHex] = String(storedHash).split(':');
  if (!salt || !expectedHex) {
    return false;
  }
  const actualBuf = crypto.scryptSync(String(pin).trim(), salt, 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/** Business logic for owner-managed expiring/PIN-protected share links (`SHR-01`). */
export function createSharesService({
  sharesRepo,
  storageService = null,
  imageProcessor = null,
  now = () => Date.now(),
  cookieSecret = process.env.CLERK_SECRET_KEY || 'photostudio-share-cookie-dev-secret',
  maxPinAttempts = SHARE_PIN_MAX_ATTEMPTS,
  pinWindowMs = SHARE_PIN_WINDOW_MS,
} = {}) {
  if (!sharesRepo) {
    throw new Error('createSharesService requires a sharesRepo instance');
  }

  const pinAttempts = new Map();

  function createUnlockCookieValue(shareRow) {
    return crypto
      .createHmac('sha256', cookieSecret)
      .update(`${shareRow.id}:${shareRow.token}:${shareRow.password_hash || ''}`)
      .digest('base64url');
  }

  function isValidUnlockCookie(shareRow, cookieValue) {
    if (!cookieValue || typeof cookieValue !== 'string') {
      return false;
    }
    const expected = createUnlockCookieValue(shareRow);
    const actualBuf = Buffer.from(cookieValue);
    const expectedBuf = Buffer.from(expected);
    if (actualBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  }

  function assertPinRateLimit(rateKey) {
    const cutoff = now() - pinWindowMs;
    const recent = (pinAttempts.get(rateKey) ?? []).filter((ts) => ts > cutoff);
    if (recent.length > 0) {
      pinAttempts.set(rateKey, recent);
    } else {
      pinAttempts.delete(rateKey);
    }
    if (recent.length >= maxPinAttempts) {
      throw new HttpError(
        429,
        'TOO_MANY_REQUESTS',
        'Too many incorrect PIN attempts. Please try again later.'
      );
    }
  }

  function recordFailedPinAttempt(rateKey) {
    const currentMs = now();
    const cutoff = currentMs - pinWindowMs;
    const recent = (pinAttempts.get(rateKey) ?? []).filter((ts) => ts > cutoff);
    recent.push(currentMs);
    pinAttempts.set(rateKey, recent);
  }

  function clearPinAttempts(rateKey) {
    pinAttempts.delete(rateKey);
  }

  function assertActiveShareRow(row) {
    if (!row) {
      throw new HttpError(404, 'SHARE_LINK_NOT_FOUND', 'This share link was not found');
    }
    if (row.revoked_at) {
      throw new HttpError(410, 'SHARE_LINK_REVOKED', 'This share link has been revoked');
    }
    if (row.expires_at && Date.parse(row.expires_at) <= now()) {
      throw new HttpError(410, 'SHARE_LINK_EXPIRED', 'This share link has expired');
    }
  }

  function buildPublicPhotoDto(token, photoRow, allowDownload) {
    const mediaPath = `${API_PREFIX}/shares/public/${encodeURIComponent(token)}/photos/${encodeURIComponent(photoRow.id)}/media`;
    return {
      id: photoRow.id,
      filename: photoRow.filename,
      mimeType: photoRow.mime_type,
      width: typeof photoRow.width === 'number' ? photoRow.width : null,
      height: typeof photoRow.height === 'number' ? photoRow.height : null,
      caption: photoRow.caption ?? null,
      mediaPath,
      downloadPath: allowDownload ? `${mediaPath}?download=true` : null,
      createdAt: toIsoOrNull(photoRow.created_at) ?? new Date(now()).toISOString(),
    };
  }

  async function loadUnlockedTargetPayload(row) {
    const allowDownload = Boolean(row.allow_download);
    if (row.target_type === 'photo') {
      const photo = await sharesRepo.findReadyPhotoByIdForOwner({
        photoId: row.target_id,
        userId: row.user_id,
      });
      if (!photo) {
        throw new HttpError(
          404,
          'SHARE_TARGET_UNAVAILABLE',
          'This shared photo is no longer available'
        );
      }
      return {
        photo: buildPublicPhotoDto(row.token, photo, allowDownload),
        album: null,
      };
    }

    const albumBundle = await sharesRepo.findAlbumWithReadyPhotosForOwner({
      albumId: row.target_id,
      userId: row.user_id,
    });
    if (!albumBundle) {
      throw new HttpError(
        404,
        'SHARE_TARGET_UNAVAILABLE',
        'This shared album is no longer available'
      );
    }

    return {
      photo: null,
      album: {
        id: albumBundle.album.id,
        title: albumBundle.album.title,
        description: albumBundle.album.description ?? null,
        customDate: toIsoOrNull(albumBundle.album.custom_date),
        photos: albumBundle.photos.map((item) =>
          buildPublicPhotoDto(row.token, item, allowDownload)
        ),
      },
    };
  }

  function toPublicShareDto(row, { unlocked, photo = null, album = null }) {
    return {
      token: row.token,
      targetType: row.target_type,
      requiresPin: Boolean(row.password_hash),
      unlocked: Boolean(unlocked),
      allowDownload: Boolean(row.allow_download),
      stripExif: Boolean(row.strip_exif),
      expiresAt: toIsoOrNull(row.expires_at),
      photo,
      album,
    };
  }

  function toShareLinkDto(row) {
    const expiresAtIso = toIsoOrNull(row.expires_at);
    const revokedAtIso = toIsoOrNull(row.revoked_at);
    let status = 'active';
    if (revokedAtIso) {
      status = 'revoked';
    } else if (expiresAtIso && Date.parse(expiresAtIso) <= now()) {
      status = 'expired';
    }

    return {
      id: row.id,
      targetType: row.target_type,
      targetId: row.target_id,
      token: row.token,
      hasPin: Boolean(row.password_hash),
      allowDownload: Boolean(row.allow_download),
      stripExif: Boolean(row.strip_exif),
      status,
      expiresAt: expiresAtIso,
      revokedAt: revokedAtIso,
      createdAt: toIsoOrNull(row.created_at) ?? new Date(now()).toISOString(),
    };
  }

  return {
    async createShareLink({ userId, payload }) {
      const { targetType, targetId, pin, expiresAt = null, allowDownload = true, stripExif = true } =
        payload;

      let normalizedExpiresAt = null;
      if (expiresAt) {
        const expiresAtMs = Date.parse(expiresAt);
        if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now()) {
          throw new HttpError(400, 'INVALID_EXPIRY', 'Expiration time must be in the future');
        }
        normalizedExpiresAt = new Date(expiresAtMs).toISOString();
      }

      const target =
        targetType === 'photo'
          ? await sharesRepo.findOwnedPhotoTarget({ photoId: targetId, userId })
          : await sharesRepo.findOwnedAlbumTarget({ albumId: targetId, userId });

      if (!target) {
        throw new HttpError(404, 'TARGET_NOT_FOUND', 'Target photo or album was not found');
      }

      const cleanPin = typeof pin === 'string' ? pin.trim() : '';
      const passwordHash = cleanPin ? hashSharePin(cleanPin) : null;
      const token = crypto.randomBytes(24).toString('base64url');

      const created = await sharesRepo.createShareLink({
        userId,
        targetType,
        targetId,
        token,
        passwordHash,
        allowDownload,
        stripExif,
        expiresAt: normalizedExpiresAt,
      });

      return { shareLink: toShareLinkDto(created) };
    },

    async listShareLinks({ userId, filters = {} }) {
      const rows = await sharesRepo.listByUser({
        userId,
        targetType: filters.targetType ?? null,
        targetId: filters.targetId ?? null,
      });
      return { shareLinks: rows.map(toShareLinkDto) };
    },

    async revokeShareLink({ shareId, userId }) {
      const updated = await sharesRepo.revokeByIdForUser({ shareId, userId });
      if (!updated) {
        throw new HttpError(404, 'SHARE_LINK_NOT_FOUND', 'Share link was not found');
      }
      return { shareLink: toShareLinkDto(updated) };
    },

    async getPublicShare({ token, unlockCookieValue = null }) {
      const row = await sharesRepo.findByToken({ token });
      assertActiveShareRow(row);

      const requiresPin = Boolean(row.password_hash);
      const unlocked = !requiresPin || isValidUnlockCookie(row, unlockCookieValue);
      if (!unlocked) {
        return { share: toPublicShareDto(row, { unlocked: false }) };
      }

      const payload = await loadUnlockedTargetPayload(row);
      return { share: toPublicShareDto(row, { unlocked: true, ...payload }) };
    },

    async unlockPublicShare({ token, pin, clientKey = 'unknown' }) {
      const row = await sharesRepo.findByToken({ token });
      assertActiveShareRow(row);

      if (!row.password_hash) {
        const payload = await loadUnlockedTargetPayload(row);
        return {
          share: toPublicShareDto(row, { unlocked: true, ...payload }),
          unlockCookieValue: null,
        };
      }

      const rateKey = `${clientKey}:${row.token}`;
      assertPinRateLimit(rateKey);

      if (!verifySharePin(pin, row.password_hash)) {
        recordFailedPinAttempt(rateKey);
        throw new HttpError(401, 'INVALID_PIN', 'Incorrect PIN for this share link');
      }

      clearPinAttempts(rateKey);
      const unlockCookieValue = createUnlockCookieValue(row);
      const payload = await loadUnlockedTargetPayload(row);
      return {
        share: toPublicShareDto(row, { unlocked: true, ...payload }),
        unlockCookieValue,
      };
    },

    async getPublicShareMedia({ token, photoId, unlockCookieValue = null, download = false }) {
      const row = await sharesRepo.findByToken({ token });
      assertActiveShareRow(row);

      if (row.password_hash && !isValidUnlockCookie(row, unlockCookieValue)) {
        throw new HttpError(403, 'PIN_REQUIRED', 'PIN unlock is required to view this media');
      }
      if (download && !row.allow_download) {
        throw new HttpError(403, 'DOWNLOAD_DISABLED', 'Downloads are disabled for this share link');
      }
      if (!storageService || !imageProcessor) {
        throw new HttpError(
          503,
          'STORAGE_NOT_CONFIGURED',
          'Media storage or processor is unavailable'
        );
      }

      let photo = null;
      if (row.target_type === 'photo') {
        if (photoId === row.target_id) {
          photo = await sharesRepo.findReadyPhotoByIdForOwner({
            photoId,
            userId: row.user_id,
          });
        }
      } else {
        photo = await sharesRepo.findSharedAlbumPhoto({
          albumId: row.target_id,
          photoId,
          userId: row.user_id,
        });
      }

      if (!photo) {
        throw new HttpError(404, 'PHOTO_NOT_FOUND', 'Photo was not found in this share link');
      }

      const useEdited = Boolean(photo.edited_key);
      const targetKey = useEdited ? photo.edited_key : photo.original_key;
      const rawBuffer = await storageService.getObjectBuffer(targetKey, {
        maxBytes: MAX_UPLOAD_BYTES,
      });
      const prepared = await imageProcessor.prepareDownloadBuffer(rawBuffer, {
        stripExif: Boolean(row.strip_exif),
      });

      const ext = MIME_TO_EXTENSION[prepared.mimeType] ?? 'jpg';
      const baseName = String(photo.filename || 'shared-photo').replace(/\.[a-zA-Z0-9]+$/, '');
      const filename = `${baseName}${useEdited ? '-edited' : ''}.${ext}`;

      return {
        buffer: prepared.buffer,
        mimeType: prepared.mimeType,
        filename,
      };
    },
  };
}
