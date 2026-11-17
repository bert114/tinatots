import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { listSqlMigrationFiles, runMigrations } from './migrate.js';

const tempDirs = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('SQL migration runner', () => {
  it('discovers bundled 001_init.sql migration in sorted order', async () => {
    const files = await listSqlMigrationFiles();
    expect(files).toContain('001_init.sql');
    expect(files[0]).toBe('001_init.sql');
  });

  it('applies only pending migrations inside transactions and skips already-applied ones', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'photostudio-migrations-'));
    tempDirs.push(dir);
    await fs.writeFile(path.join(dir, '001_init.sql'), 'CREATE TABLE t1 (id TEXT);');
    await fs.writeFile(path.join(dir, '002_extra.sql'), 'CREATE TABLE t2 (id TEXT);');

    const executedSql = [];
    const appliedSet = new Set(['001_init.sql']);

    const fakeClient = {
      query: async (sql, params) => {
        if (sql.startsWith('SELECT filename FROM schema_migrations')) {
          const name = String(params?.[0] ?? '');
          return { rows: appliedSet.has(name) ? [{ filename: name }] : [] };
        }
        if (sql.startsWith('INSERT INTO schema_migrations')) {
          appliedSet.add(String(params?.[0] ?? ''));
          return { rows: [] };
        }
        executedSql.push(sql.trim());
        return { rows: [] };
      },
    };

    const applied = await runMigrations({
      migrationsDir: dir,
      runInTransaction: async (fn) => fn(fakeClient),
    });

    expect(applied).toEqual(['002_extra.sql']);
    expect(executedSql).toContain('CREATE TABLE t2 (id TEXT);');
    expect(executedSql).not.toContain('CREATE TABLE t1 (id TEXT);');
  });
});
