import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_QUOTA_BYTES, meResponseSchema } from '@photostudio/shared';
import { createApp } from '../../app.js';

function createMemoryUsersRepo() {
  const rows = new Map();

  return {
    rows,
    async findById(id) {
      return rows.get(id) ?? null;
    },
    async ensureUser({ id, email, username }) {
      const existing = rows.get(id);
      if (existing) {
        existing.email = email ?? existing.email;
        existing.username = username ?? existing.username;
        existing.updated_at = new Date();
        return existing;
      }

      const now = new Date('2026-11-17T03:00:00.000Z');
      const created = {
        id,
        email: email ?? null,
        username: username ?? null,
        storage_used_bytes: '0',
        storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
        created_at: now,
        updated_at: now,
      };
      rows.set(id, created);
      return created;
    },
  };
}

describe('Clerk Auth API (/api/auth/me)', () => {
  it('returns 401 UNAUTHORIZED when request has no Clerk session', async () => {
    const usersRepo = createMemoryUsersRepo();
    const app = createApp({
      usersRepo,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: null }),
      checkDb: async () => ({ connected: true, migrationsApplied: 1 }),
    });

    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(usersRepo.rows.size).toBe(0);
  });

  it('JIT-provisions local PostgreSQL user row and preserves storage_used_bytes across calls', async () => {
    const usersRepo = createMemoryUsersRepo();
    const fetchClerkUser = vi.fn().mockResolvedValue({
      primaryEmailAddress: { emailAddress: 'maya@example.com' },
      username: 'maya_photo',
    });

    const app = createApp({
      usersRepo,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_2clerk123', sessionClaims: {} }),
      fetchClerkUser,
      canFetchClerkProfile: true,
      checkDb: async () => ({ connected: true, migrationsApplied: 1 }),
    });

    const firstRes = await request(app).get('/api/auth/me');
    expect(firstRes.status).toBe(200);

    const { error, value } = meResponseSchema.validate(firstRes.body);
    expect(error).toBeUndefined();
    expect(value.user).toMatchObject({
      id: 'user_2clerk123',
      email: 'maya@example.com',
      username: 'maya_photo',
      storageUsedBytes: 0,
      storageQuotaBytes: DEFAULT_QUOTA_BYTES,
    });
    expect(fetchClerkUser).toHaveBeenCalledTimes(1);

    // Simulate accumulated quota usage and verify second call preserves it without re-fetching Clerk
    usersRepo.rows.get('user_2clerk123').storage_used_bytes = '2048';
    const secondRes = await request(app).get('/api/auth/me');
    expect(secondRes.status).toBe(200);
    expect(secondRes.body.user.storageUsedBytes).toBe(2048);
    expect(fetchClerkUser).toHaveBeenCalledTimes(1);
  });
});
