import {
  createShareLinkRequestSchema,
  listShareLinksQuerySchema,
  publicShareMediaQuerySchema,
  shareLinkIdParamSchema,
  sharePublicMediaParamsSchema,
  shareTokenParamSchema,
  unlockShareLinkRequestSchema,
} from '@photostudio/shared';
import { Router } from 'express';
import { ensureLocalUser, requireClerkAuth } from '../../middleware/clerk-auth.js';
import { requireStorageConfigured } from '../../middleware/storage-guard.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import {
  createShareLink,
  getPublicShare,
  getPublicShareMedia,
  listShareLinks,
  revokeShareLink,
  unlockPublicShare,
} from './shares.controller.js';

export const sharesRouter = Router();

// Owner-managed CRUD routes (authenticated via Clerk + JIT local user)
sharesRouter.post(
  '/',
  requireClerkAuth,
  ensureLocalUser,
  validateBody(createShareLinkRequestSchema),
  createShareLink
);
sharesRouter.get(
  '/',
  requireClerkAuth,
  ensureLocalUser,
  validateQuery(listShareLinksQuerySchema),
  listShareLinks
);
sharesRouter.delete(
  '/:id',
  requireClerkAuth,
  ensureLocalUser,
  validateParams(shareLinkIdParamSchema),
  revokeShareLink
);

// Public share viewer & EXIF-stripped proxy routes (optional PIN cookie)
sharesRouter.get('/public/:token', validateParams(shareTokenParamSchema), getPublicShare);
sharesRouter.post(
  '/public/:token/unlock',
  validateParams(shareTokenParamSchema),
  validateBody(unlockShareLinkRequestSchema),
  unlockPublicShare
);
sharesRouter.get(
  '/public/:token/photos/:photoId/media',
  requireStorageConfigured,
  validateParams(sharePublicMediaParamsSchema),
  validateQuery(publicShareMediaQuerySchema),
  getPublicShareMedia
);

export default sharesRouter;
