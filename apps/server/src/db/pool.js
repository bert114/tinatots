import { Pool } from 'pg';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Normalizes SSL query parameters on a PostgreSQL connection URL so `pg-connection-string`
 * preserves `ssl: { rejectUnauthorized: false }` (`uselibpqcompat=true`) without emitting
 * deprecation warnings or clobbering `poolConfig.ssl`.
 */
function normalizeSslConnectionString(connectionString) {
  if (!connectionString) {
    return connectionString;
  }

  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (
      (sslMode === 'require' || sslMode === 'prefer') &&
      !parsed.searchParams.has('uselibpqcompat')
    ) {
      parsed.searchParams.set('uselibpqcompat', 'true');
    }
    return parsed.toString();
  } catch {
    return connectionString;
  }
}

/**
 * Resolves `pg.Pool` options for local and cloud (Neon / Render) PostgreSQL connections.
 * - Avoids overriding `sslmode=*` query params in `DATABASE_URL` when `NODE_ENV !== 'production'`.
 * - Enables TLS (`rejectUnauthorized: false`) and direct ALPN TLS negotiation (`sslnegotiation: 'direct'`)
 *   automatically for production or remote SSL URLs so networks that drop plain-text `SSLRequest` packets
 *   connect immediately over TLS.
 * - Uses a 15s connection timeout (`15_000` ms) and TCP keepalive to survive Neon serverless cold-start wakeups.
 */
export function buildPoolConfig(config = env) {
  const rawConnectionString = config.DATABASE_URL ?? '';
  const hasSslParam =
    /[?&]sslmode=(require|verify-ca|verify-full|prefer)\b/i.test(rawConnectionString) ||
    /[?&]ssl=(true|1)\b/i.test(rawConnectionString) ||
    /[?&]sslnegotiation=direct\b/i.test(rawConnectionString);
  const useSsl = config.NODE_ENV === 'production' || hasSslParam;
  const connectionString = useSsl
    ? normalizeSslConnectionString(rawConnectionString)
    : rawConnectionString;

  const poolConfig = {
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  };

  if (useSsl) {
    poolConfig.ssl = { rejectUnauthorized: false };
    const explicitPostgresNegotiation = /[?&]sslnegotiation=postgres\b/i.test(
      rawConnectionString
    );
    if (!explicitPostgresNegotiation) {
      poolConfig.sslnegotiation = 'direct';
    }
  }

  return poolConfig;
}

export const pool = new Pool(buildPoolConfig(env));

pool.on('error', (err) => {
  logger.warn({ err }, 'Unexpected error on idle PostgreSQL pool client');
});

/** Runs a parameterized SQL query against the singleton PostgreSQL pool. */
export async function query(text, params) {
  return pool.query(text, params);
}

/** Wraps multi-statement database writes in a single PostgreSQL transaction. */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Verifies live PostgreSQL connectivity and reports applied SQL migration count. */
export async function checkDbHealth() {
  try {
    await pool.query('SELECT 1');
    const migrationTable = await pool.query(
      `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists`
    );
    if (!migrationTable.rows[0]?.exists) {
      return { connected: true, migrationsApplied: 0 };
    }
    const countResult = await pool.query(
      'SELECT COUNT(*)::text AS count FROM schema_migrations'
    );
    return {
      connected: true,
      migrationsApplied: Number(countResult.rows[0]?.count ?? 0),
    };
  } catch {
    return { connected: false, migrationsApplied: 0 };
  }
}
