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
    expect(
      API_ENDPOINTS.photosList({
        q: ' beach ',
        dateMode: 'captured',
        from: '2026-11-01T00:00:00.000Z',
        to: '2026-11-30T23:59:59.999Z',
        format: 'jpeg',
        sizeBucket: '100kb_1mb',
        orientation: 'landscape',
      })
    ).toBe(
      '/photos?q=beach&dateMode=captured&from=2026-11-01T00%3A00%3A00.000Z&to=2026-11-30T23%3A59%3A59.999Z&format=jpeg&sizeBucket=100kb_1mb&orientation=landscape'
    );
    expect(API_ENDPOINTS.photoComplete('photo/1 2')).toBe('/photos/photo%2F1%202/complete');
    expect(API_ENDPOINTS.photoRestore('photo/1 2')).toBe('/photos/photo%2F1%202/restore');
    expect(API_ENDPOINTS.photoPermanentDelete('photo/1 2')).toBe(
      '/photos/photo%2F1%202/permanent'
    );
    expect(API_ENDPOINTS.photoById('photo_123')).toBe('/photos/photo_123');
    expect(API_ENDPOINTS.photoEditor('photo_123')).toBe('/photos/photo_123/editor');
    expect(API_ENDPOINTS.photoSaveVersion('photo_123')).toBe('/photos/photo_123/save-version');
    expect(
      API_ENDPOINTS.photoDownload('photo_123', { version: 'original', stripExif: false })
    ).toBe('/photos/photo_123/download?version=original&stripExif=false');
    expect(API_ENDPOINTS.photosList({ albumId: 'album_1' })).toBe('/photos?albumId=album_1');
    expect(API_ENDPOINTS.ALBUMS_BASE).toBe('/albums');
    expect(API_ENDPOINTS.albumsList()).toBe('/albums');
    expect(API_ENDPOINTS.albumById('album/1')).toBe('/albums/album%2F1');
    expect(API_ENDPOINTS.albumPhotos('album_1')).toBe('/albums/album_1/photos');
    expect(API_ENDPOINTS.albumPhotosOrder('album_1')).toBe('/albums/album_1/photos/order');
    expect(API_ENDPOINTS.albumPhotoById('album_1', 'photo_2')).toBe(
      '/albums/album_1/photos/photo_2'
    );
    expect(API_ENDPOINTS.albumDelete('album_1', { mode: 'with_photos_trash' })).toBe(
      '/albums/album_1?mode=with_photos_trash'
    );
    expect(API_ENDPOINTS.EXPORTS_BASE).toBe('/exports');
    expect(API_ENDPOINTS.exportsZip()).toBe('/exports/zip');
  });
});
