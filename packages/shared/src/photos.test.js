import { describe, expect, it } from 'vitest';
import {
  MAX_BATCH_FILES,
  MAX_UPLOAD_BYTES,
  mapPhotoRowToDto,
  photoDtoSchema,
  presignBatchRequestSchema,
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
    expect(value.thumbnailUrl).toBe('https://r2.example.com/thumb.webp?sig=1');
  });
});
