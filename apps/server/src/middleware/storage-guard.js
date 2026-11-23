import { createR2Storage } from '../services/storage/r2-storage.js';

const defaultStorageService = createR2Storage();

/** Middleware verifying R2 object storage credentials before photo controllers execute. */
export function requireStorageConfigured(req, _res, next) {
  try {
    const storageService = req.app?.locals?.deps?.storageService ?? defaultStorageService;
    storageService.assertConfigured();
    next();
  } catch (err) {
    next(err);
  }
}
