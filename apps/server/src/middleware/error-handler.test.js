import { presignBatchRequestSchema } from '@photostudio/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { createCloudinaryStorage } from '../services/storage/cloudinary-storage.js';
import { ensureLocalUser, requireClerkAuth } from './clerk-auth.js';
import { errorHandler, redactSensitiveText } from './error-handler.js';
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
      storageService: createCloudinaryStorage({}),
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
      storageService: createCloudinaryStorage({}),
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

  it('returns specific developer trigger diagnostics in development mode (PG, R2, Clerk, Joi, 404, runtime)', async () => {
    const pgAuthError = Object.assign(
      new Error('password authentication failed for user "postgres"'),
      { code: '28P01', severity: 'FATAL', routine: 'auth_failed' }
    );
    const pgAuthApp = createApp({
      nodeEnv: 'development',
      usersRepo: {
        async findById() {
          throw pgAuthError;
        },
        async ensureUser() {
          throw new Error('Should not run');
        },
      },
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_dev' }),
      canFetchClerkProfile: false,
    });

    const pgRes = await request(pgAuthApp).get('/api/auth/me');
    expect(pgRes.status).toBe(500);
    expect(pgRes.body.error.code).toBe('DB_AUTH_FAILED');
    expect(pgRes.body.error.message).toContain('PostgreSQL authentication failed (28P01)');
    expect(pgRes.body.error.debug).toMatchObject({
      environment: 'development',
      trigger: 'postgresql',
      method: 'GET',
      path: '/api/auth/me',
      errorCode: '28P01',
      database: { code: '28P01', severity: 'FATAL', routine: 'auth_failed' },
    });
    expect(pgRes.body.error.debug.hint).toContain('DATABASE_URL');
    expect(Array.isArray(pgRes.body.error.debug.stack)).toBe(true);

    // Missing migration table (42P01)
    const missingTableApp = createApp({
      nodeEnv: 'development',
      usersRepo: {
        async findById() {
          throw Object.assign(new Error('relation "users" does not exist'), {
            code: '42P01',
            severity: 'ERROR',
          });
        },
        async ensureUser() {
          return null;
        },
      },
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_dev' }),
      canFetchClerkProfile: false,
    });
    const tableRes = await request(missingTableApp).get('/api/auth/me');
    expect(tableRes.status).toBe(500);
    expect(tableRes.body.error.code).toBe('DB_RELATION_MISSING');
    expect(tableRes.body.error.debug.hint).toContain('db:migrate');

    // Cloudinary storage error
    const cldErr = Object.assign(new Error('Invalid signature'), {
      storageProvider: 'cloudinary',
    });
    const cldApp = createApp({
      nodeEnv: 'development',
      usersRepo: createReadyUsersRepo(),
      storageService: { assertConfigured: vi.fn() },
      photoService: {
        ...createSpyPhotoService(),
        listPhotos: vi.fn().mockRejectedValue(cldErr),
      },
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_dev' }),
      canFetchClerkProfile: false,
    });
    const cldRes = await request(cldApp).get('/api/photos');
    expect(cldRes.status).toBe(500);
    expect(cldRes.body.error.code).toBe('CLOUDINARY_STORAGE_ERROR');
    expect(cldRes.body.error.message).toContain('Invalid signature');
    expect(cldRes.body.error.debug.trigger).toBe('cloudinary_storage');

    // Joi query validation includes specific target + message
    const joiRes = await request(cldApp).get('/api/photos?limit=999');
    expect(joiRes.status).toBe(400);
    expect(joiRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(joiRes.body.error.message).toContain('Invalid request query:');
    expect(joiRes.body.error.debug.trigger).toBe('validation:query');

    // 404 includes route method + path
    const notFoundRes = await request(cldApp).get('/api/does-not-exist');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error.message).toBe('Route not found: GET /api/does-not-exist');
    expect(notFoundRes.body.error.debug.trigger).toBe('not_found');

    // Runtime exception with credentials gets redacted while preserving origin & message
    const secretErrApp = createApp({
      nodeEnv: 'development',
      usersRepo: {
        async findById() {
          throw new TypeError(
            'Cannot connect to postgres://admin:topsecret123@db.internal:5432/app with Bearer eyJabc123'
          );
        },
        async ensureUser() {
          return null;
        },
      },
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_dev' }),
      canFetchClerkProfile: false,
    });
    const runtimeRes = await request(secretErrApp).get('/api/auth/me');
    expect(runtimeRes.status).toBe(500);
    expect(runtimeRes.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(runtimeRes.body.error.message).toContain('TypeError:');
    expect(runtimeRes.body.error.message).not.toContain('topsecret123');
    expect(runtimeRes.body.error.message).not.toContain('eyJabc123');
    expect(runtimeRes.body.error.message).toContain('[REDACTED]');
    expect(runtimeRes.body.error.debug.trigger).toBe('unhandled_exception');
    expect(redactSensitiveText('sk_test_supersecretkey123')).toBe('[REDACTED_SECRET]');
  });

  it('returns only safe default errors with no debug/stack leaks in production mode', async () => {
    const pgAuthError = Object.assign(
      new Error('password authentication failed for user "postgres"'),
      { code: '28P01', severity: 'FATAL', detail: 'Secret DB detail' }
    );
    const prodApp = createApp({
      nodeEnv: 'production',
      usersRepo: {
        async findById() {
          throw pgAuthError;
        },
        async ensureUser() {
          return null;
        },
      },
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: 'user_prod' }),
      canFetchClerkProfile: false,
    });

    const dbRes = await request(prodApp).get('/api/auth/me');
    expect(dbRes.status).toBe(500);
    expect(dbRes.body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
    expect(dbRes.body.error.debug).toBeUndefined();

    const notFoundRes = await request(prodApp).get('/api/does-not-exist');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Resource not found',
      },
    });

    const unauthProdApp = createApp({
      nodeEnv: 'production',
      usersRepo: createReadyUsersRepo(),
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => {
        throw new Error('Internal Clerk secret detail');
      },
    });
    const unauthRes = await request(unauthProdApp).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required',
      },
    });
  });
});
