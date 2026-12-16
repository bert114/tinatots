import { describe, expect, it } from 'vitest';
import {
  API_ENDPOINTS,
  SHARE_PIN_MAX_ATTEMPTS,
  SHARE_PIN_MAX_LENGTH,
  SHARE_PIN_MIN_LENGTH,
  SHARE_TARGET_TYPES,
  createShareLinkRequestSchema,
  listShareLinksQuerySchema,
  listShareLinksResponseSchema,
  publicShareMediaQuerySchema,
  publicShareResponseSchema,
  shareLinkIdParamSchema,
  shareLinkResponseSchema,
  sharePublicMediaParamsSchema,
  shareTokenParamSchema,
  unlockShareLinkRequestSchema,
} from './index.js';

describe('shared Share Links contracts (SHR-01)', () => {
  it('defines defaults, PIN bounds, and endpoint builders', () => {
    expect(SHARE_TARGET_TYPES).toEqual(['photo', 'album']);
    expect(SHARE_PIN_MIN_LENGTH).toBe(4);
    expect(SHARE_PIN_MAX_LENGTH).toBe(32);
    expect(API_ENDPOINTS.SHARES_BASE).toBe('/shares');
    expect(API_ENDPOINTS.sharesList()).toBe('/shares');
    expect(API_ENDPOINTS.sharesList({ targetType: 'photo', targetId: 'ph_1' })).toBe(
      '/shares?targetType=photo&targetId=ph_1'
    );
    expect(API_ENDPOINTS.shareById('shr_1')).toBe('/shares/shr_1');
    expect(API_ENDPOINTS.sharePublicInfo('tok_1234567890abcdef')).toBe(
      '/shares/public/tok_1234567890abcdef'
    );
    expect(API_ENDPOINTS.sharePublicUnlock('tok_1234567890abcdef')).toBe(
      '/shares/public/tok_1234567890abcdef/unlock'
    );
    expect(
      API_ENDPOINTS.sharePublicPhotoMedia('tok_1234567890abcdef', 'ph_1', { download: true })
    ).toBe('/shares/public/tok_1234567890abcdef/photos/ph_1/media?download=true');
    expect(SHARE_PIN_MAX_ATTEMPTS).toBe(5);
  });

  it('validates create, query, param, and DTO schemas without exposing password hash', () => {
    const { value, error } = createShareLinkRequestSchema.validate({
      targetType: 'photo',
      targetId: 'ph_123',
      pin: '1234',
      expiresAt: '2026-12-30T12:00:00.000Z',
    });
    expect(error).toBeUndefined();
    expect(value.allowDownload).toBe(true);
    expect(value.stripExif).toBe(true);

    expect(
      createShareLinkRequestSchema.validate({
        targetType: 'photo',
        targetId: 'ph_123',
        pin: '123',
      }).error
    ).toBeDefined();

    expect(
      listShareLinksQuerySchema.validate({ targetType: 'album', targetId: 'alb_1' }).error
    ).toBeUndefined();
    expect(shareLinkIdParamSchema.validate({ id: 'shr_abc' }).error).toBeUndefined();

    const sampleDto = {
      id: 'shr_1',
      targetType: 'photo',
      targetId: 'ph_123',
      token: 'tok_abcdef1234567890',
      hasPin: true,
      allowDownload: true,
      stripExif: true,
      status: 'active',
      expiresAt: '2026-12-30T12:00:00.000Z',
      revokedAt: null,
      createdAt: '2026-12-16T06:00:00.000Z',
    };
    expect(shareLinkResponseSchema.validate({ shareLink: sampleDto }).error).toBeUndefined();
    expect(
      listShareLinksResponseSchema.validate({ shareLinks: [sampleDto] }).error
    ).toBeUndefined();

    expect(shareTokenParamSchema.validate({ token: 'tok_abcdef1234567890' }).error).toBeUndefined();
    expect(
      sharePublicMediaParamsSchema.validate({
        token: 'tok_abcdef1234567890',
        photoId: 'ph_123',
      }).error
    ).toBeUndefined();
    expect(unlockShareLinkRequestSchema.validate({ pin: '4321' }).error).toBeUndefined();
    expect(publicShareMediaQuerySchema.validate({ download: 'true' }).value.download).toBe(true);

    expect(
      publicShareResponseSchema.validate({
        share: {
          token: 'tok_abcdef1234567890',
          targetType: 'photo',
          requiresPin: true,
          unlocked: false,
          allowDownload: true,
          stripExif: true,
          expiresAt: null,
          photo: null,
          album: null,
        },
      }).error
    ).toBeUndefined();

    expect(
      publicShareResponseSchema.validate({
        share: {
          token: 'tok_abcdef1234567890',
          targetType: 'photo',
          requiresPin: false,
          unlocked: true,
          allowDownload: true,
          stripExif: true,
          expiresAt: null,
          photo: {
            id: 'ph_123',
            filename: 'sunset.jpg',
            mimeType: 'image/jpeg',
            width: 1200,
            height: 800,
            caption: null,
            mediaPath: '/api/shares/public/tok_abcdef1234567890/photos/ph_123/media',
            downloadPath: '/api/shares/public/tok_abcdef1234567890/photos/ph_123/media?download=true',
            createdAt: '2026-12-16T06:00:00.000Z',
          },
          album: null,
        },
      }).error
    ).toBeUndefined();
  });
});
