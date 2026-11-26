import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUOTA_BYTES,
  MAX_BATCH_FILES,
  MAX_UPLOAD_BYTES,
  listPhotosQuerySchema,
  mapPhotoRowToDto,
  permanentDeletePhotoResponseSchema,
  photoDtoSchema,
  presignBatchRequestSchema,
  presignBatchResponseSchema,
  restorePhotoResponseSchema,
} from './index.js';

describe('shared photo Joi contracts', () => {
  it('accepts valid batch uploads within 25 files and 20 MB per file', () => {
    const files = Array.from({ length: MAX_BATCH_FILES }, (_, index) => ({
      filename: `photo-${index}.heic`,
      mimeType: 'image/heic',
      sizeBytes: MAX_UPLOAD_BYTES,
    }));

    const { error, value } = presignBatchRequestSchema.validate({ files });
    expect(error).toBeUndefined();
    expect(value.files).toHaveLength(MAX_BATCH_FILES);
  });

  it('rejects batches exceeding 25 files, 20 MB per file, or disallowed MIME types', () => {
    const tooMany = Array.from({ length: MAX_BATCH_FILES + 1 }, (_, index) => ({
      filename: `photo-${index}.jpg`,
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
    }));
    expect(presignBatchRequestSchema.validate({ files: tooMany }).error).toBeDefined();

    const oversized = {
      files: [{ filename: 'huge.png', mimeType: 'image/png', sizeBytes: MAX_UPLOAD_BYTES + 1 }],
    };
    expect(presignBatchRequestSchema.validate(oversized).error).toBeDefined();

    const disallowed = {
      files: [{ filename: 'clip.mp4', mimeType: 'video/mp4', sizeBytes: 1024 }],
    };
    expect(presignBatchRequestSchema.validate(disallowed).error).toBeDefined();
  });

  it('maps database photo rows and signed URLs to validated DTOs', () => {
    const dto = mapPhotoRowToDto(
      {
        id: 'photo_123',
        filename: 'beach.jpg',
        mime_type: 'image/jpeg',
        size_bytes: '450000',
        edited_bytes: 0,
        width: 1920,
        height: 1080,
        captured_at: null,
        is_trashed: false,
        created_at: new Date('2026-11-17T04:00:00.000Z'),
        updated_at: new Date('2026-11-17T04:01:00.000Z'),
      },
      {
        thumbnailUrl: 'https://r2.example.com/thumb.webp?sig=1',
        viewUrl: 'https://r2.example.com/orig.jpg?sig=2',
      }
    );

    const { error, value } = photoDtoSchema.validate(dto);
    expect(error).toBeUndefined();
    expect(value.sizeBytes).toBe(450000);
    expect(value.trashedAt).toBeNull();
    expect(value.thumbnailUrl).toBe('https://r2.example.com/thumb.webp?sig=1');
  });

  it('validates trashed query coercion, trashedAt mapping, and restore/permanent delete responses', () => {
    const defaultQuery = listPhotosQuerySchema.validate({});
    expect(defaultQuery.error).toBeUndefined();
    expect(defaultQuery.value).toEqual({ limit: 60, offset: 0, trashed: false });

    const trashedQuery = listPhotosQuerySchema.validate({ trashed: 'true' });
    expect(trashedQuery.error).toBeUndefined();
    expect(trashedQuery.value.trashed).toBe(true);

    const trashedDto = mapPhotoRowToDto({
      id: 'photo_trashed',
      filename: 'old.png',
      mime_type: 'image/png',
      size_bytes: 1024,
      edited_bytes: 0,
      width: 100,
      height: 100,
      captured_at: null,
      is_trashed: true,
      trashed_at: new Date('2026-11-18T05:00:00.000Z'),
      created_at: new Date('2026-11-17T04:00:00.000Z'),
      updated_at: new Date('2026-11-18T05:00:00.000Z'),
    });
    expect(photoDtoSchema.validate(trashedDto).error).toBeUndefined();
    expect(trashedDto.trashedAt).toBe('2026-11-18T05:00:00.000Z');

    expect(
      restorePhotoResponseSchema.validate({ restored: true, id: 'photo_trashed' }).error
    ).toBeUndefined();

    expect(
      permanentDeletePhotoResponseSchema.validate({
        deleted: true,
        id: 'photo_trashed',
        reclaimedBytes: 1024,
        user: {
          id: 'user_1',
          email: 'user@example.com',
          username: 'user',
          storageUsedBytes: 0,
          storageQuotaBytes: DEFAULT_QUOTA_BYTES,
          createdAt: '2026-11-17T04:00:00.000Z',
        },
      }).error
    ).toBeUndefined();

    expect(
      presignBatchResponseSchema.validate({
        items: [
          {
            photoId: 'photo_cld_1',
            filename: 'sunset.png',
            mimeType: 'image/png',
            sizeBytes: 2048,
            objectKey: 'originals/user_1/photo_cld_1.png',
            uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
            method: 'POST',
            headers: {},
            fields: {
              api_key: 'key_123',
              timestamp: '1763352000',
              public_id: 'originals/user_1/photo_cld_1',
              overwrite: 'true',
              signature: 'abc123sig',
            },
            expiresAt: '2026-11-17T04:15:00.000Z',
          },
        ],
      }).error
    ).toBeUndefined();
  });
});
