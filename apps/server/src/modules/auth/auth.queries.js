import { query } from '../../db/pool.js';

const USER_COLUMNS = `
  id, email, username,
  storage_used_bytes, storage_quota_bytes,
  created_at, updated_at
`;

/** Parameterized pg.Pool queries for local `users` quota state synced from Clerk IDs. */
export function createAuthQueries(db = { query }) {
  return {
    async findById(id) {
      const result = await db.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id]);
      return result.rows[0] ?? null;
    },

    /**
     * Just-In-Time (JIT) provisioning upsert: creates a local quota row on first Clerk request
     * and refreshes non-null profile hints without resetting storage_used_bytes.
     */
    async ensureUser({ id, email = null, username = null }) {
      const result = await db.query(
        `INSERT INTO users (id, email, username)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE
           SET email = COALESCE(EXCLUDED.email, users.email),
               username = COALESCE(EXCLUDED.username, users.username),
               updated_at = NOW()
         RETURNING ${USER_COLUMNS}`,
        [id, email, username]
      );
      return result.rows[0];
    },
  };
}
