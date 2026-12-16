import { API_ENDPOINTS } from '@photostudio/shared';
import { Router } from 'express';
import albumRoutes from './albums/albums.routes.js';
import authRoutes from './auth/auth.routes.js';
import exportRoutes from './exports/exports.routes.js';
import healthRoutes from './health/health.routes.js';
import photoRoutes from './photos/photos.routes.js';
import shareRoutes from './shares/shares.routes.js';
import togetherRoutes from './together/together.routes.js';

const router = Router();

router.use(API_ENDPOINTS.HEALTH, healthRoutes);
router.use(API_ENDPOINTS.AUTH_BASE, authRoutes);
router.use(API_ENDPOINTS.PHOTOS_BASE, photoRoutes);
router.use(API_ENDPOINTS.ALBUMS_BASE, albumRoutes);
router.use(API_ENDPOINTS.EXPORTS_BASE, exportRoutes);
router.use(API_ENDPOINTS.SHARES_BASE, shareRoutes);
router.use(API_ENDPOINTS.TOGETHER_BASE, togetherRoutes);

export default router;
