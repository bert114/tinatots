import { describe, expect, it, vi } from 'vitest';
import { createSharesQueries } from './shares.queries.js';

describe('createSharesQueries parameterized SQL', () => {
  it('verifies ownership on photo/album targets, inserts links, filters list, and revokes owner-only', async () => {
    const calls = [];
    const query = vi.fn(async (sql, params) => {
      calls.push({ sql, params });
      return {
        rows: [
          {
            id: 'shr_1',
            user_id: 'user_1',
            target_type: 'photo',
            target_id: 'ph_1',
            token: 'tok_1',
            password_hash: null,
            allow_download: true,
            strip_exif: true,
            expires_at: null,
            revoked_at: null,
            created_at: new Date('2026-12-16T06:00:00.000Z'),
          },
        ],
      };
    });

    const repo = createSharesQueries({ query });

    await repo.findOwnedPhotoTarget({ photoId: 'ph_1', userId: 'user_1' });
    expect(calls[0].sql).toContain('is_trashed = FALSE');
    expect(calls[0].params).toEqual(['ph_1', 'user_1']);

    await repo.findOwnedAlbumTarget({ albumId: 'alb_1', userId: 'user_1' });
    expect(calls[1].sql).toContain('FROM albums');
    expect(calls[1].params).toEqual(['alb_1', 'user_1']);

    await repo.createShareLink({
      id: 'shr_1',
      userId: 'user_1',
      targetType: 'photo',
      targetId: 'ph_1',
      token: 'tok_1',
      passwordHash: 'salt:hash',
      allowDownload: true,
      stripExif: true,
      expiresAt: '2026-12-30T00:00:00.000Z',
    });
    expect(calls[2].sql).toContain('INSERT INTO share_links');
    expect(calls[2].params[0]).toBe('shr_1');
    expect(calls[2].params[5]).toBe('salt:hash');

    await repo.listByUser({ userId: 'user_1', targetType: 'photo', targetId: 'ph_1' });
    expect(calls[3].sql).toContain('WHERE user_id = $1 AND target_type = $2 AND target_id = $3');
    expect(calls[3].params).toEqual(['user_1', 'photo', 'ph_1']);

    await repo.revokeByIdForUser({ shareId: 'shr_1', userId: 'user_1' });
    expect(calls[4].sql).toContain('UPDATE share_links');
    expect(calls[4].params).toEqual(['shr_1', 'user_1']);

    await repo.findByToken({ token: 'tok_1' });
    expect(calls[5].sql).toContain('WHERE token = $1');
    expect(calls[5].params).toEqual(['tok_1']);

    await repo.findReadyPhotoByIdForOwner({ photoId: 'ph_1', userId: 'user_1' });
    expect(calls[6].sql).toContain("p.status = 'ready'");
    expect(calls[6].params).toEqual(['ph_1', 'user_1']);

    await repo.findAlbumWithReadyPhotosForOwner({ albumId: 'alb_1', userId: 'user_1' });
    expect(calls[7].sql).toContain('FROM albums');
    expect(calls[8].sql).toContain('FROM album_photos ap');

    await repo.findSharedAlbumPhoto({ albumId: 'alb_1', photoId: 'ph_1', userId: 'user_1' });
    expect(calls[9].sql).toContain('FROM album_photos ap');
    expect(calls[9].params).toEqual(['alb_1', 'ph_1', 'user_1']);
  });
});
