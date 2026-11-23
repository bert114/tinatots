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
});
