import { describe, expect, it } from 'vitest';
import { DEFAULT_QUOTA_BYTES, mapUserRowToDto, meResponseSchema } from './index.js';

describe('@photostudio/shared Clerk user DTO mapping', () => {
  it('converts pg BIGINT string fields to JS Numbers and validates meResponseSchema', () => {
    const dto = mapUserRowToDto({
      id: 'user_2abc123',
      email: 'maya@example.com',
      username: 'maya_photo',
      storage_used_bytes: '1048576',
      storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
      created_at: new Date('2026-11-17T03:00:00.000Z'),
    });

    expect(typeof dto.storageUsedBytes).toBe('number');
    expect(typeof dto.storageQuotaBytes).toBe('number');
    expect(dto.storageUsedBytes).toBe(1048576);
    expect(dto.storageQuotaBytes).toBe(DEFAULT_QUOTA_BYTES);

    const { error } = meResponseSchema.validate({ user: dto });
    expect(error).toBeUndefined();
  });

  it('allows nullable email and username from Clerk JIT provisioning', () => {
    const dto = mapUserRowToDto({
      id: 'user_phone_only',
      email: null,
      username: null,
      storage_used_bytes: '0',
      storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
      created_at: '2026-11-17T03:00:00.000Z',
    });

    const { error } = meResponseSchema.validate({ user: dto });
    expect(error).toBeUndefined();
  });
});
