import {
  listPhotosQuerySchema,
  photoIdParamSchema,
  presignBatchRequestSchema,
  updatePhotoMetadataRequestSchema,
} from '@photostudio/shared';
import { Router } from 'express';
import { ensureLocalUser, requireClerkAuth } from '../../middleware/clerk-auth.js';
import { requireStorageConfigured } from '../../middleware/storage-guard.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import {
  completeUpload,
  getPhotoById,
  listPhotos,
  permanentDeletePhoto,
  presignBatch,
  restorePhoto,
  softDeletePhoto,
  updatePhotoMetadata,
} from './photos.controller.js';

export const photosRouter = Router();

photosRouter.use(requireClerkAuth, ensureLocalUser);

photosRouter.post(
  '/presign-batch',
  requireStorageConfigured,
  validateBody(presignBatchRequestSchema),
  presignBatch
);
photosRouter.post(
  '/:id/complete',
  requireStorageConfigured,
  validateParams(photoIdParamSchema),
  completeUpload
);
photosRouter.get(
  '/',
  requireStorageConfigured,
  validateQuery(listPhotosQuerySchema),
  listPhotos
);
photosRouter.get(
  '/:id',
  requireStorageConfigured,
  validateParams(photoIdParamSchema),
  getPhotoById
);
photosRouter.patch(
  '/:id',
  requireStorageConfigured,
  validateParams(photoIdParamSchema),
  validateBody(updatePhotoMetadataRequestSchema),
  updatePhotoMetadata
);
photosRouter.post(
  '/:id/restore',
  validateParams(photoIdParamSchema),
  restorePhoto
);
photosRouter.delete(
  '/:id/permanent',
  requireStorageConfigured,
  validateParams(photoIdParamSchema),
  permanentDeletePhoto
);
photosRouter.delete('/:id', validateParams(photoIdParamSchema), softDeletePhoto);

export default photosRouter;
