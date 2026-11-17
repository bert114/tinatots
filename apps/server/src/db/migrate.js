import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pool, withTransaction } from './pool.js';
import { logger } from '../utils/logger.js';

const defaultMigrationsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'migrations'
);

/** Returns sorted `.sql` migration filenames from disk. */
export async function listSqlMigrationFiles(migrationsDir = defaultMigrationsDir) {
  const entries = await fs.readdir(migrationsDir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Applies pending `.sql` migrations sequentially inside individual PostgreSQL transactions.
 * Returns the list of newly applied migration filenames.
 */
export async function runMigrations(deps = {}) {
  const migrationsDir = deps.migrationsDir ?? defaultMigrationsDir;
  const tx = deps.runInTransaction ?? withTransaction;
  const files = await listSqlMigrationFiles(migrationsDir);
  const appliedNow = [];

  await tx(async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  });

  for (const filename of files) {
    const filePath = path.join(migrationsDir, filename);
    const sql = await fs.readFile(filePath, 'utf8');

    const wasApplied = await tx(async (client) => {
      const existing = await client.query(
        'SELECT filename FROM schema_migrations WHERE filename = $1',
        [filename]
      );
      if (existing.rows.length > 0) {
        return false;
      }

      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
      return true;
    });

    if (wasApplied) {
      appliedNow.push(filename);
    }
  }

  return appliedNow;
}

const isCliEntry =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isCliEntry) {
  runMigrations()
    .then(async (applied) => {
      logger.info({ applied }, 'Database migrations complete');
      await pool.end();
    })
    .catch(async (err) => {
      logger.error({ err }, 'Database migration failed');
      await pool.end();
      process.exitCode = 1;
    });
}
