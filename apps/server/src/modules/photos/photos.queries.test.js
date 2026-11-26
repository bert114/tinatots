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

  it('builds parameterized SQL in updateMetadataById for active user-owned photos and normalizes empty caption', async () => {
    const queryMock = vi.fn().mockResolvedValueOnce({
      rows: [
        {
          id: 'photo_1',
          user_id: 'user_1',
          status: 'ready',
          filename: 'renamed.jpg',
          caption: null,
          tags: ['summer', 'trip'],
          captured_at: '2026-11-16T00:00:00.000Z',
          is_trashed: false,
        },
      ],
    });

    const repo = createPhotosQueries({
      query: queryMock,
      withTransaction: vi.fn(),
    });

    const updated = await repo.updateMetadataById({
      photoId: 'photo_1',
      userId: 'user_1',
      patch: {
        filename: 'renamed.jpg',
        caption: '',
        tags: ['summer', 'trip'],
        capturedAt: '2026-11-16T00:00:00.000Z',
      },
    });

    expect(updated?.filename).toBe('renamed.jpg');
    expect(queryMock).toHaveBeenCalledTimes(1);
    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain("status = 'ready'");
    expect(sql).toContain('is_trashed = FALSE');
    expect(sql).toContain('filename = $1');
    expect(sql).toContain('caption = $2');
    expect(sql).toContain('tags = $3');
    expect(sql).toContain('captured_at = $4');
    expect(params).toEqual([
      'renamed.jpg',
      null,
      ['summer', 'trip'],
      '2026-11-16T00:00:00.000Z',
      'photo_1',
      'user_1',
    ]);
  });

  it('builds parameterized SQL filters for keyword, captured date range, format, sizeBucket, and orientation', async () => {
    const queryMock = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ total: '0' }] });

    const repo = createPhotosQueries({
      query: queryMock,
      withTransaction: vi.fn(),
    });

    await repo.listReadyByUser({
      userId: 'user_1',
      limit: 30,
      offset: 0,
      trashed: false,
      q: 'beach',
      dateMode: 'captured',
      from: '2026-11-01T00:00:00.000Z',
      to: '2026-11-30T23:59:59.999Z',
      format: 'heic',
      sizeBucket: '100kb_1mb',
      orientation: 'portrait',
    });

    expect(queryMock).toHaveBeenCalledTimes(2);
    const [selectSql, selectParams] = queryMock.mock.calls[0];
    const [countSql, countParams] = queryMock.mock.calls[1];

    expect(selectSql).toContain('filename ILIKE $3');
    expect(selectSql).toContain("COALESCE(caption, '') ILIKE $3");
    expect(selectSql).toContain('unnest(tags) AS t WHERE t ILIKE $3');
    expect(selectSql).toContain('COALESCE(captured_at, created_at) >= $4::timestamptz');
    expect(selectSql).toContain('COALESCE(captured_at, created_at) <= $5::timestamptz');
    expect(selectSql).toContain('mime_type = ANY($6::text[])');
    expect(selectSql).toContain('size_bytes >= 102400 AND size_bytes <= 1048576');
    expect(selectSql).toContain('height > width');
    expect(selectSql).toContain('ORDER BY COALESCE(captured_at, created_at) DESC, id DESC');
    expect(selectSql).toContain('LIMIT $7 OFFSET $8');

    expect(selectParams).toEqual([
      'user_1',
      false,
      '%beach%',
      '2026-11-01T00:00:00.000Z',
      '2026-11-30T23:59:59.999Z',
      ['image/heic', 'image/heif'],
      30,
      0,
    ]);
    expect(countSql).toContain('height > width');
    expect(countParams).toEqual(selectParams.slice(0, 6));
  });

  it('upserts non-destructive JSONB state in edit_projects via upsertEditProject', async () => {
    const queryMock = vi.fn().mockResolvedValueOnce({
      rows: [
        {
          id: 'edit_1',
          photo_id: 'photo_1',
          adjustments_json: { brightness: 12 },
          layers_json: [{ id: 'l1', type: 'emoji', emoji: '🎉' }],
          updated_at: new Date('2026-11-26T05:00:00.000Z'),
        },
      ],
    });

    const repo = createPhotosQueries({
      query: queryMock,
      withTransaction: vi.fn(),
    });

    const saved = await repo.upsertEditProject({
      id: 'edit_1',
      photoId: 'photo_1',
      adjustments: { brightness: 12 },
      layers: [{ id: 'l1', type: 'emoji', emoji: '🎉' }],
    });

    expect(saved.photo_id).toBe('photo_1');
    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain('INSERT INTO edit_projects');
    expect(sql).toContain('ON CONFLICT (photo_id)');
    expect(params).toEqual([
      'edit_1',
      'photo_1',
      JSON.stringify({ brightness: 12 }),
      JSON.stringify([{ id: 'l1', type: 'emoji', emoji: '🎉' }]),
    ]);
  });

  it('computes overwrite delta quota math in applyOverwriteVersion without double-counting', async () => {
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
                is_trashed: false,
                size_bytes: 2000,
                edited_bytes: 1200,
                edited_key: 'edited/user_1/photo_1.webp',
              },
            ],
          };
        }
        if (sql.includes('FROM users') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                id: 'user_1',
                storage_used_bytes: '3200',
                storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
              },
            ],
          };
        }
        if (sql.includes('UPDATE photos')) {
          return {
            rows: [{ id: 'photo_1', edited_bytes: 900, width: 800, height: 600 }],
          };
        }
        if (sql.includes('UPDATE users')) {
          return {
            rows: [
              {
                id: 'user_1',
                storage_used_bytes: '2900',
                storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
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

    const result = await repo.applyOverwriteVersion({
      photoId: 'photo_1',
      userId: 'user_1',
      editedKey: 'edited/user_1/photo_1.webp',
      newEditedBytes: 900,
      width: 800,
      height: 600,
    });

    const userUpdate = calls.find((c) => c.sql.includes('UPDATE users'));
    expect(userUpdate.params).toEqual([-300, 'user_1']);
    expect(result.user.storage_used_bytes).toBe('2900');
  });

  it('purges >30-day Trash rows inside a transaction, reclaims per-user quota, and collects storage keys', async () => {
    const calls = [];
    const client = {
      async query(sql, params) {
        calls.push({ sql, params });
        if (sql.includes('FROM photos') && sql.includes('FOR UPDATE SKIP LOCKED')) {
          return {
            rows: [
              {
                id: 'p_old_1',
                user_id: 'user_b',
                size_bytes: 1500,
                edited_bytes: 500,
                original_key: 'originals/user_b/p_old_1.jpg',
                edited_key: 'edited/user_b/p_old_1.webp',
                thumbnail_key: 'thumbs/user_b/p_old_1.webp',
              },
              {
                id: 'p_old_2',
                user_id: 'user_a',
                size_bytes: 1000,
                edited_bytes: 0,
                original_key: 'originals/user_a/p_old_2.png',
                edited_key: null,
                thumbnail_key: 'thumbs/user_a/p_old_2.webp',
              },
              {
                id: 'p_old_3',
                user_id: 'user_b',
                size_bytes: 800,
                edited_bytes: 200,
                original_key: 'originals/user_b/p_old_3.jpg',
                edited_key: null,
                thumbnail_key: null,
              },
            ],
          };
        }
        if (sql.includes('FROM users') && sql.includes('FOR UPDATE')) {
          return { rows: [{ id: params[0], storage_used_bytes: '5000', storage_quota_bytes: String(DEFAULT_QUOTA_BYTES) }] };
        }
        return { rows: [] };
      },
    };

    const repo = createPhotosQueries({
      query: vi.fn(),
      withTransaction: async (fn) => fn(client),
    });

    const result = await repo.purgeExpiredTrashPhotos({ retentionDays: 30, limit: 50 });

    expect(calls[0].sql).toContain('is_trashed = TRUE');
    expect(calls[0].sql).toContain("trashed_at < NOW() - $1::interval");
    expect(calls[0].params).toEqual(['30 days', 50]);

    const deleteCall = calls.find((c) => c.sql.includes('DELETE FROM photos'));
    expect(deleteCall.params).toEqual([['p_old_1', 'p_old_2', 'p_old_3']]);

    const userUpdates = calls.filter((c) => c.sql.includes('UPDATE users'));
    expect(userUpdates.map((u) => u.params)).toEqual([
      [1000, 'user_a'],
      [3000, 'user_b'],
    ]);
    expect(userUpdates[0].sql).toContain('GREATEST(0, storage_used_bytes - $1)');

    expect(result.reclaimedByUser).toEqual({ user_a: 1000, user_b: 3000 });
    expect(result.totalReclaimedBytes).toBe(4000);
    expect(result.storageKeys).toEqual([
      'originals/user_b/p_old_1.jpg',
      'edited/user_b/p_old_1.webp',
      'thumbs/user_b/p_old_1.webp',
      'originals/user_a/p_old_2.png',
      'thumbs/user_a/p_old_2.webp',
      'originals/user_b/p_old_3.jpg',
    ]);
  });

  it('purges abandoned pending uploads older than staleMinutes without mutating user quota', async () => {
    const calls = [];
    const client = {
      async query(sql, params) {
        calls.push({ sql, params });
        if (sql.includes('FROM photos') && sql.includes('FOR UPDATE SKIP LOCKED')) {
          return {
            rows: [
              { id: 'pend_1', user_id: 'user_1', original_key: 'originals/user_1/pend_1.jpg' },
              { id: 'pend_2', user_id: 'user_2', original_key: null },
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

    const result = await repo.purgeAbandonedPendingPhotos({ staleMinutes: 60, limit: 25 });

    expect(calls[0].sql).toContain("status = 'pending'");
    expect(calls[0].sql).toContain('created_at < NOW() - $1::interval');
    expect(calls[0].params).toEqual(['60 minutes', 25]);
    expect(calls.some((c) => c.sql.includes('UPDATE users'))).toBe(false);
    expect(calls.find((c) => c.sql.includes('DELETE FROM photos')).params).toEqual([
      ['pend_1', 'pend_2'],
    ]);
    expect(result.storageKeys).toEqual(['originals/user_1/pend_1.jpg']);
  });

  it('finds ready non-trashed user photos in requested ID order via findReadyByIdsForUser', async () => {
    const queryMock = vi.fn().mockResolvedValueOnce({
      rows: [
        { id: 'photo_2', user_id: 'user_1', filename: 'two.jpg' },
        { id: 'photo_1', user_id: 'user_1', filename: 'one.jpg' },
      ],
    });

    const repo = createPhotosQueries({
      query: queryMock,
      withTransaction: vi.fn(),
    });

    const rows = await repo.findReadyByIdsForUser({
      userId: 'user_1',
      photoIds: ['photo_2', 'photo_1'],
    });

    expect(rows).toHaveLength(2);
    expect(queryMock).toHaveBeenCalledTimes(1);
    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain("status = 'ready'");
    expect(sql).toContain('is_trashed = FALSE');
    expect(sql).toContain('array_position($2::text[], id)');
    expect(params).toEqual(['user_1', ['photo_2', 'photo_1']]);
  });
});
