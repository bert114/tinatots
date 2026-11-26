import { describe, expect, it } from 'vitest';
import {
  assertPendingPhoto,
  assertQuotaAvailable,
  buildPhotoObjectKeys,
  sanitizeKeySegment,
  toIsoTimestamp,
} from './photos.helpers.js';

describe('photos.helpers', () => {
  it('sanitizes key segments and builds deterministic original/thumbnail keys', () => {
    expect(sanitizeKeySegment('user/abc:123')).toBe('user_abc_123');
    expect(
      buildPhotoObjectKeys({ userId: 'user_abc', photoId: 'photo_1', mimeType: 'image/heic' })
    ).toEqual({
      originalKey: 'originals/user_abc/photo_1.heic',
      editedKey: 'edited/user_abc/photo_1.heic',
      thumbnailKey: 'thumbnails/user_abc/photo_1.webp',
    });
  });

  it('enforces quota bounds and pending status invariants cleanly', () => {
    expect(() =>
      assertQuotaAvailable({
        usedBytes: '900',
        pendingBytes: 50,
        additionalBytes: 50,
        quotaBytes: '1000',
      })
    ).not.toThrow();

    expect(() =>
      assertQuotaAvailable({
        usedBytes: '900',
        pendingBytes: 50,
        additionalBytes: 51,
        quotaBytes: '1000',
      })
    ).toThrow(/5 GB storage quota/);

    expect(() => assertPendingPhoto(null)).toThrow(/Photo not found/);
    expect(() => assertPendingPhoto({ status: 'ready' })).toThrow(/already been finalized/);
    expect(toIsoTimestamp(new Date('2026-11-17T00:00:00.000Z'))).toBe(
      '2026-11-17T00:00:00.000Z'
    );
  });
});
