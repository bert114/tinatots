import { API_ENDPOINTS } from '@photostudio/shared';
import { Router } from 'express';
import authRoutes from './auth/auth.routes.js';
import healthRoutes from './health/health.routes.js';
import photoRoutes from './photos/photos.routes.js';

const router = Router();

router.use(API_ENDPOINTS.HEALTH, healthRoutes);
router.use(API_ENDPOINTS.AUTH_BASE, authRoutes);
router.use(API_ENDPOINTS.PHOTOS_BASE, photoRoutes);

export default router;
