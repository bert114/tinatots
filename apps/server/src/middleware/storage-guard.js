import { createCloudinaryStorage } from '../services/storage/cloudinary-storage.js';

const defaultStorageService = createCloudinaryStorage();

/** Middleware verifying Cloudinary storage credentials before photo controllers execute. */
export function requireStorageConfigured(req, _res, next) {
  try {
    const storageService = req.app?.locals?.deps?.storageService ?? defaultStorageService;
    storageService.assertConfigured();
    next();
  } catch (err) {
    next(err);
  }
}
