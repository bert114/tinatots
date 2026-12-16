import { describe, expect, it } from 'vitest';
import {
  albumDtoSchema,
  albumPhotosModifyRequestSchema,
  createAlbumRequestSchema,
  deleteAlbumQuerySchema,
  mapAlbumRowToDto,
  reorderAlbumPhotosRequestSchema,
  updateAlbumRequestSchema,
} from './index.js';

describe('shared album Joi contracts', () => {
  it('validates createAlbumRequestSchema, updateAlbumRequestSchema, and deleteAlbumQuerySchema', () => {
    const created = createAlbumRequestSchema.validate({
      title: '  Palawan Trip  ',
      description: '  Summer memories  ',
      customDate: '2026-11-10T00:00:00.000Z',
      photoIds: ['photo_1', 'photo_2'],
    });
    expect(created.error).toBeUndefined();
    expect(created.value).toEqual({
      title: 'Palawan Trip',
      description: 'Summer memories',
      customDate: '2026-11-10T00:00:00.000Z',
      sortPreference: 'date_taken_desc',
      photoIds: ['photo_1', 'photo_2'],
    });

    expect(createAlbumRequestSchema.validate({ title: '   ' }).error).toBeDefined();
    expect(updateAlbumRequestSchema.validate({}).error).toBeDefined();
    expect(
      updateAlbumRequestSchema.validate({ sortPreference: 'custom' }).error
    ).toBeUndefined();
    expect(
      updateAlbumRequestSchema.validate({ sortPreference: 'invalid_sort' }).error
    ).toBeDefined();
    expect(albumPhotosModifyRequestSchema.validate({ photoIds: [] }).error).toBeDefined();
    expect(
      reorderAlbumPhotosRequestSchema.validate({ photoIds: ['photo_2', 'photo_1'] }).error
    ).toBeUndefined();
    expect(reorderAlbumPhotosRequestSchema.validate({ photoIds: [] }).error).toBeDefined();
    expect(
      reorderAlbumPhotosRequestSchema.validate({ photoIds: ['photo_1', 'photo_1'] }).error
    ).toBeDefined();
    expect(deleteAlbumQuerySchema.validate({}).value).toEqual({ mode: 'album_only' });
    expect(deleteAlbumQuerySchema.validate({ mode: 'with_photos_trash' }).error).toBeUndefined();
    expect(deleteAlbumQuerySchema.validate({ mode: 'destroy_everything' }).error).toBeDefined();
  });

  it('maps database album rows into validated DTOs', () => {
    const dto = mapAlbumRowToDto(
      {
        id: 'album_1',
        title: 'Graduation',
        description: null,
        custom_date: new Date('2026-06-15T00:00:00.000Z'),
        cover_photo_id: 'photo_1',
        sort_preference: 'name_asc',
        photo_count: '4',
        created_at: new Date('2026-11-17T04:00:00.000Z'),
        updated_at: new Date('2026-11-17T04:05:00.000Z'),
      },
      { coverThumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/p1.webp' }
    );

    const { error, value } = albumDtoSchema.validate(dto);
    expect(error).toBeUndefined();
    expect(value.photoCount).toBe(4);
    expect(value.sortPreference).toBe('name_asc');
  });
});
