import request from 'supertest';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUOTA_BYTES,
  completePhotoResponseSchema,
  editorStateResponseSchema,
  listPhotosResponseSchema,
  permanentDeletePhotoResponseSchema,
  photoDetailResponseSchema,
  presignBatchResponseSchema,
  restorePhotoResponseSchema,
  savePhotoVersionResponseSchema,
} from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';
import { createApp } from '../../app.js';
import { createCloudinaryStorage } from '../../services/storage/cloudinary-storage.js';

function createMemoryTestEnv({ storageUsedBytes = 0 } = {}) {
  const users = new Map();
  const photos = new Map();
  const editProjects = new Map();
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
          caption: null,
          tags: [],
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

    async listReadyByUser({
      userId,
      limit,
      offset,
      trashed = false,
      q,
      dateMode = 'uploaded',
      from,
      to,
      format,
      sizeBucket,
      orientation,
    }) {
      const isTrashed = Boolean(trashed);
      const needle = q ? q.toLowerCase() : null;
      const fromMs = from ? new Date(from).getTime() : null;
      const toMs = to ? new Date(to).getTime() : null;

      const matching = [...photos.values()]
        .filter((p) => {
          if (p.user_id !== userId || p.status !== 'ready' || Boolean(p.is_trashed) !== isTrashed) {
            return false;
          }
          if (needle) {
            const inName = p.filename.toLowerCase().includes(needle);
            const inCaption = (p.caption ?? '').toLowerCase().includes(needle);
            const inTags = (p.tags ?? []).some((t) => t.toLowerCase().includes(needle));
            if (!inName && !inCaption && !inTags) {
              return false;
            }
          }
          const axisDate =
            dateMode === 'captured' ? (p.captured_at ?? p.created_at) : p.created_at;
          const axisMs = new Date(axisDate).getTime();
          if (fromMs !== null && axisMs < fromMs) {
            return false;
          }
          if (toMs !== null && axisMs > toMs) {
            return false;
          }
          if (format === 'heic') {
            if (p.mime_type !== 'image/heic' && p.mime_type !== 'image/heif') {
              return false;
            }
          } else if (format && p.mime_type !== `image/${format}`) {
            return false;
          }
          if (sizeBucket === 'lt_100kb' && !(p.size_bytes < 102400)) {
            return false;
          }
          if (sizeBucket === '100kb_1mb' && !(p.size_bytes >= 102400 && p.size_bytes <= 1048576)) {
            return false;
          }
          if (sizeBucket === 'gt_1mb' && !(p.size_bytes > 1048576)) {
            return false;
          }
          if (orientation === 'landscape' && !(p.width > p.height)) {
            return false;
          }
          if (orientation === 'portrait' && !(p.height > p.width)) {
            return false;
          }
          if (orientation === 'square' && !(p.width === p.height && p.width > 0)) {
            return false;
          }
          return true;
        })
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

    async updateMetadataById({ photoId, userId, patch }) {
      const photo = photos.get(photoId);
      if (!photo || photo.user_id !== userId || photo.status !== 'ready' || photo.is_trashed) {
        return null;
      }
      if (patch.filename !== undefined) {
        photo.filename = patch.filename;
      }
      if (patch.caption !== undefined) {
        photo.caption = patch.caption ? patch.caption : null;
      }
      if (patch.tags !== undefined) {
        photo.tags = [...patch.tags];
      }
      if (patch.capturedAt !== undefined) {
        photo.captured_at = patch.capturedAt ? new Date(patch.capturedAt) : null;
      }
      photo.updated_at = new Date('2026-11-17T04:10:00.000Z');
      return photo;
    },

    async findEditProjectByPhotoId({ photoId }) {
      return editProjects.get(photoId) ?? null;
    },

    async upsertEditProject({ photoId, adjustments, layers }) {
      const existing = editProjects.get(photoId);
      const row = {
        id: existing?.id ?? `edit_${photoId}`,
        photo_id: photoId,
        adjustments_json: adjustments,
        layers_json: layers,
        updated_at: new Date('2026-11-26T05:00:00.000Z'),
      };
      editProjects.set(photoId, row);
      return row;
    },

    async applyOverwriteVersion({ photoId, userId, editedKey, newEditedBytes, width, height }) {
      const photo = photos.get(photoId);
      if (!photo || photo.user_id !== userId || photo.status !== 'ready' || photo.is_trashed) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }
      const user = users.get(userId);
      const delta = Number(newEditedBytes) - Number(photo.edited_bytes ?? 0);
      if (delta > 0 && Number(user.storage_used_bytes) + delta > Number(user.storage_quota_bytes)) {
        throw new HttpError(413, 'QUOTA_EXCEEDED', 'Storage quota exceeded');
      }
      const previousEditedKey = photo.edited_key;
      photo.edited_key = editedKey;
      photo.edited_bytes = newEditedBytes;
      photo.width = width;
      photo.height = height;
      photo.updated_at = new Date('2026-11-26T05:10:00.000Z');
      user.storage_used_bytes = String(Math.max(0, Number(user.storage_used_bytes) + delta));
      return { photo, user, previousEditedKey };
    },

    async revertToOriginalById({ photoId, userId }) {
      const photo = photos.get(photoId);
      if (!photo || photo.user_id !== userId || photo.status !== 'ready' || photo.is_trashed) {
        throw new HttpError(404, 'NOT_FOUND', 'Photo not found');
      }
      const user = users.get(userId);
      const reclaimedBytes = Number(photo.edited_bytes ?? 0);
      const previousEditedKey = photo.edited_key;
      photo.edited_key = null;
      photo.edited_bytes = 0;
      photo.updated_at = new Date('2026-11-26T05:12:00.000Z');
      user.storage_used_bytes = String(Math.max(0, Number(user.storage_used_bytes) - reclaimedBytes));
      return { photo, user, previousEditedKey, reclaimedBytes };
    },

    async createReadyCopyPhoto({
      id,
      userId,
      filename,
      mimeType,
      sizeBytes,
      width,
      height,
      originalKey,
      thumbnailKey,
      capturedAt = null,
    }) {
      const user = users.get(userId);
      if (Number(user.storage_used_bytes) + sizeBytes > Number(user.storage_quota_bytes)) {
        throw new HttpError(413, 'QUOTA_EXCEEDED', 'Storage quota exceeded');
      }
      const now = new Date('2026-11-26T05:15:00.000Z');
      const photo = {
        id,
        user_id: userId,
        status: 'ready',
        original_key: originalKey,
        edited_key: null,
        thumbnail_key: thumbnailKey,
        filename,
        mime_type: mimeType,
        size_bytes: sizeBytes,
        edited_bytes: 0,
        width,
        height,
        captured_at: capturedAt,
        caption: null,
        tags: [],
        is_trashed: false,
        trashed_at: null,
        created_at: now,
        updated_at: now,
      };
      photos.set(id, photo);
      user.storage_used_bytes = String(Number(user.storage_used_bytes) + sizeBytes);
      return { photo, user };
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
      request(app).get('/api/photos/photo_1/download'),
      request(app).get('/api/photos/photo_1/editor'),
      request(app).put('/api/photos/photo_1/editor').send({ adjustments: {}, layers: [] }),
      request(app).post('/api/photos/photo_1/save-version').send({ mode: 'revert' }),
      request(app).patch('/api/photos/photo_1').send({ filename: 'x.png' }),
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

  it('updates photo metadata (filename, caption, tags, capturedAt), enforces ownership, and rejects trashed photos', async () => {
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
      create: { width: 400, height: 300, channels: 3, background: { r: 20, g: 160, b: 120 } },
    })
      .png()
      .toBuffer();

    const presignRes = await request(app)
      .post('/api/photos/presign-batch')
      .send({
        files: [{ filename: 'orig.png', mimeType: 'image/png', sizeBytes: pngBuffer.length }],
      });
    const item = presignRes.body.items[0];
    env.objects.set(item.objectKey, pngBuffer);
    await request(app).post(`/api/photos/${item.photoId}/complete`);

    const patchRes = await request(app)
      .patch(`/api/photos/${item.photoId}`)
      .send({
        filename: '  palawan-lagoon.png  ',
        caption: '  Clear turquoise water  ',
        tags: ['travel', 'palawan'],
        capturedAt: '2026-11-16T08:00:00.000Z',
      });

    expect(patchRes.status).toBe(200);
    expect(photoDetailResponseSchema.validate(patchRes.body).error).toBeUndefined();
    expect(patchRes.body.photo).toMatchObject({
      id: item.photoId,
      filename: 'palawan-lagoon.png',
      caption: 'Clear turquoise water',
      tags: ['travel', 'palawan'],
      capturedAt: '2026-11-16T08:00:00.000Z',
    });

    const getRes = await request(app).get(`/api/photos/${item.photoId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.photo.filename).toBe('palawan-lagoon.png');
    expect(getRes.body.photo.caption).toBe('Clear turquoise water');

    // Cross-user isolation
    currentUserId = 'user_bob';
    await env.usersRepo.ensureUser({ id: 'user_bob', email: 'bob@example.com', username: 'bob' });
    const bobPatch = await request(app)
      .patch(`/api/photos/${item.photoId}`)
      .send({ filename: 'hijack.png' });
    expect(bobPatch.status).toBe(404);

    // Trashed photo cannot be edited
    currentUserId = 'user_alice';
    await request(app).delete(`/api/photos/${item.photoId}`);
    const trashedPatch = await request(app)
      .patch(`/api/photos/${item.photoId}`)
      .send({ caption: 'Should fail' });
    expect(trashedPatch.status).toBe(404);
  });

  it('filters GET /api/photos by keyword (filename/caption/tags), format, sizeBucket, orientation, and captured date range', async () => {
    const env = createMemoryTestEnv();
    const app = createApp({
      usersRepo: env.usersRepo,
      photosRepo: env.photosRepo,
      storageService: env.storageService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_search', sessionClaims: {} }),
      canFetchClerkProfile: false,
    });

    await env.usersRepo.ensureUser({
      id: 'user_search',
      email: 'search@example.com',
      username: 'search',
    });

    const now = new Date('2026-11-20T12:00:00.000Z');
    env.photos.set('photo_land_png', {
      id: 'photo_land_png',
      user_id: 'user_search',
      status: 'ready',
      original_key: 'originals/user_search/photo_land_png.png',
      edited_key: null,
      thumbnail_key: 'thumbnails/user_search/photo_land_png.webp',
      filename: 'boracay-sunset.png',
      mime_type: 'image/png',
      size_bytes: 500_000,
      edited_bytes: 0,
      width: 1920,
      height: 1080,
      captured_at: new Date('2026-11-10T10:00:00.000Z'),
      caption: 'Golden sky',
      tags: ['vacation', 'beach'],
      is_trashed: false,
      trashed_at: null,
      created_at: now,
      updated_at: now,
    });
    env.photos.set('photo_port_jpg', {
      id: 'photo_port_jpg',
      user_id: 'user_search',
      status: 'ready',
      original_key: 'originals/user_search/photo_port_jpg.jpg',
      edited_key: null,
      thumbnail_key: 'thumbnails/user_search/photo_port_jpg.webp',
      filename: 'id-portrait.jpg',
      mime_type: 'image/jpeg',
      size_bytes: 60_000,
      edited_bytes: 0,
      width: 600,
      height: 900,
      captured_at: new Date('2026-10-05T08:00:00.000Z'),
      caption: 'School ID photo',
      tags: ['document'],
      is_trashed: false,
      trashed_at: null,
      created_at: now,
      updated_at: now,
    });
    env.photos.set('photo_sq_webp', {
      id: 'photo_sq_webp',
      user_id: 'user_search',
      status: 'ready',
      original_key: 'originals/user_search/photo_sq_webp.webp',
      edited_key: null,
      thumbnail_key: 'thumbnails/user_search/photo_sq_webp.webp',
      filename: 'avatar.webp',
      mime_type: 'image/webp',
      size_bytes: 2_000_000,
      edited_bytes: 0,
      width: 1080,
      height: 1080,
      captured_at: new Date('2026-11-18T12:00:00.000Z'),
      caption: 'Profile picture',
      tags: ['vacation'],
      is_trashed: false,
      trashed_at: null,
      created_at: now,
      updated_at: now,
    });

    // Keyword match across caption / tags
    const tagRes = await request(app).get('/api/photos?q=vacation');
    expect(tagRes.status).toBe(200);
    expect(tagRes.body.photos.map((p) => p.id)).toEqual(['photo_sq_webp', 'photo_land_png']);

    const captionRes = await request(app).get('/api/photos?q=School%20ID');
    expect(captionRes.body.photos.map((p) => p.id)).toEqual(['photo_port_jpg']);

    // Format + sizeBucket + orientation
    const pngRes = await request(app).get(
      '/api/photos?format=png&sizeBucket=100kb_1mb&orientation=landscape'
    );
    expect(pngRes.body.photos.map((p) => p.id)).toEqual(['photo_land_png']);

    const smallPortraitRes = await request(app).get(
      '/api/photos?format=jpeg&sizeBucket=lt_100kb&orientation=portrait'
    );
    expect(smallPortraitRes.body.photos.map((p) => p.id)).toEqual(['photo_port_jpg']);

    const largeSquareRes = await request(app).get(
      '/api/photos?format=webp&sizeBucket=gt_1mb&orientation=square'
    );
    expect(largeSquareRes.body.photos.map((p) => p.id)).toEqual(['photo_sq_webp']);

    // Captured date range
    const dateRes = await request(app).get(
      '/api/photos?dateMode=captured&from=2026-11-01T00:00:00.000Z&to=2026-11-12T23:59:59.999Z'
    );
    expect(dateRes.body.photos.map((p) => p.id)).toEqual(['photo_land_png']);
  });

  it('loads empty editor project, upserts non-destructive adjustments and layers, and enforces ownership/trash rules', async () => {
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
      create: { width: 400, height: 300, channels: 3, background: { r: 90, g: 120, b: 200 } },
    })
      .png()
      .toBuffer();

    const presignRes = await request(app)
      .post('/api/photos/presign-batch')
      .send({
        files: [{ filename: 'studio.png', mimeType: 'image/png', sizeBytes: pngBuffer.length }],
      });
    const item = presignRes.body.items[0];
    env.objects.set(item.objectKey, pngBuffer);
    await request(app).post(`/api/photos/${item.photoId}/complete`);

    const initialRes = await request(app).get(`/api/photos/${item.photoId}/editor`);
    expect(initialRes.status).toBe(200);
    expect(editorStateResponseSchema.validate(initialRes.body).error).toBeUndefined();
    expect(initialRes.body.project).toBeNull();

    const saveRes = await request(app)
      .put(`/api/photos/${item.photoId}/editor`)
      .send({
        adjustments: {
          brightness: 25,
          contrast: 10,
          rotation: 90,
          flipH: true,
          aspectPreset: '1:1',
        },
        layers: [
          { id: 'layer_txt', type: 'text', text: 'Holiday!', color: '#ffffff' },
          { id: 'layer_emj', type: 'emoji', emoji: '🎉', scale: 1.5 },
        ],
      });

    expect(saveRes.status).toBe(200);
    expect(editorStateResponseSchema.validate(saveRes.body).error).toBeUndefined();
    expect(saveRes.body.project.adjustments).toMatchObject({
      brightness: 25,
      contrast: 10,
      rotation: 90,
      flipH: true,
      aspectPreset: '1:1',
    });
    expect(saveRes.body.project.layers).toHaveLength(2);

    const reloadRes = await request(app).get(`/api/photos/${item.photoId}/editor`);
    expect(reloadRes.status).toBe(200);
    expect(reloadRes.body.project.layers[1].emoji).toBe('🎉');

    // Cross-user isolation
    currentUserId = 'user_bob';
    await env.usersRepo.ensureUser({ id: 'user_bob', email: 'bob@example.com', username: 'bob' });
    expect((await request(app).get(`/api/photos/${item.photoId}/editor`)).status).toBe(404);
    expect(
      (
        await request(app)
          .put(`/api/photos/${item.photoId}/editor`)
          .send({ adjustments: {}, layers: [] })
      ).status
    ).toBe(404);

    // Trashed photo cannot be edited
    currentUserId = 'user_alice';
    await request(app).delete(`/api/photos/${item.photoId}`);
    expect((await request(app).get(`/api/photos/${item.photoId}/editor`)).status).toBe(404);
  });

  it('renders resized Target-KB versions in overwrite (with delta quota), revert (reclaiming editedBytes), and copy modes', async () => {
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
      create: { width: 1000, height: 800, channels: 3, background: { r: 210, g: 100, b: 50 } },
      noise: { type: 'gaussian', mean: 120, sigma: 35 },
    })
      .png()
      .toBuffer();

    const presignRes = await request(app)
      .post('/api/photos/presign-batch')
      .send({
        files: [{ filename: 'portal.png', mimeType: 'image/png', sizeBytes: pngBuffer.length }],
      });
    const item = presignRes.body.items[0];
    env.objects.set(item.objectKey, pngBuffer);
    await request(app).post(`/api/photos/${item.photoId}/complete`);

    // 1. Overwrite with resize + targetKb <= 25 KB
    const ow1 = await request(app)
      .post(`/api/photos/${item.photoId}/save-version`)
      .send({
        mode: 'overwrite',
        format: 'image/jpeg',
        targetKb: 25,
        width: 600,
        height: 480,
      });
    expect(ow1.status).toBe(200);
    expect(savePhotoVersionResponseSchema.validate(ow1.body).error).toBeUndefined();
    const firstEditedBytes = ow1.body.photo.editedBytes;
    expect(firstEditedBytes).toBeGreaterThan(0);
    expect(firstEditedBytes).toBeLessThanOrEqual(25 * 1024);
    expect(ow1.body.user.storageUsedBytes).toBe(pngBuffer.length + firstEditedBytes);
    expect(ow1.body.photo.viewUrl).toContain(`edited/user_alice/${item.photoId}.jpg`);

    // 2. Second Overwrite (smaller targetKb <= 10 KB) adjusts storage by delta only
    const ow2 = await request(app)
      .post(`/api/photos/${item.photoId}/save-version`)
      .send({
        mode: 'overwrite',
        format: 'image/webp',
        targetKb: 10,
        width: 400,
        height: 320,
      });
    expect(ow2.status).toBe(200);
    const secondEditedBytes = ow2.body.photo.editedBytes;
    expect(secondEditedBytes).toBeLessThanOrEqual(10 * 1024);
    expect(ow2.body.user.storageUsedBytes).toBe(pngBuffer.length + secondEditedBytes);

    // 3. Save as Copy creates a new photo and adds copy bytes to quota
    const copyRes = await request(app)
      .post(`/api/photos/${item.photoId}/save-version`)
      .send({
        mode: 'copy',
        format: 'image/webp',
        targetKb: 15,
        width: 500,
        height: 400,
      });
    expect(copyRes.status).toBe(200);
    expect(copyRes.body.photo.id).not.toBe(item.photoId);
    expect(copyRes.body.photo.filename).toBe('portal-copy.webp');
    const copyBytes = copyRes.body.photo.sizeBytes;
    expect(copyRes.body.user.storageUsedBytes).toBe(
      pngBuffer.length + secondEditedBytes + copyBytes
    );

    // 4. Revert original photo reclaims secondEditedBytes
    const revertRes = await request(app)
      .post(`/api/photos/${item.photoId}/save-version`)
      .send({ mode: 'revert' });
    expect(revertRes.status).toBe(200);
    expect(revertRes.body.photo.editedBytes).toBe(0);
    expect(revertRes.body.user.storageUsedBytes).toBe(pngBuffer.length + copyBytes);

    // 5. Cross-user isolation
    currentUserId = 'user_bob';
    await env.usersRepo.ensureUser({ id: 'user_bob', email: 'bob@example.com', username: 'bob' });
    expect(
      (
        await request(app)
          .post(`/api/photos/${item.photoId}/save-version`)
          .send({ mode: 'revert' })
      ).status
    ).toBe(404);
  });

  it('downloads original or edited photo with EXIF GPS stripped by default and enforces ownership/trash isolation', async () => {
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

    const jpegWithExif = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 60, g: 140, b: 220 } },
    })
      .withMetadata({
        exif: {
          IFD0: { Make: 'Canon' },
          IFD3: { GPSLatitudeRef: 'N' },
        },
      })
      .jpeg()
      .toBuffer();

    const presignRes = await request(app)
      .post('/api/photos/presign-batch')
      .send({
        files: [{ filename: 'trip.jpg', mimeType: 'image/jpeg', sizeBytes: jpegWithExif.length }],
      });
    const item = presignRes.body.items[0];
    env.objects.set(item.objectKey, jpegWithExif);
    await request(app).post(`/api/photos/${item.photoId}/complete`);

    // 1. Default download strips EXIF/GPS metadata and sets attachment header
    const strippedRes = await request(app)
      .get(`/api/photos/${item.photoId}/download`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(strippedRes.status).toBe(200);
    expect(strippedRes.headers['content-type']).toBe('image/jpeg');
    expect(strippedRes.headers['content-disposition']).toBe('attachment; filename="trip.jpg"');
    const strippedMeta = await sharp(strippedRes.body).metadata();
    expect(strippedMeta.exif).toBeUndefined();

    // 2. stripExif=false returns exact original bytes with EXIF preserved
    const rawRes = await request(app)
      .get(`/api/photos/${item.photoId}/download?version=original&stripExif=false`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(rawRes.status).toBe(200);
    expect(rawRes.body.equals(jpegWithExif)).toBe(true);

    // 3. Cross-user isolation
    currentUserId = 'user_bob';
    await env.usersRepo.ensureUser({ id: 'user_bob', email: 'bob@example.com', username: 'bob' });
    expect((await request(app).get(`/api/photos/${item.photoId}/download`)).status).toBe(404);

    // 4. Trashed photo cannot be downloaded
    currentUserId = 'user_alice';
    await request(app).delete(`/api/photos/${item.photoId}`);
    expect((await request(app).get(`/api/photos/${item.photoId}/download`)).status).toBe(404);
  });
});
