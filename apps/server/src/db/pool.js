import { Pool } from 'pg';
import { env } from '../config/env.js';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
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
