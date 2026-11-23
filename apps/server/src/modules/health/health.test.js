import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@photostudio/shared';
import { createApp } from '../../app.js';

describe('GET /api/health', () => {
  it('returns 200 and security headers when PostgreSQL is connected', async () => {
    const app = createApp({
      checkDb: async () => ({ connected: true, migrationsApplied: 1 }),
    });

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['referrer-policy']).toBe('no-referrer');

    const { error, value } = healthResponseSchema.validate(response.body);
    expect(error).toBeUndefined();
    expect(value).toMatchObject({
      status: 'ok',
      service: 'photostudio-server',
      database: 'connected',
      migrationsApplied: 1,
      authProvider: 'clerk',
    });
  });

  it('returns 503 degraded without leaking internal details when DB is down', async () => {
    const app = createApp({
      checkDb: async () => ({ connected: false, migrationsApplied: 0 }),
    });

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    const { error, value } = healthResponseSchema.validate(response.body);
    expect(error).toBeUndefined();
    expect(value.status).toBe('degraded');
    expect(value.database).toBe('disconnected');
    expect(JSON.stringify(response.body)).not.toContain('postgres://');
  });

  it('returns structured 404 JSON for unknown routes', async () => {
    const app = createApp({
      checkDb: async () => ({ connected: true, migrationsApplied: 1 }),
    });

    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Resource not found',
      },
    });
  });
});
