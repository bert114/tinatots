import request from 'supertest';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUOTA_BYTES,
  completePhotoResponseSchema,
  listPhotosResponseSchema,
  permanentDeletePhotoResponseSchema,
  presignBatchResponseSchema,
  restorePhotoResponseSchema,
} from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';
import { createApp } from '../../app.js';
import { createCloudinaryStorage } from '../../services/storage/cloudinary-storage.js';

function createMemoryTestEnv({ storageUsedBytes = 0 } = {}) {
  const users = new Map();
  const photos = new Map();
  const objects = new Map();

  const usersRepo = {
    async findById(id) {
      return users.get(id) ?? null;
    },
    async ensureUser({ id, email, username }) {
      const existing = users.get(id);
      if (existing) {
        return existing;
      }
      const created = {
        id,
        email: email ?? null,
        username: username ?? null,
        storage_used_bytes: String(storageUsedBytes),
        storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
        created_at: new Date('2026-11-17T04:00:00.000Z'),
        updated_at: new Date('2026-11-17T04:00:00.000Z'),
      };
      users.set(id, created);
      return created;
    },
  };

  const photosRepo = {
    async reservePendingBatch({ userId, items }) {
      const user = users.get(userId);
      const pendingBytes = [...photos.values()]
        .filter((p) => p.user_id === userId && p.status === 'pending')
        .reduce((sum, p) => sum + Number(p.size_bytes), 0);
      const batchBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);

      if (
        Number(user.storage_used_bytes) + pendingBytes + batchBytes >
        Number(user.storage_quota_bytes)
      ) {
        throw new HttpError(413, 'QUOTA_EXCEEDED', 'Upload exceeds your remaining 5 GB storage quota');
      }

      const now = new Date('2026-11-17T04:05:00.000Z');
      return items.map((item) => {
        const row = {
          id: item.id,
          user_id: userId,
          status: 'pending',
          original_key: item.originalKey,
          edited_key: null,
          thumbnail_key: null,
          filename: item.filename,
          mime_type: item.mimeType,
          size_bytes: item.sizeBytes,
          edited_bytes: 0,
          width: 0,
          height: 0,
          captured_at: item.capturedAt ? new Date(item.capturedAt) : null,
          is_trashed: false,
          trashed_at: null,
          created_at: now,
          updated_at: now,
        };
        photos.set(row.id, row);
        return row;
      });
    },

    async findByIdForUser({ photoId, userId }) {
      const row = photos.get(photoId);
      return row && row.user_id === userId ? row : null;
    },

    async completePendingPhoto({
      photoId,
      userId,
      actualSizeBytes,
      mimeType,
      thumbnailKey,
      width,
      height,
    }) {
      const photo = photos.get(photoId);
      if (!photo || photo.user_id !== userId) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }
      if (photo.status !== 'pending') {
        throw new HttpError(409, 'PHOTO_ALREADY_COMPLETED', 'Already completed');
      }

      const user = users.get(userId);
      const nextUsed = Number(user.storage_used_bytes) + actualSizeBytes;
      if (nextUsed > Number(user.storage_quota_bytes)) {
        throw new HttpError(413, 'QUOTA_EXCEEDED', 'Storage quota exceeded');
      }

      photo.status = 'ready';
      photo.size_bytes = actualSizeBytes;
      photo.mime_type = mimeType;
      photo.thumbnail_key = thumbnailKey;
      photo.width = width;
      photo.height = height;
      photo.updated_at = new Date('2026-11-17T04:06:00.000Z');

      user.storage_used_bytes = String(nextUsed);
      user.updated_at = new Date('2026-11-17T04:06:00.000Z');

      return { photo, user };
    },

    async listReadyByUser({ userId, limit, offset, trashed = false }) {
      const isTrashed = Boolean(trashed);
      const matching = [...photos.values()]
        .filter(
          (p) => p.user_id === userId && p.status === 'ready' && Boolean(p.is_trashed) === isTrashed
        )
        .reverse();
      return {
        photos: matching.slice(offset, offset + limit),
        total: matching.length,
      };
    },

    async softDeleteById({ photoId, userId }) {
      const photo = photos.get(photoId);
      if (!photo || photo.user_id !== userId || photo.status !== 'ready' || photo.is_trashed) {
        return null;
      }
      photo.is_trashed = true;
      photo.trashed_at = new Date('2026-11-17T04:07:00.000Z');
      return { id: photo.id, trashed_at: photo.trashed_at };
    },

    async restoreById({ photoId, userId }) {
      const photo = photos.get(photoId);
      if (!photo || photo.user_id !== userId || photo.status !== 'ready' || !photo.is_trashed) {
        return null;
      }
      photo.is_trashed = false;
      photo.trashed_at = null;
      photo.updated_at = new Date('2026-11-17T04:08:00.000Z');
      return { id: photo.id };
    },

    async permanentDeleteTrashedById({ photoId, userId }) {
      const photo = photos.get(photoId);
      if (!photo || photo.user_id !== userId || photo.status !== 'ready') {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }
      if (!photo.is_trashed) {
        throw new HttpError(
          409,
          'PHOTO_NOT_TRASHED',
          'Photo must be in Trash before permanent deletion'
        );
      }

      const reclaimedBytes = Number(photo.size_bytes) + Number(photo.edited_bytes ?? 0);
      photos.delete(photoId);

      const user = users.get(userId);
      const nextUsed = Math.max(0, Number(user.storage_used_bytes) - reclaimedBytes);
      user.storage_used_bytes = String(nextUsed);
      user.updated_at = new Date('2026-11-17T04:09:00.000Z');

      return { photo, user, reclaimedBytes };
    },

    async deletePendingById({ photoId, userId }) {
      const photo = photos.get(photoId);
      if (!photo || photo.user_id !== userId || photo.status !== 'pending') {
        return null;
      }
      photos.delete(photoId);
      return { id: photoId, original_key: photo.original_key };
    },
  };

  const storageService = {
    assertConfigured() {},
    async presignPut({ key }) {
      return {
        uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
        method: 'POST',
        headers: {},
        fields: {
          api_key: '123456',
          timestamp: '1763352000',
          public_id: key.replace(/\.[a-zA-Z0-9]+$/, ''),
          overwrite: 'true',
          signature: 'test_sig',
        },
        expiresAt: '2026-11-17T05:00:00.000Z',
      };
    },
    async presignGet({ key }) {
      return `https://res.cloudinary.com/demo/image/upload/${key}`;
    },
    async getObjectBuffer(key) {
      const buf = objects.get(key);
      if (!buf) {
        throw new HttpError(404, 'UPLOADED_OBJECT_NOT_FOUND', 'Not found in storage');
      }
      return buf;
    },
    async putObjectBuffer({ key, body }) {
      objects.set(key, body);
    },
    async deleteObjects(keys) {
      for (const key of keys) {
        objects.delete(key);
      }
    },
  };

  return { users, photos, objects, usersRepo, photosRepo, storageService };
}

describe('Photo API routes (/api/photos)', () => {
  it('rejects unauthenticated requests with 401 UNAUTHORIZED across photo routes', async () => {
    const env = createMemoryTestEnv();
    const app = createApp({
      usersRepo: env.usersRepo,
      photosRepo: env.photosRepo,
      storageService: env.storageService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: null }),
    });

    const responses = await Promise.all([
      request(app).get('/api/photos'),
      request(app).post('/api/photos/presign-batch').send({ files: [] }),
      request(app).post('/api/photos/photo_1/complete'),
      request(app).get('/api/photos/photo_1'),
      request(app).post('/api/photos/photo_1/restore'),
      request(app).delete('/api/photos/photo_1/permanent'),
      request(app).delete('/api/photos/photo_1'),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('completes presign -> R2 validation/thumbnail -> list -> detail -> soft delete while keeping quota', async () => {
    const env = createMemoryTestEnv();
    let currentUserId = 'user_alice';
    const app = createApp({
      usersRepo: env.usersRepo,
      photosRepo: env.photosRepo,
      storageService: env.storageService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: currentUserId, sessionClaims: {} }),
      canFetchClerkProfile: false,
    });

    const pngBuffer = await sharp({
      create: { width: 640, height: 480, channels: 3, background: { r: 255, g: 140, b: 60 } },
    })
      .png()
      .toBuffer();

    // 1. Presign batch
    const presignRes = await request(app)
      .post('/api/photos/presign-batch')
      .send({
        files: [{ filename: 'sunset.png', mimeType: 'image/png', sizeBytes: pngBuffer.length }],
      });

    expect(presignRes.status).toBe(201);
    expect(presignBatchResponseSchema.validate(presignRes.body).error).toBeUndefined();
    const item = presignRes.body.items[0];

    // 2. Simulate direct browser PUT to R2
    env.objects.set(item.objectKey, pngBuffer);

    // 3. Complete upload -> real sharp thumbnail + quota update
    const completeRes = await request(app).post(`/api/photos/${item.photoId}/complete`);
    expect(completeRes.status).toBe(200);
    expect(completePhotoResponseSchema.validate(completeRes.body).error).toBeUndefined();
    expect(completeRes.body.photo).toMatchObject({
      id: item.photoId,
      filename: 'sunset.png',
      width: 640,
      height: 480,
      sizeBytes: pngBuffer.length,
    });
    expect(completeRes.body.user.storageUsedBytes).toBe(pngBuffer.length);
    expect(env.objects.has(`thumbnails/user_alice/${item.photoId}.webp`)).toBe(true);

    // 4. List photos
    const listRes = await request(app).get('/api/photos');
    expect(listRes.status).toBe(200);
    expect(listPhotosResponseSchema.validate(listRes.body).error).toBeUndefined();
    expect(listRes.body.total).toBe(1);
    expect(listRes.body.photos[0].thumbnailUrl).toContain('thumbnails/user_alice');

    // 5. Ownership isolation check
    currentUserId = 'user_bob';
    const bobRes = await request(app).get(`/api/photos/${item.photoId}`);
    expect(bobRes.status).toBe(404);

    // 6. Soft delete by owner removes from active gallery while retaining storage_used_bytes
    currentUserId = 'user_alice';
    const delRes = await request(app).delete(`/api/photos/${item.photoId}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    const afterDeleteList = await request(app).get('/api/photos');
    expect(afterDeleteList.body.photos).toHaveLength(0);
    expect(Number(env.users.get('user_alice').storage_used_bytes)).toBe(pngBuffer.length);
  });

  it('cleans up invalid magic-byte uploads on /complete and enforces pending 5GB quota', async () => {
    const env = createMemoryTestEnv({ storageUsedBytes: DEFAULT_QUOTA_BYTES - 1024 });
    const app = createApp({
      usersRepo: env.usersRepo,
      photosRepo: env.photosRepo,
      storageService: env.storageService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_quota', sessionClaims: {} }),
      canFetchClerkProfile: false,
    });

    // Presign a 600-byte upload (leaving 424 bytes remaining)
    const first = await request(app)
      .post('/api/photos/presign-batch')
      .send({ files: [{ filename: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: 600 }] });
    expect(first.status).toBe(201);

    // Concurrent second batch for 500 bytes exceeds remaining quota because 600 bytes are pending
    const second = await request(app)
      .post('/api/photos/presign-batch')
      .send({ files: [{ filename: 'b.jpg', mimeType: 'image/jpeg', sizeBytes: 500 }] });
    expect(second.status).toBe(413);
    expect(second.body.error.code).toBe('QUOTA_EXCEEDED');

    // Spoof non-image bytes to R2 and call /complete -> rejects with 415 and removes pending row + object
    const item = first.body.items[0];
    env.objects.set(item.objectKey, Buffer.from('not-a-real-jpeg-file'));

    const completeBad = await request(app).post(`/api/photos/${item.photoId}/complete`);
    expect(completeBad.status).toBe(415);
    expect(env.objects.has(item.objectKey)).toBe(false);
    expect(env.photos.has(item.photoId)).toBe(false);
  });

  it('returns 503 STORAGE_NOT_CONFIGURED cleanly when Cloudinary env keys are unset', async () => {
    const env = createMemoryTestEnv();
    const app = createApp({
      usersRepo: env.usersRepo,
      photosRepo: env.photosRepo,
      storageService: createCloudinaryStorage({}),
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_nor2', sessionClaims: {} }),
      canFetchClerkProfile: false,
    });

    const res = await request(app)
      .post('/api/photos/presign-batch')
      .send({ files: [{ filename: 'test.png', mimeType: 'image/png', sizeBytes: 100 }] });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('STORAGE_NOT_CONFIGURED');

    const permRes = await request(app).delete('/api/photos/photo_1/permanent');
    expect(permRes.status).toBe(503);
    expect(permRes.body.error.code).toBe('STORAGE_NOT_CONFIGURED');
  });

  it('lists Trash, enforces ownership, restores photos, and reclaims R2 + quota on permanent delete', async () => {
    const env = createMemoryTestEnv();
    let currentUserId = 'user_alice';
    const app = createApp({
      usersRepo: env.usersRepo,
      photosRepo: env.photosRepo,
      storageService: env.storageService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: currentUserId, sessionClaims: {} }),
      canFetchClerkProfile: false,
    });

    const pngBuffer = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 40, g: 120, b: 220 } },
    })
      .png()
      .toBuffer();

    const presignRes = await request(app)
      .post('/api/photos/presign-batch')
      .send({
        files: [{ filename: 'lake.png', mimeType: 'image/png', sizeBytes: pngBuffer.length }],
      });
    const item = presignRes.body.items[0];
    env.objects.set(item.objectKey, pngBuffer);
    await request(app).post(`/api/photos/${item.photoId}/complete`);

    // Cannot permanently delete an active (non-trashed) photo
    const activePermRes = await request(app).delete(`/api/photos/${item.photoId}/permanent`);
    expect(activePermRes.status).toBe(409);
    expect(activePermRes.body.error.code).toBe('PHOTO_NOT_TRASHED');
    expect(env.objects.has(item.objectKey)).toBe(true);

    // Move to Trash
    const trashRes = await request(app).delete(`/api/photos/${item.photoId}`);
    expect(trashRes.status).toBe(200);

    // Active library is empty, Trash lists the photo with trashedAt
    const activeList = await request(app).get('/api/photos');
    expect(activeList.body.total).toBe(0);

    const trashList = await request(app).get('/api/photos?trashed=true');
    expect(trashList.status).toBe(200);
    expect(listPhotosResponseSchema.validate(trashList.body).error).toBeUndefined();
    expect(trashList.body.total).toBe(1);
    expect(trashList.body.photos[0]).toMatchObject({
      id: item.photoId,
      isTrashed: true,
    });
    expect(trashList.body.photos[0].trashedAt).toBeTruthy();

    // Cross-user isolation on restore and permanent delete
    currentUserId = 'user_bob';
    await env.usersRepo.ensureUser({ id: 'user_bob', email: 'bob@example.com', username: 'bob' });
    expect((await request(app).post(`/api/photos/${item.photoId}/restore`)).status).toBe(404);
    expect((await request(app).delete(`/api/photos/${item.photoId}/permanent`)).status).toBe(404);

    // Restore back to Library (quota stays unchanged)
    currentUserId = 'user_alice';
    const restoreRes = await request(app).post(`/api/photos/${item.photoId}/restore`);
    expect(restoreRes.status).toBe(200);
    expect(restorePhotoResponseSchema.validate(restoreRes.body).error).toBeUndefined();
    expect(restoreRes.body).toEqual({ restored: true, id: item.photoId });

    expect((await request(app).get('/api/photos')).body.total).toBe(1);
    expect((await request(app).get('/api/photos?trashed=true')).body.total).toBe(0);
    expect(Number(env.users.get('user_alice').storage_used_bytes)).toBe(pngBuffer.length);

    // Trash again + simulate edited object key/bytes, then permanently delete -> R2 + quota reclaimed
    await request(app).delete(`/api/photos/${item.photoId}`);
    const row = env.photos.get(item.photoId);
    row.edited_key = `edited/user_alice/${item.photoId}.webp`;
    row.edited_bytes = 500;
    env.objects.set(row.edited_key, Buffer.alloc(500));
    env.users.get('user_alice').storage_used_bytes = String(pngBuffer.length + 500);

    const permDeleteRes = await request(app).delete(`/api/photos/${item.photoId}/permanent`);
    expect(permDeleteRes.status).toBe(200);
    expect(
      permanentDeletePhotoResponseSchema.validate(permDeleteRes.body).error
    ).toBeUndefined();
    expect(permDeleteRes.body.deleted).toBe(true);
    expect(permDeleteRes.body.reclaimedBytes).toBe(pngBuffer.length + 500);
    expect(permDeleteRes.body.user.storageUsedBytes).toBe(0);

    expect(env.objects.has(item.objectKey)).toBe(false);
    expect(env.objects.has(`thumbnails/user_alice/${item.photoId}.webp`)).toBe(false);
    expect(env.objects.has(`edited/user_alice/${item.photoId}.webp`)).toBe(false);
    expect(env.photos.has(item.photoId)).toBe(false);
    expect((await request(app).get('/api/photos?trashed=true')).body.total).toBe(0);
  });
});
