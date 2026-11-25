import { describe, expect, it } from 'vitest';
import { API_ENDPOINTS, API_PREFIX } from './index.js';

describe('shared API endpoint contracts', () => {
  it('defines canonical base prefix and static routes', () => {
    expect(API_PREFIX).toBe('/api');
    expect(API_ENDPOINTS.HEALTH).toBe('/health');
    expect(API_ENDPOINTS.AUTH_ME).toBe('/auth/me');
    expect(API_ENDPOINTS.photosPresignBatch()).toBe('/photos/presign-batch');
  });

  it('builds encoded photo resource and query routes consistently', () => {
    expect(API_ENDPOINTS.photosList()).toBe('/photos');
    expect(API_ENDPOINTS.photosList({ limit: 20, offset: 40 })).toBe('/photos?limit=20&offset=40');
    expect(API_ENDPOINTS.photosList({ limit: 20, offset: 0, trashed: true })).toBe(
      '/photos?limit=20&offset=0&trashed=true'
    );
    expect(API_ENDPOINTS.photosList({ trashed: false })).toBe('/photos');
    expect(API_ENDPOINTS.photoComplete('photo/1 2')).toBe('/photos/photo%2F1%202/complete');
    expect(API_ENDPOINTS.photoRestore('photo/1 2')).toBe('/photos/photo%2F1%202/restore');
    expect(API_ENDPOINTS.photoPermanentDelete('photo/1 2')).toBe(
      '/photos/photo%2F1%202/permanent'
    );
    expect(API_ENDPOINTS.photoById('photo_123')).toBe('/photos/photo_123');
  });
});
