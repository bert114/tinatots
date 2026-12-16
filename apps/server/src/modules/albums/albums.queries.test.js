import { describe, expect, it, vi } from 'vitest';
import { createAlbumsQueries } from './albums.queries.js';

describe('createAlbumsQueries parameterized SQL and transaction logic', () => {
  it('uses COALESCE cover fallback SQL and parameterized user scoping in listByUser', async () => {
    const queryMock = vi.fn().mockResolvedValueOnce({ rows: [] });
    const repo = createAlbumsQueries({ query: queryMock, withTransaction: vi.fn() });

    await repo.listByUser({ userId: 'user_1' });

    expect(queryMock).toHaveBeenCalledTimes(1);
    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain('COALESCE(');
    expect(sql).toContain('AS effective_cover_thumbnail_key');
    expect(sql).toContain('WHERE a.user_id = $1');
    expect(params).toEqual(['user_1']);
  });

  it('inserts album and links owned non-trashed photos inside transaction in createAlbum', async () => {
    const calls = [];
    const client = {
      async query(sql, params) {
        calls.push({ sql, params });
        if (sql.includes('FROM albums a')) {
          return {
            rows: [
              {
                id: 'album_new',
                user_id: 'user_1',
                title: 'Trip',
                photo_count: 2,
                effective_cover_thumbnail_key: 'thumbnails/user_1/p1.webp',
              },
            ],
          };
        }
        return { rows: [], rowCount: 2 };
      },
    };

    const repo = createAlbumsQueries({
      query: vi.fn(),
      withTransaction: async (fn) => fn(client),
    });

    const album = await repo.createAlbum({
      id: 'album_new',
      userId: 'user_1',
      title: 'Trip',
      description: '',
      customDate: '2026-11-10T00:00:00.000Z',
      photoIds: ['p1', 'p2'],
    });

    expect(album.id).toBe('album_new');
    expect(calls[0].sql).toContain('INSERT INTO albums');
    expect(calls[0].params[3]).toBeNull();
    expect(calls[1].sql).toContain('INSERT INTO album_photos');
    expect(calls[1].params).toEqual(['album_new', 'user_1', ['p1', 'p2']]);
  });

  it('soft-deletes album photos before deleting album when mode=with_photos_trash', async () => {
    const calls = [];
    const client = {
      async query(sql, params) {
        calls.push({ sql, params });
        if (sql.includes('FOR UPDATE')) {
          return { rowCount: 1, rows: [{ id: 'album_1' }] };
        }
        if (sql.includes('UPDATE photos')) {
          return { rowCount: 3, rows: [] };
        }
        return { rowCount: 1, rows: [] };
      },
    };

    const repo = createAlbumsQueries({
      query: vi.fn(),
      withTransaction: async (fn) => fn(client),
    });

    const result = await repo.deleteById({
      albumId: 'album_1',
      userId: 'user_1',
      mode: 'with_photos_trash',
    });

    expect(result).toEqual({
      deleted: true,
      id: 'album_1',
      mode: 'with_photos_trash',
      trashedPhotosCount: 3,
    });
    expect(calls.some((c) => c.sql.includes('UPDATE photos'))).toBe(true);
    expect(calls.some((c) => c.sql.includes('DELETE FROM albums'))).toBe(true);
  });

  it('reorders album photos atomically using unnest WITH ORDINALITY and rejects unowned photos', async () => {
    const calls = [];
    const client = {
      async query(sql, params) {
        calls.push({ sql, params });
        if (sql.includes('FOR UPDATE')) {
          return { rowCount: 1, rows: [{ id: 'album_1' }] };
        }
        if (sql.includes('SELECT ap.photo_id')) {
          return { rows: [{ photo_id: 'p1' }, { photo_id: 'p2' }] };
        }
        if (sql.includes('FROM albums a')) {
          return {
            rows: [
              {
                id: 'album_1',
                user_id: 'user_1',
                title: 'Trip',
                sort_preference: 'custom',
                photo_count: 2,
                effective_cover_thumbnail_key: 'thumbnails/user_1/p2.webp',
              },
            ],
          };
        }
        return { rowCount: 2, rows: [] };
      },
    };

    const repo = createAlbumsQueries({
      query: vi.fn(),
      withTransaction: async (fn) => fn(client),
    });

    const updated = await repo.reorderPhotos({
      albumId: 'album_1',
      userId: 'user_1',
      photoIds: ['p2', 'p1'],
    });

    expect(updated.sort_preference).toBe('custom');
    const orderUpdate = calls.find((c) => c.sql.includes('WITH ORDINALITY'));
    expect(orderUpdate).toBeDefined();
    expect(orderUpdate.params).toEqual(['album_1', ['p2', 'p1']]);
    expect(calls.some((c) => c.sql.includes("sort_preference = 'custom'"))).toBe(true);

    await expect(
      repo.reorderPhotos({
        albumId: 'album_1',
        userId: 'user_1',
        photoIds: ['p2', 'p_foreign'],
      })
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_PHOTO_ORDER' });
  });
});
