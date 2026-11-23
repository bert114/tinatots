import { mapUserRowToDto } from '@photostudio/shared';

/** Handles GET /api/auth/me returning synced user & 5 GB storage quota DTO. */
export function getMe(req, res) {
  res.status(200).json({ user: mapUserRowToDto(req.localUser) });
}
