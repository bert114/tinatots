import {
  albumIdParamSchema,
  albumPhotoParamsSchema,
  albumPhotosModifyRequestSchema,
  createAlbumRequestSchema,
  deleteAlbumQuerySchema,
  reorderAlbumPhotosRequestSchema,
  updateAlbumRequestSchema,
} from '@photostudio/shared';
import { Router } from 'express';
import { ensureLocalUser, requireClerkAuth } from '../../middleware/clerk-auth.js';
import { requireStorageConfigured } from '../../middleware/storage-guard.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import {
  addAlbumPhotos,
  createAlbum,
  deleteAlbum,
  getAlbumDetail,
  listAlbums,
  removeAlbumPhoto,
  reorderAlbumPhotos,
  updateAlbum,
} from './albums.controller.js';

export const albumsRouter = Router();

albumsRouter.use(requireClerkAuth, ensureLocalUser);

albumsRouter.get('/', requireStorageConfigured, listAlbums);
albumsRouter.post('/', requireStorageConfigured, validateBody(createAlbumRequestSchema), createAlbum);
albumsRouter.get(
  '/:id',
  requireStorageConfigured,
  validateParams(albumIdParamSchema),
  getAlbumDetail
);
albumsRouter.patch(
  '/:id',
  requireStorageConfigured,
  validateParams(albumIdParamSchema),
  validateBody(updateAlbumRequestSchema),
  updateAlbum
);
albumsRouter.post(
  '/:id/photos',
  requireStorageConfigured,
  validateParams(albumIdParamSchema),
  validateBody(albumPhotosModifyRequestSchema),
  addAlbumPhotos
);
albumsRouter.put(
  '/:id/photos/order',
  requireStorageConfigured,
  validateParams(albumIdParamSchema),
  validateBody(reorderAlbumPhotosRequestSchema),
  reorderAlbumPhotos
);
albumsRouter.delete(
  '/:id/photos/:photoId',
  requireStorageConfigured,
  validateParams(albumPhotoParamsSchema),
  removeAlbumPhoto
);
albumsRouter.delete(
  '/:id',
  validateParams(albumIdParamSchema),
  validateQuery(deleteAlbumQuerySchema),
  deleteAlbum
);

export default albumsRouter;
