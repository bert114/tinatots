import { presignBatchRequestSchema } from '@photostudio/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { createR2Storage } from '../services/storage/r2-storage.js';
import { ensureLocalUser, requireClerkAuth } from './clerk-auth.js';
import { errorHandler } from './error-handler.js';
import { requireStorageConfigured } from './storage-guard.js';
import { validateBody } from './validate.js';

function createReadyUsersRepo() {
  return {
    async findById(id) {
      return {
        id,
        email: null,
        username: null,
        storage_used_bytes: '0',
        storage_quota_bytes: '5368709120',
        created_at: new Date(),
        updated_at: new Date(),
      };
    },
    async ensureUser({ id }) {
      return {
        id,
        email: null,
        username: null,
        storage_used_bytes: '0',
        storage_quota_bytes: '5368709120',
        created_at: new Date(),
        updated_at: new Date(),
      };
    },
  };
}

function createSpyPhotoService() {
  return {
    presignBatch: vi.fn(),
    completeUpload: vi.fn(),
    listPhotos: vi.fn(),
    getPhotoById: vi.fn(),
    softDeletePhoto: vi.fn(),
  };
}

describe('Server middleware short-circuiting & global error handler', () => {
  it('stops at middleware before reaching controller when auth, storage, or validation fails', async () => {
    const controllerSpy = vi.fn((_req, res) => res.status(200).json({ ok: true }));
    const miniApp = express();
    miniApp.use(express.json());
    miniApp.locals.deps = {
      getAuthFn: () => ({ userId: 'user_1' }),
      usersRepo: createReadyUsersRepo(),
      canFetchClerkProfile: false,
      storageService: createR2Storage({}),
    };

    miniApp.post(
      '/test',
      requireClerkAuth,
      ensureLocalUser,
      requireStorageConfigured,
      validateBody(presignBatchRequestSchema),
      controllerSpy
    );
    miniApp.use(errorHandler);

    const res = await request(miniApp).post('/test').send({ files: [] });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('STORAGE_NOT_CONFIGURED');
    expect(controllerSpy).not.toHaveBeenCalled();
  });

  it('normalizes malformed JSON SyntaxError in global error handler before service execution', async () => {
    const photoService = createSpyPhotoService();
    const app = createApp({
      usersRepo: createReadyUsersRepo(),
      photoService,
      storageService: { assertConfigured: vi.fn() },
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_1' }),
      canFetchClerkProfile: false,
    });

    const res = await request(app)
      .post('/api/photos/presign-batch')
      .set('Content-Type', 'application/json')
      .send('{"files": [broken json');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
    expect(photoService.presignBatch).not.toHaveBeenCalled();
  });

  it('short-circuits on requireClerkAuth and ensureLocalUser errors', async () => {
    const photoService = createSpyPhotoService();
    const unauthApp = createApp({
      usersRepo: createReadyUsersRepo(),
      photoService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: null }),
    });

    const unauthRes = await request(unauthApp).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error.code).toBe('UNAUTHORIZED');

    const dbErrorApp = createApp({
      usersRepo: {
        async findById() {
          throw new Error('DB connection lost in middleware');
        },
        async ensureUser() {
          throw new Error('Should not execute');
        },
      },
      photoService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_1' }),
      canFetchClerkProfile: false,
    });

    const dbErrRes = await request(dbErrorApp).get('/api/photos');
    expect(dbErrRes.status).toBe(500);
    expect(dbErrRes.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(photoService.listPhotos).not.toHaveBeenCalled();
  });

  it('short-circuits on requireStorageConfigured and Joi validation middlewares before service execution', async () => {
    const photoService = createSpyPhotoService();
    const missingStorageApp = createApp({
      usersRepo: createReadyUsersRepo(),
      storageService: createR2Storage({}),
      photoService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_1' }),
      canFetchClerkProfile: false,
    });

    const missingStorageRes = await request(missingStorageApp).get('/api/photos');
    expect(missingStorageRes.status).toBe(503);
    expect(missingStorageRes.body.error.code).toBe('STORAGE_NOT_CONFIGURED');
    expect(photoService.listPhotos).not.toHaveBeenCalled();

    const validStorageApp = createApp({
      usersRepo: createReadyUsersRepo(),
      storageService: { assertConfigured: vi.fn() },
      photoService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_1' }),
      canFetchClerkProfile: false,
    });

    const badBody = await request(validStorageApp)
      .post('/api/photos/presign-batch')
      .send({ files: [] });
    expect(badBody.status).toBe(400);
    expect(badBody.body.error.code).toBe('VALIDATION_ERROR');
    expect(photoService.presignBatch).not.toHaveBeenCalled();

    const badParams = await request(validStorageApp).delete('/api/photos/bad$id!');
    expect(badParams.status).toBe(400);
    expect(badParams.body.error.code).toBe('VALIDATION_ERROR');
    expect(photoService.softDeletePhoto).not.toHaveBeenCalled();

    const badQuery = await request(validStorageApp).get('/api/photos?limit=999');
    expect(badQuery.status).toBe(400);
    expect(badQuery.body.error.code).toBe('VALIDATION_ERROR');
    expect(photoService.listPhotos).not.toHaveBeenCalled();
  });
});
