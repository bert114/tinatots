import { Router } from 'express';
import { mapUserRowToDto } from '@photostudio/shared';

/** Builds the /api/auth router exposing Clerk-authenticated user quota state. */
export function createAuthRouter({ requireClerkAuth, ensureLocalUser }) {
  const router = Router();

  router.get('/me', requireClerkAuth, ensureLocalUser, (req, res) => {
    res.status(200).json({ user: mapUserRowToDto(req.localUser) });
  });

  return router;
}
