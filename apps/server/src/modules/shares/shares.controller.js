import crypto from 'node:crypto';
import { createImageProcessor } from '../../services/media/image-processor.js';
import { createCloudinaryStorage } from '../../services/storage/cloudinary-storage.js';
import { createSharesQueries } from './shares.queries.js';
import { createSharesService } from './shares.service.js';

const UNLOCK_COOKIE_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const defaultSharesService = createSharesService({
  sharesRepo: createSharesQueries(),
  storageService: createCloudinaryStorage(),
  imageProcessor: createImageProcessor(),
});

function resolveSharesService(req) {
  return req.app?.locals?.deps?.sharesService ?? defaultSharesService;
}

export function getShareUnlockCookieName(token) {
  const hash = crypto.createHash('sha256').update(String(token)).digest('hex').slice(0, 16);
  return `ps_share_${hash}`;
}

function readUnlockCookie(req, token) {
  const raw = req.cookies?.[getShareUnlockCookieName(token)];
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

function resolveShareCookieOptions(req) {
  const nodeEnv = req.app?.locals?.deps?.nodeEnv ?? process.env.NODE_ENV;
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: nodeEnv === 'production',
    path: '/api/shares/public',
  };
}

export async function createShareLink(req, res) {
  const result = await resolveSharesService(req).createShareLink({
    userId: req.auth.userId,
    payload: req.body,
  });
  res.status(201).json(result);
}

export async function listShareLinks(req, res) {
  const result = await resolveSharesService(req).listShareLinks({
    userId: req.auth.userId,
    filters: req.validatedQuery ?? {},
  });
  res.status(200).json(result);
}

export async function revokeShareLink(req, res) {
  const result = await resolveSharesService(req).revokeShareLink({
    shareId: req.params.id,
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}

export async function getPublicShare(req, res) {
  const result = await resolveSharesService(req).getPublicShare({
    token: req.params.token,
    unlockCookieValue: readUnlockCookie(req, req.params.token),
  });
  res.status(200).json(result);
}

export async function unlockPublicShare(req, res) {
  const clientKey = req.ip || req.headers['x-forwarded-for'] || 'unknown';
  const { share, unlockCookieValue } = await resolveSharesService(req).unlockPublicShare({
    token: req.params.token,
    pin: req.body.pin,
    clientKey: String(clientKey),
  });

  if (unlockCookieValue) {
    res.cookie(getShareUnlockCookieName(req.params.token), unlockCookieValue, {
      ...resolveShareCookieOptions(req),
      maxAge: UNLOCK_COOKIE_MAX_AGE_MS,
    });
  }
  res.status(200).json({ share });
}

export async function getPublicShareMedia(req, res) {
  const { download = false } = req.validatedQuery ?? {};
  const result = await resolveSharesService(req).getPublicShareMedia({
    token: req.params.token,
    photoId: req.params.photoId,
    unlockCookieValue: readUnlockCookie(req, req.params.token),
    download: Boolean(download),
  });

  const safeName = String(result.filename || 'shared-photo').replace(/["\r\n\\]/g, '_');
  const dispositionType = download ? 'attachment' : 'inline';
  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Disposition', `${dispositionType}; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).send(result.buffer);
}
