import { healthResponseSchema } from '@photostudio/shared';
import axios, { AxiosError } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  createApiClient,
  resolveApiBaseUrl,
  uploadExternal,
} from './api-client';
import { createPhotoStudioApi } from './api';

function okResponse(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

describe('centralized Axios apiClient', () => {
  it('normalizes baseURL trailing slashes and attaches Clerk Bearer token unless auth=false', async () => {
    expect(resolveApiBaseUrl('http://localhost:4000/api///')).toBe('http://localhost:4000/api');
    expect(resolveApiBaseUrl('https://tinatots.onrender.com/')).toBe(
      'https://tinatots.onrender.com/api'
    );
    expect(
      resolveApiBaseUrl(undefined, {
        MODE: 'development',
        DEV: true,
        PROD: false,
        VITE_DEV_API_URL: 'http://localhost:4000/',
        VITE_PROD_API_URL: 'https://tinatots.onrender.com/',
      })
    ).toBe('http://localhost:4000/api');
    expect(
      resolveApiBaseUrl(undefined, {
        MODE: 'production',
        DEV: false,
        PROD: true,
        VITE_DEV_API_URL: 'http://localhost:4000/',
        VITE_PROD_API_URL: 'https://tinatots.onrender.com/',
      })
    ).toBe('https://tinatots.onrender.com/api');

    const captured = [];
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api/',
      getToken: vi.fn().mockResolvedValue('clerk-jwt-123'),
      adapter: async (config) => {
        captured.push({
          uri: axios.getUri(config),
          withCredentials: config.withCredentials,
          authHeader: config.headers?.get?.('Authorization') ?? config.headers?.Authorization,
        });
        return okResponse(config, {
          status: 'ok',
          service: 'photostudio-server',
          database: 'connected',
          migrationsApplied: 1,
          authProvider: 'clerk',
          timestamp: '2026-11-17T04:00:00.000Z',
        });
      },
    });

    await client.get('/auth/me');
    await client.get('/health', { auth: false, responseSchema: healthResponseSchema });

    expect(captured[0]).toEqual({
      uri: 'http://localhost:4000/api/auth/me',
      withCredentials: true,
      authHeader: 'Bearer clerk-jwt-123',
    });
    expect(captured[1]).toEqual({
      uri: 'http://localhost:4000/api/health',
      withCredentials: true,
      authHeader: undefined,
    });
  });

  it('normalizes timeouts, network failures, structured server errors, and Joi mismatches', async () => {
    const timeoutClient = createApiClient({
      adapter: async (config) => {
        throw new AxiosError('timeout of 15000ms exceeded', 'ECONNABORTED', config);
      },
    });
    await expect(timeoutClient.get('/photos')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 408,
      code: 'REQUEST_TIMEOUT',
    });

    const offlineClient = createApiClient({
      adapter: async (config) => {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      },
    });
    await expect(offlineClient.get('/photos')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 0,
      code: 'NETWORK_ERROR',
    });

    const apiErrorClient = createApiClient({
      adapter: async (config) => {
        throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, {
          status: 413,
          statusText: 'Payload Too Large',
          headers: {},
          config,
          data: {
            error: {
              code: 'QUOTA_EXCEEDED',
              message: '5 GB cap reached',
            },
          },
        });
      },
    });
    await expect(apiErrorClient.post('/photos/presign-batch', { files: [] })).rejects.toMatchObject({
      status: 413,
      code: 'QUOTA_EXCEEDED',
      message: '5 GB cap reached',
      debug: undefined,
    });

    const devDebugClient = createApiClient({
      adapter: async (config) => {
        throw new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, {
          status: 500,
          statusText: 'Internal Server Error',
          headers: {},
          config,
          data: {
            error: {
              code: 'DB_AUTH_FAILED',
              message: 'PostgreSQL authentication failed (28P01): password authentication failed',
              debug: {
                environment: 'development',
                trigger: 'postgresql',
                hint: 'Check DATABASE_URL username and password in .env',
              },
            },
          },
        });
      },
    });
    await expect(devDebugClient.get('/auth/me')).rejects.toMatchObject({
      status: 500,
      code: 'DB_AUTH_FAILED',
      debug: {
        environment: 'development',
        trigger: 'postgresql',
      },
    });

    const badSchemaClient = createApiClient({
      adapter: async (config) => okResponse(config, { unexpected: true }),
    });
    await expect(
      createPhotoStudioApi(badSchemaClient).health.check()
    ).rejects.toBeInstanceOf(ApiClientError);
    await expect(
      createPhotoStudioApi(badSchemaClient).health.check()
    ).rejects.toMatchObject({
      status: 500,
      code: 'INVALID_RESPONSE',
    });
  });

  it('preserves Axios cancellation and keeps external presigned PUT uploads free of credentials/JWT', async () => {
    const cancelClient = createApiClient({
      adapter: async (config) => {
        throw new AxiosError('canceled', 'ERR_CANCELED', config);
      },
    });
    await expect(cancelClient.get('/photos')).rejects.toMatchObject({ code: 'ERR_CANCELED' });

    let externalCapture = null;
    await uploadExternal({
      url: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      method: 'POST',
      headers: {},
      fields: {
        api_key: '123456',
        timestamp: '1763352000',
        public_id: 'originals/user_1/photo_1',
        overwrite: 'true',
        signature: 'sig_abc',
      },
      body: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
      adapter: async (config) => {
        externalCapture = {
          uri: axios.getUri(config),
          method: config.method?.toUpperCase(),
          withCredentials: config.withCredentials,
          authHeader: config.headers?.get?.('Authorization') ?? config.headers?.Authorization,
          isFormData: config.data instanceof FormData,
          publicId: config.data instanceof FormData ? config.data.get('public_id') : null,
          signature: config.data instanceof FormData ? config.data.get('signature') : null,
          hasFile: config.data instanceof FormData ? config.data.has('file') : false,
        };
        return okResponse(config, null, 200);
      },
    });

    expect(externalCapture).toEqual({
      uri: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      method: 'POST',
      withCredentials: false,
      authHeader: undefined,
      isFormData: true,
      publicId: 'originals/user_1/photo_1',
      signature: 'sig_abc',
      hasFile: true,
    });
  });

  it('logs specific API trigger diagnostics to browser console when logErrors is enabled and stays silent when disabled', async () => {
    const fakeConsole = {
      groupCollapsed: vi.fn(),
      groupEnd: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    };

    const devClient = createApiClient({
      baseUrl: '/api',
      logErrors: true,
      consoleImpl: fakeConsole,
      adapter: async (config) => {
        throw new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, {
          status: 500,
          statusText: 'Internal Server Error',
          headers: {},
          config,
          data: {
            error: {
              code: 'DB_RELATION_MISSING',
              message: 'PostgreSQL table or relation is missing (42P01): relation "users" does not exist',
              debug: {
                environment: 'development',
                trigger: 'postgresql',
                origin: 'ensureLocalUser (apps/server/src/middleware/clerk-auth.js:60:22)',
                hint: 'Run `npm run db:migrate -w apps/server` to apply SQL migrations',
                database: { code: '42P01' },
                stack: ['error: relation "users" does not exist', 'at ensureLocalUser'],
              },
            },
          },
        });
      },
    });

    await expect(devClient.get('/auth/me')).rejects.toMatchObject({
      status: 500,
      code: 'DB_RELATION_MISSING',
    });

    expect(fakeConsole.groupCollapsed).toHaveBeenCalledWith(
      expect.stringContaining('[PhotoStudio API Error] GET /api/auth/me -> 500 DB_RELATION_MISSING')
    );
    expect(fakeConsole.error).toHaveBeenCalledWith('Trigger:', 'postgresql');
    expect(fakeConsole.error).toHaveBeenCalledWith(
      'Origin:',
      'ensureLocalUser (apps/server/src/middleware/clerk-auth.js:60:22)'
    );
    expect(fakeConsole.info).toHaveBeenCalledWith(
      'Hint:',
      'Run `npm run db:migrate -w apps/server` to apply SQL migrations'
    );
    expect(fakeConsole.error).toHaveBeenCalledWith('Database:', { code: '42P01' });
    expect(fakeConsole.groupEnd).toHaveBeenCalledTimes(1);

    // Production / logErrors=false should not log to browser console
    const prodConsole = {
      groupCollapsed: vi.fn(),
      groupEnd: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    };
    const prodClient = createApiClient({
      baseUrl: '/api',
      logErrors: false,
      consoleImpl: prodConsole,
      adapter: async (config) => {
        throw new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, {
          status: 500,
          statusText: 'Internal Server Error',
          headers: {},
          config,
          data: {
            error: {
              code: 'INTERNAL_SERVER_ERROR',
              message: 'An unexpected error occurred',
            },
          },
        });
      },
    });

    await expect(prodClient.get('/auth/me')).rejects.toMatchObject({ status: 500 });
    expect(prodConsole.groupCollapsed).not.toHaveBeenCalled();
    expect(prodConsole.error).not.toHaveBeenCalled();
  });
});
