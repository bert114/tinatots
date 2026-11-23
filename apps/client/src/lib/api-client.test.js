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
      url: 'https://r2.example.com/upload/photo_1.png',
      headers: { 'Content-Type': 'image/png' },
      body: new Uint8Array([1, 2, 3]),
      adapter: async (config) => {
        externalCapture = {
          uri: axios.getUri(config),
          method: config.method?.toUpperCase(),
          withCredentials: config.withCredentials,
          authHeader: config.headers?.get?.('Authorization') ?? config.headers?.Authorization,
          contentType: config.headers?.get?.('Content-Type') ?? config.headers?.['Content-Type'],
        };
        return okResponse(config, null, 200);
      },
    });

    expect(externalCapture).toEqual({
      uri: 'https://r2.example.com/upload/photo_1.png',
      method: 'PUT',
      withCredentials: false,
      authHeader: undefined,
      contentType: 'image/png',
    });
  });
});
