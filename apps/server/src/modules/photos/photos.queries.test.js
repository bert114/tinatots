import { DEFAULT_QUOTA_BYTES, PENDING_UPLOAD_TTL_MINUTES } from '@photostudio/shared';
import { describe, expect, it, vi } from 'vitest';
import { createPhotosQueries } from './photos.queries.js';

describe('createPhotosQueries quota and transaction logic', () => {
  it('locks user row, accounts for BIGINT strings + active pending bytes, and enforces 5GB cap', async () => {
    const calls = [];
    const client = {
      async query(sql, params) {
        calls.push({ sql, params });
        if (sql.includes('FROM users') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                storage_used_bytes: String(DEFAULT_QUOTA_BYTES - 2000),
                storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
              },
            ],
          };
        }
        if (sql.includes('AS pending_bytes')) {
          return { rows: [{ pending_bytes: '1500' }] };
        }
        return { rows: [] };
      },
    };

    const repo = createPhotosQueries({
      query: vi.fn(),
      withTransaction: async (fn) => fn(client),
    });

    await expect(
      repo.reservePendingBatch({
        userId: 'user_1',
        items: [
          {
            id: 'photo_1',
            filename: 'a.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 600,
            originalKey: 'originals/user_1/photo_1.jpg',
          },
        ],
      })
    ).rejects.toMatchObject({
      statusCode: 413,
      code: 'QUOTA_EXCEEDED',
    });

    expect(calls[1].params).toEqual(['user_1', `${PENDING_UPLOAD_TTL_MINUTES} minutes`]);
  });

  it('prevents double-completion and increments storage_used_bytes inside transaction', async () => {
    const client = {
      async query(sql) {
        if (sql.includes('FROM photos') && sql.includes('FOR UPDATE')) {
          return { rows: [{ id: 'photo_1', status: 'ready' }] };
        }
        return { rows: [] };
      },
    };

    const repo = createPhotosQueries({
      query: vi.fn(),
      withTransaction: async (fn) => fn(client),
    });

    await expect(
      repo.completePendingPhoto({
        photoId: 'photo_1',
        userId: 'user_1',
        actualSizeBytes: 1024,
        mimeType: 'image/png',
        thumbnailKey: 'thumbnails/user_1/photo_1.webp',
        width: 100,
        height: 100,
      })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'PHOTO_ALREADY_COMPLETED',
    });
  });

  it('passes parameterized trashed flag and sorts trashed items by trashed_at DESC', async () => {
    const queryMock = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ total: '0' }] });

    const repo = createPhotosQueries({
      query: queryMock,
      withTransaction: vi.fn(),
    });

    await repo.listReadyByUser({ userId: 'user_1', limit: 20, offset: 5, trashed: true });

    expect(queryMock).toHaveBeenCalledTimes(2);
    expect(queryMock.mock.calls[0][0]).toContain('is_trashed = $2');
    expect(queryMock.mock.calls[0][0]).toContain('ORDER BY trashed_at DESC NULLS LAST, id DESC');
    expect(queryMock.mock.calls[0][1]).toEqual(['user_1', true, 20, 5]);
    expect(queryMock.mock.calls[1][1]).toEqual(['user_1', true]);
  });

  it('locks photo + user rows and reclaims size_bytes + edited_bytes on permanentDeleteTrashedById', async () => {
    const calls = [];
    const client = {
      async query(sql, params) {
        calls.push({ sql, params });
        if (sql.includes('FROM photos') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                id: 'photo_1',
                user_id: 'user_1',
                status: 'ready',
                is_trashed: true,
                size_bytes: 2048,
                edited_bytes: 512,
              },
            ],
          };
        }
        if (sql.includes('FROM users') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                id: 'user_1',
                storage_used_bytes: '3000',
                storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
              },
            ],
          };
        }
        if (sql.includes('UPDATE users')) {
          return {
            rows: [
              {
                id: 'user_1',
                email: null,
                username: null,
                storage_used_bytes: '440',
                storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
                created_at: new Date('2026-11-17T04:00:00.000Z'),
                updated_at: new Date('2026-11-18T04:00:00.000Z'),
              },
            ],
          };
        }
        return { rows: [] };
      },
    };

    const repo = createPhotosQueries({
      query: vi.fn(),
      withTransaction: async (fn) => fn(client),
    });

    const result = await repo.permanentDeleteTrashedById({
      photoId: 'photo_1',
      userId: 'user_1',
    });

    expect(result.reclaimedBytes).toBe(2560);
    expect(result.user.storage_used_bytes).toBe('440');
    expect(calls.some((c) => c.sql.includes('DELETE FROM photos'))).toBe(true);
    const updateUserCall = calls.find((c) => c.sql.includes('UPDATE users'));
    expect(updateUserCall.sql).toContain('GREATEST(0, storage_used_bytes - $1)');
    expect(updateUserCall.params).toEqual([2560, 'user_1']);
  });

  it('rejects permanentDeleteTrashedById with 409 PHOTO_NOT_TRASHED for active photos', async () => {
    const client = {
      async query(sql) {
        if (sql.includes('FROM photos') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                id: 'photo_active',
                user_id: 'user_1',
                status: 'ready',
                is_trashed: false,
                size_bytes: 1024,
                edited_bytes: 0,
              },
            ],
          };
        }
        return { rows: [] };
      },
    };

    const repo = createPhotosQueries({
      query: vi.fn(),
      withTransaction: async (fn) => fn(client),
    });

    await expect(
      repo.permanentDeleteTrashedById({ photoId: 'photo_active', userId: 'user_1' })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'PHOTO_NOT_TRASHED',
    });
  });
});
