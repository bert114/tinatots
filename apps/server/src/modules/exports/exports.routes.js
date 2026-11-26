import { exportZipRequestSchema } from '@photostudio/shared';
import { Router } from 'express';
import { ensureLocalUser, requireClerkAuth } from '../../middleware/clerk-auth.js';
import { requireStorageConfigured } from '../../middleware/storage-guard.js';
import { validateBody } from '../../middleware/validate.js';
import { exportPhotosZip } from './exports.controller.js';

export const exportsRouter = Router();

exportsRouter.use(requireClerkAuth, ensureLocalUser);

exportsRouter.post(
  '/zip',
  requireStorageConfigured,
  validateBody(exportZipRequestSchema),
  exportPhotosZip
);

export default exportsRouter;
