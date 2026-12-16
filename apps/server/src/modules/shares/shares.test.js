import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_QUOTA_BYTES,
  listShareLinksResponseSchema,
  publicShareResponseSchema,
  shareLinkResponseSchema,
} from '@photostudio/shared';
import { createApp } from '../../app.js';
import { createSharesService, verifySharePin } from './shares.service.js';

function createMemoryUsersRepo() {
  const rows = new Map();
  return {
    async findById(id) {
      return rows.get(id) ?? null;
    },
    async ensureUser({ id, email, username }) {
      const existing = rows.get(id);
      if (existing) {
        return existing;
      }
      const created = {
        id,
        email: email ?? null,
        username: username ?? id,
        storage_used_bytes: '0',
        storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
        created_at: new Date('2026-12-16T06:00:00.000Z'),
        updated_at: new Date('2026-12-16T06:00:00.000Z'),
      };
      rows.set(id, created);
      return created;
    },
  };
}

function createMemorySharesRepo({ currentNowMs }) {
  const photos = new Map([
    [
      'ph_owner',
      {
        id: 'ph_owner',
        userId: 'user_owner',
        isTrashed: false,
        original_key: 'originals/user_owner/ph_owner.jpg',
        edited_key: null,
        filename: 'sunset.jpg',
        mime_type: 'image/jpeg',
        width: 1200,
        height: 800,
        caption: 'Golden hour',
        created_at: new Date('2026-12-16T05:30:00.000Z'),
      },
    ],
    [
      'ph_trashed',
      {
        id: 'ph_trashed',
        userId: 'user_owner',
        isTrashed: true,
        original_key: 'originals/user_owner/ph_trashed.jpg',
        edited_key: null,
        filename: 'trashed.jpg',
        mime_type: 'image/jpeg',
        width: 800,
        height: 600,
        caption: null,
        created_at: new Date('2026-12-16T05:30:00.000Z'),
      },
    ],
    [
      'ph_other',
      {
        id: 'ph_other',
        userId: 'user_other',
        isTrashed: false,
        original_key: 'originals/user_other/ph_other.jpg',
        edited_key: null,
        filename: 'other.jpg',
        mime_type: 'image/jpeg',
        width: 800,
        height: 600,
        caption: null,
        created_at: new Date('2026-12-16T05:30:00.000Z'),
      },
    ],
  ]);
  const albums = new Map([
    [
      'alb_owner',
      {
        id: 'alb_owner',
        userId: 'user_owner',
        title: 'Trip Album',
        description: 'Day 1',
        custom_date: null,
        photoIds: ['ph_owner'],
      },
    ],
    [
      'alb_other',
      {
        id: 'alb_other',
        userId: 'user_other',
        title: 'Secret',
        description: null,
        custom_date: null,
        photoIds: ['ph_other'],
      },
    ],
  ]);
  const shareLinks = new Map();

  return {
    records: shareLinks,
    async findOwnedPhotoTarget({ photoId, userId }) {
      const p = photos.get(photoId);
      return p && p.userId === userId && !p.isTrashed ? { id: p.id } : null;
    },
    async findOwnedAlbumTarget({ albumId, userId }) {
      const a = albums.get(albumId);
      return a && a.userId === userId ? { id: a.id } : null;
    },
    async findByToken({ token }) {
      return Array.from(shareLinks.values()).find((row) => row.token === token) ?? null;
    },
    async findReadyPhotoByIdForOwner({ photoId, userId }) {
      const p = photos.get(photoId);
      return p && p.userId === userId && !p.isTrashed ? p : null;
    },
    async findAlbumWithReadyPhotosForOwner({ albumId, userId }) {
      const a = albums.get(albumId);
      if (!a || a.userId !== userId) {
        return null;
      }
      const items = a.photoIds
        .map((id) => photos.get(id))
        .filter((p) => p && p.userId === userId && !p.isTrashed);
      return { album: a, photos: items };
    },
    async findSharedAlbumPhoto({ albumId, photoId, userId }) {
      const a = albums.get(albumId);
      if (!a || a.userId !== userId || !a.photoIds.includes(photoId)) {
        return null;
      }
      const p = photos.get(photoId);
      return p && p.userId === userId && !p.isTrashed ? p : null;
    },
    async createShareLink({
      id = `shr_${shareLinks.size + 1}`,
      userId,
      targetType,
      targetId,
      token,
      passwordHash = null,
      allowDownload = true,
      stripExif = true,
      expiresAt = null,
    }) {
      const row = {
        id,
        user_id: userId,
        target_type: targetType,
        target_id: targetId,
        token,
        password_hash: passwordHash,
        allow_download: allowDownload,
        strip_exif: stripExif,
        expires_at: expiresAt ? new Date(expiresAt) : null,
        revoked_at: null,
        created_at: new Date(currentNowMs()),
      };
      shareLinks.set(id, row);
      return row;
    },
    async listByUser({ userId, targetType = null, targetId = null }) {
      return Array.from(shareLinks.values())
        .filter((row) => row.user_id === userId)
        .filter((row) => !targetType || row.target_type === targetType)
        .filter((row) => !targetId || row.target_id === targetId);
    },
    async revokeByIdForUser({ shareId, userId }) {
      const row = shareLinks.get(shareId);
      if (!row || row.user_id !== userId) {
        return null;
      }
      row.revoked_at = row.revoked_at ?? new Date(currentNowMs());
      return row;
    },
  };
}

function createTestContext({ startTimeMs = Date.parse('2026-12-16T06:00:00.000Z') } = {}) {
  let currentMs = startTimeMs;
  const now = () => currentMs;
  const sharesRepo = createMemorySharesRepo({ currentNowMs: now });
  const storageService = {
    assertConfigured: vi.fn(),
    getObjectBuffer: vi.fn(async () => Buffer.from('raw-jpeg-with-exif')),
  };
  const imageProcessor = {
    prepareDownloadBuffer: vi.fn(async (buf) => ({
      buffer: Buffer.concat([buf, Buffer.from('-stripped')]),
      mimeType: 'image/jpeg',
    })),
  };
  const sharesService = createSharesService({
    sharesRepo,
    storageService,
    imageProcessor,
    now,
  });

  const app = createApp({
    usersRepo: createMemoryUsersRepo(),
    storageService,
    imageProcessor,
    sharesRepo,
    sharesService,
    authMiddleware: (_req, _res, next) => next(),
    getAuthFn: (req) => {
      const testUser = req.headers['x-test-user-id'];
      return typeof testUser === 'string' && testUser ? { userId: testUser } : { userId: null };
    },
    canFetchClerkProfile: false,
  });

  return {
    app,
    sharesRepo,
    storageService,
    imageProcessor,
    advanceMs(deltaMs) {
      currentMs += deltaMs;
    },
  };
}

describe('Share Links API routes (/api/shares, SHR-01 Slice 1)', () => {
  it('returns 401 UNAUTHORIZED when unauthenticated callers access /api/shares', async () => {
    const ctx = createTestContext();
    expect((await request(ctx.app).get('/api/shares')).status).toBe(401);
    expect(
      (
        await request(ctx.app)
          .post('/api/shares')
          .send({ targetType: 'photo', targetId: 'ph_owner' })
      ).status
    ).toBe(401);
    expect((await request(ctx.app).delete('/api/shares/shr_1')).status).toBe(401);
  });

  it('creates PIN-protected & expiring links with scrypt hashing, enforces target ownership, filters, and revokes', async () => {
    const ctx = createTestContext();

    // Create PIN-protected link for owned photo
    const createPhotoShare = await request(ctx.app)
      .post('/api/shares')
      .set('x-test-user-id', 'user_owner')
      .send({
        targetType: 'photo',
        targetId: 'ph_owner',
        pin: '4321',
        expiresAt: '2026-12-16T07:00:00.000Z',
        allowDownload: true,
        stripExif: true,
      });

    expect(createPhotoShare.status).toBe(201);
    expect(shareLinkResponseSchema.validate(createPhotoShare.body).error).toBeUndefined();
    expect(createPhotoShare.body.shareLink).toMatchObject({
      targetType: 'photo',
      targetId: 'ph_owner',
      hasPin: true,
      allowDownload: true,
      stripExif: true,
      status: 'active',
    });
    expect(createPhotoShare.body.shareLink.password_hash).toBeUndefined();
    expect(createPhotoShare.body.shareLink.passwordHash).toBeUndefined();

    const storedRow = ctx.sharesRepo.records.get(createPhotoShare.body.shareLink.id);
    expect(verifySharePin('4321', storedRow.password_hash)).toBe(true);
    expect(verifySharePin('9999', storedRow.password_hash)).toBe(false);

    // Create album share link without PIN
    const createAlbumShare = await request(ctx.app)
      .post('/api/shares')
      .set('x-test-user-id', 'user_owner')
      .send({
        targetType: 'album',
        targetId: 'alb_owner',
        allowDownload: false,
      });
    expect(createAlbumShare.status).toBe(201);
    expect(createAlbumShare.body.shareLink.hasPin).toBe(false);
    expect(createAlbumShare.body.shareLink.allowDownload).toBe(false);
    expect(createAlbumShare.body.shareLink.stripExif).toBe(true);

    // Trashed photo, another user's photo/album, and past expiry fail safely
    const trashedRes = await request(ctx.app)
      .post('/api/shares')
      .set('x-test-user-id', 'user_owner')
      .send({ targetType: 'photo', targetId: 'ph_trashed' });
    expect(trashedRes.status).toBe(404);

    const otherPhotoRes = await request(ctx.app)
      .post('/api/shares')
      .set('x-test-user-id', 'user_owner')
      .send({ targetType: 'photo', targetId: 'ph_other' });
    expect(otherPhotoRes.status).toBe(404);

    const pastExpiryRes = await request(ctx.app)
      .post('/api/shares')
      .set('x-test-user-id', 'user_owner')
      .send({
        targetType: 'photo',
        targetId: 'ph_owner',
        expiresAt: '2026-12-16T05:00:00.000Z',
      });
    expect(pastExpiryRes.status).toBe(400);
    expect(pastExpiryRes.body.error.code).toBe('INVALID_EXPIRY');

    // Filtered list & user isolation
    const listPhoto = await request(ctx.app)
      .get('/api/shares?targetType=photo&targetId=ph_owner')
      .set('x-test-user-id', 'user_owner');
    expect(listPhoto.status).toBe(200);
    expect(listShareLinksResponseSchema.validate(listPhoto.body).error).toBeUndefined();
    expect(listPhoto.body.shareLinks).toHaveLength(1);

    const otherList = await request(ctx.app)
      .get('/api/shares')
      .set('x-test-user-id', 'user_other');
    expect(otherList.status).toBe(200);
    expect(otherList.body.shareLinks).toHaveLength(0);

    // Non-owner revoke fails 404; owner revoke marks revoked
    const otherRevoke = await request(ctx.app)
      .delete(`/api/shares/${createPhotoShare.body.shareLink.id}`)
      .set('x-test-user-id', 'user_other');
    expect(otherRevoke.status).toBe(404);

    const ownerRevoke = await request(ctx.app)
      .delete(`/api/shares/${createPhotoShare.body.shareLink.id}`)
      .set('x-test-user-id', 'user_owner');
    expect(ownerRevoke.status).toBe(200);
    expect(ownerRevoke.body.shareLink.status).toBe('revoked');

    // Advance past album share expiry -> album link status becomes expired if it has expiresAt
    const expiringRes = await request(ctx.app)
      .post('/api/shares')
      .set('x-test-user-id', 'user_owner')
      .send({
        targetType: 'album',
        targetId: 'alb_owner',
        expiresAt: '2026-12-16T06:05:00.000Z',
      });
    expect(expiringRes.status).toBe(201);
    ctx.advanceMs(6 * 60 * 1000);
    const listAlbumsAfter = await request(ctx.app)
      .get('/api/shares?targetType=album&targetId=alb_owner')
      .set('x-test-user-id', 'user_owner');
    expect(
      listAlbumsAfter.body.shareLinks.find((l) => l.id === expiringRes.body.shareLink.id).status
    ).toBe('expired');
  });

  it('enforces public PIN lock, brute-force 429 rate limit, EXIF-stripped media proxy, download policy, and 410 expiry/revoke', async () => {
    const ctx = createTestContext();

    // 1. PIN-protected photo link with allowDownload: false
    const createPinRes = await request(ctx.app)
      .post('/api/shares')
      .set('x-test-user-id', 'user_owner')
      .send({
        targetType: 'photo',
        targetId: 'ph_owner',
        pin: '2468',
        allowDownload: false,
        stripExif: true,
      });
    const pinToken = createPinRes.body.shareLink.token;

    // Locked view leaks no photo metadata and blocks direct media access
    const lockedRes = await request(ctx.app).get(`/api/shares/public/${pinToken}`);
    expect(lockedRes.status).toBe(200);
    expect(publicShareResponseSchema.validate(lockedRes.body).error).toBeUndefined();
    expect(lockedRes.body.share).toMatchObject({
      requiresPin: true,
      unlocked: false,
      photo: null,
      album: null,
    });

    const lockedMedia = await request(ctx.app).get(
      `/api/shares/public/${pinToken}/photos/ph_owner/media`
    );
    expect(lockedMedia.status).toBe(403);
    expect(lockedMedia.body.error.code).toBe('PIN_REQUIRED');

    // 5 bad attempts trigger 401; 6th triggers 429 rate limit for same client
    const bruteAgent = request.agent(ctx.app);
    for (let i = 0; i < 5; i += 1) {
      const badPin = await bruteAgent
        .post(`/api/shares/public/${pinToken}/unlock`)
        .set('X-Forwarded-For', '203.0.113.10')
        .send({ pin: '0000' });
      expect(badPin.status).toBe(401);
    }
    const rateLimited = await bruteAgent
      .post(`/api/shares/public/${pinToken}/unlock`)
      .set('X-Forwarded-For', '203.0.113.10')
      .send({ pin: '2468' });
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.body.error.code).toBe('TOO_MANY_REQUESTS');

    // Separate recipient unlocks cleanly via HttpOnly cookie and streams EXIF-stripped inline image
    const guestAgent = request.agent(ctx.app);
    const unlockOk = await guestAgent
      .post(`/api/shares/public/${pinToken}/unlock`)
      .set('X-Forwarded-For', '198.51.100.7')
      .send({ pin: '2468' });
    expect(unlockOk.status).toBe(200);
    expect(unlockOk.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(unlockOk.body.share.unlocked).toBe(true);
    expect(unlockOk.body.share.photo.downloadPath).toBeNull();

    const inlineMedia = await guestAgent.get(
      `/api/shares/public/${pinToken}/photos/ph_owner/media`
    );
    expect(inlineMedia.status).toBe(200);
    expect(inlineMedia.headers['content-disposition']).toContain('inline;');
    expect(ctx.imageProcessor.prepareDownloadBuffer).toHaveBeenCalledWith(expect.any(Buffer), {
      stripExif: true,
    });

    // Download flag rejected when allowDownload is false; unrelated photo blocked 404
    const downloadDenied = await guestAgent.get(
      `/api/shares/public/${pinToken}/photos/ph_owner/media?download=true`
    );
    expect(downloadDenied.status).toBe(403);
    expect(downloadDenied.body.error.code).toBe('DOWNLOAD_DISABLED');

    const unrelatedPhoto = await guestAgent.get(
      `/api/shares/public/${pinToken}/photos/ph_other/media`
    );
    expect(unrelatedPhoto.status).toBe(404);

    // Revoking immediately blocks public view & media proxy with 410
    await request(ctx.app)
      .delete(`/api/shares/${createPinRes.body.shareLink.id}`)
      .set('x-test-user-id', 'user_owner');
    const afterRevoke = await guestAgent.get(`/api/shares/public/${pinToken}`);
    expect(afterRevoke.status).toBe(410);
    expect(afterRevoke.body.error.code).toBe('SHARE_LINK_REVOKED');

    // 2. Open expiring album link unlocks immediately & supports ?download=true
    const albumShareRes = await request(ctx.app)
      .post('/api/shares')
      .set('x-test-user-id', 'user_owner')
      .send({
        targetType: 'album',
        targetId: 'alb_owner',
        expiresAt: '2026-12-16T06:10:00.000Z',
        allowDownload: true,
        stripExif: true,
      });
    const albumToken = albumShareRes.body.shareLink.token;

    const publicAlbum = await request(ctx.app).get(`/api/shares/public/${albumToken}`);
    expect(publicAlbum.status).toBe(200);
    expect(publicAlbum.body.share.unlocked).toBe(true);
    expect(publicAlbum.body.share.album.photos).toHaveLength(1);
    expect(publicAlbum.body.share.album.photos[0].downloadPath).toContain('?download=true');

    const albumDownload = await request(ctx.app).get(
      `/api/shares/public/${albumToken}/photos/ph_owner/media?download=true`
    );
    expect(albumDownload.status).toBe(200);
    expect(albumDownload.headers['content-disposition']).toContain('attachment;');

    ctx.advanceMs(15 * 60 * 1000);
    const expiredPublic = await request(ctx.app).get(`/api/shares/public/${albumToken}`);
    expect(expiredPublic.status).toBe(410);
    expect(expiredPublic.body.error.code).toBe('SHARE_LINK_EXPIRED');
  });
});
