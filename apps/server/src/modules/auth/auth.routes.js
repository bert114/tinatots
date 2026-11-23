import { Router } from 'express';
import { getMe } from './auth.controller.js';
import { ensureLocalUser, requireClerkAuth } from '../../middleware/clerk-auth.js';

const router = Router();

router.get('/me', requireClerkAuth, ensureLocalUser, getMe);

export default router;
