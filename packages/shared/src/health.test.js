import { describe, expect, it } from 'vitest';
import {
  ALLOWED_IMAGE_MIMES,
  DEFAULT_QUOTA_BYTES,
  MAX_BATCH_FILES,
  MAX_UPLOAD_BYTES,
  PENDING_UPLOAD_TTL_MINUTES,
  TRASH_RETENTION_DAYS,
  healthResponseSchema,
} from './index.js';

describe('@photostudio/shared contracts and constants', () => {
  it('defines PRD storage and batch limits accurately', () => {
    expect(MAX_UPLOAD_BYTES).toBe(20_971_520);
    expect(MAX_BATCH_FILES).toBe(25);
    expect(DEFAULT_QUOTA_BYTES).toBe(5_368_709_120);
    expect(PENDING_UPLOAD_TTL_MINUTES).toBe(15);
    expect(TRASH_RETENTION_DAYS).toBe(30);
    expect(ALLOWED_IMAGE_MIMES).toEqual([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
    ]);
  });

  it('validates a healthy /api/health response payload via Joi', () => {
    const { error, value } = healthResponseSchema.validate({
      status: 'ok',
      service: 'photostudio-server',
      database: 'connected',
      migrationsApplied: 1,
      smsProviderMode: 'mock',
      timestamp: '2026-11-17T02:20:00.000Z',
    });

    expect(error).toBeUndefined();
    expect(value.status).toBe('ok');
    expect(value.migrationsApplied).toBe(1);
  });

  it('rejects malformed health payloads via Joi', () => {
    const { error } = healthResponseSchema.validate({
      status: 'unknown',
      service: 'other',
      database: 'connected',
      migrationsApplied: -1,
      smsProviderMode: 'mock',
      timestamp: 'not-a-date',
    });

    expect(error).toBeDefined();
  });
});
