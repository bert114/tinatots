import { Router } from 'express';
import { env } from '../config/env.js';
import { checkDbHealth } from '../db/pool.js';

/** Builds the /api/health router with injectable DB health check for testing. */
export function createHealthRouter(deps = {}) {
  const router = Router();
  const checkDb = deps.checkDb ?? checkDbHealth;

  router.get('/', async (_req, res) => {
    const db = await checkDb();
    const payload = {
      status: db.connected ? 'ok' : 'degraded',
      service: 'photostudio-server',
      database: db.connected ? 'connected' : 'disconnected',
      migrationsApplied: db.migrationsApplied,
      smsProviderMode: env.SMS_PROVIDER_MODE,
      timestamp: new Date().toISOString(),
    };

    res.status(db.connected ? 200 : 503).json(payload);
  });

  return router;
}
