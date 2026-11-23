import { checkDbHealth } from '../../db/pool.js';

/** Handles GET /api/health using configured or default PostgreSQL health check. */
export async function getHealth(req, res) {
  const checkDb = req.app?.locals?.deps?.checkDb ?? checkDbHealth;
  const db = await checkDb();

  res.status(db.connected ? 200 : 503).json({
    status: db.connected ? 'ok' : 'degraded',
    service: 'photostudio-server',
    database: db.connected ? 'connected' : 'disconnected',
    migrationsApplied: db.migrationsApplied,
    authProvider: 'clerk',
    timestamp: new Date().toISOString(),
  });
}
