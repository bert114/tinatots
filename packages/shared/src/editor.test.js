import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EDITOR_ADJUSTMENTS,
  DEFAULT_QUOTA_BYTES,
  EDITOR_COLLAGE_TEMPLATES,
  editorStateResponseSchema,
  mapEditProjectRowToDto,
  savePhotoVersionRequestSchema,
  savePhotoVersionResponseSchema,
  upsertEditProjectRequestSchema,
} from './index.js';

describe('shared Studio Editor Joi contracts', () => {
  it('validates adjustments, transforms, and layered overlays/emojis', () => {
    const valid = upsertEditProjectRequestSchema.validate({
      adjustments: {
        ...DEFAULT_EDITOR_ADJUSTMENTS,
        brightness: 15,
        rotation: 90,
        fineAngle: -12.5,
        flipH: true,
        aspectPreset: '1:1',
      },
      layers: [
        { id: 'layer_1', type: 'text', text: 'Summer 2026', color: '#ffdd00' },
        { id: 'layer_2', type: 'emoji', emoji: '🎉', scale: 1.5 },
        { id: 'layer_3', type: 'shape', shapeType: 'frame', cornerRadius: 12 },
        {
          id: 'layer_4',
          type: 'photo',
          overlayUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/p.webp',
          opacity: 0.85,
        },
      ],
    });

    expect(valid.error).toBeUndefined();
    expect(valid.value.layers).toHaveLength(4);

    expect(
      upsertEditProjectRequestSchema.validate({
        adjustments: { ...DEFAULT_EDITOR_ADJUSTMENTS, rotation: 45 },
      }).error
    ).toBeDefined();

    expect(
      upsertEditProjectRequestSchema.validate({
        adjustments: DEFAULT_EDITOR_ADJUSTMENTS,
        layers: [{ id: 'bad', type: 'video' }],
      }).error
    ).toBeDefined();
  });

  it('maps database edit_projects rows cleanly into editorStateResponseSchema', () => {
    const project = mapEditProjectRowToDto({
      id: 'edit_1',
      photo_id: 'photo_1',
      adjustments_json: { brightness: 20, contrast: 10 },
      layers_json: [{ id: 'l1', type: 'emoji', emoji: '✨', x: 50, y: 50 }],
      updated_at: new Date('2026-11-26T05:00:00.000Z'),
    });

    const response = {
      photo: {
        id: 'photo_1',
        filename: 'beach.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 2048,
        editedBytes: 0,
        width: 1200,
        height: 800,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-26T04:00:00.000Z',
        updatedAt: '2026-11-26T04:00:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig.jpg',
      },
      project,
    };

    expect(editorStateResponseSchema.validate(response).error).toBeUndefined();
    expect(project.adjustments.brightness).toBe(20);
    expect(project.adjustments.aspectPreset).toBe('original');
  });

  it('validates savePhotoVersionRequestSchema and savePhotoVersionResponseSchema', () => {
    const overwrite = savePhotoVersionRequestSchema.validate({
      mode: 'overwrite',
      format: 'image/jpeg',
      targetKb: 100,
      width: 1080,
      height: 1080,
    });
    expect(overwrite.error).toBeUndefined();
    expect(overwrite.value).toMatchObject({
      mode: 'overwrite',
      format: 'image/jpeg',
      targetKb: 100,
      width: 1080,
      height: 1080,
      autoScale: true,
    });

    expect(savePhotoVersionRequestSchema.validate({ mode: 'copy' }).error).toBeUndefined();
    expect(savePhotoVersionRequestSchema.validate({ mode: 'revert' }).error).toBeUndefined();
    expect(savePhotoVersionRequestSchema.validate({ mode: 'invalid' }).error).toBeDefined();
    expect(
      savePhotoVersionRequestSchema.validate({ mode: 'overwrite', targetKb: 1 }).error
    ).toBeDefined();

    // DES-02 Collage templates validation
    expect(EDITOR_COLLAGE_TEMPLATES.map((t) => t.id)).toEqual([
      'none',
      'side_by_side_2',
      'stack_2',
      'feature_left_3',
      'grid_2x2',
    ]);
    expect(DEFAULT_EDITOR_ADJUSTMENTS.collageTemplate).toBe('none');
    expect(DEFAULT_EDITOR_ADJUSTMENTS.collageSlots).toEqual([]);

    const collageValid = upsertEditProjectRequestSchema.validate({
      adjustments: {
        ...DEFAULT_EDITOR_ADJUSTMENTS,
        collageTemplate: 'grid_2x2',
        collageSlots: [
          {
            slotIndex: 1,
            photoId: 'photo_2',
            url: 'https://res.cloudinary.com/demo/image/upload/p2.jpg',
            filename: 'p2.jpg',
          },
        ],
      },
      layers: [],
    });
    expect(collageValid.error).toBeUndefined();
    expect(collageValid.value.adjustments.collageTemplate).toBe('grid_2x2');
    expect(collageValid.value.adjustments.collageSlots).toHaveLength(1);

    expect(
      upsertEditProjectRequestSchema.validate({
        adjustments: { ...DEFAULT_EDITOR_ADJUSTMENTS, collageTemplate: 'unknown_grid' },
      }).error
    ).toBeDefined();
    expect(
      upsertEditProjectRequestSchema.validate({
        adjustments: {
          ...DEFAULT_EDITOR_ADJUSTMENTS,
          collageTemplate: 'grid_2x2',
          collageSlots: [
            {
              slotIndex: 5,
              photoId: 'photo_bad',
              url: 'https://res.cloudinary.com/demo/image/upload/bad.jpg',
            },
          ],
        },
      }).error
    ).toBeDefined();

    expect(
      savePhotoVersionResponseSchema.validate({
        photo: {
          id: 'photo_1',
          filename: 'beach.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 2048,
          editedBytes: 1024,
          width: 1080,
          height: 1080,
          capturedAt: null,
          caption: null,
          tags: [],
          isTrashed: false,
          trashedAt: null,
          createdAt: '2026-11-26T04:00:00.000Z',
          updatedAt: '2026-11-26T04:00:00.000Z',
          thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb.webp',
          viewUrl: 'https://res.cloudinary.com/demo/image/upload/edited.webp',
        },
        user: {
          id: 'user_1',
          email: 'user@example.com',
          username: 'user',
          storageUsedBytes: 3072,
          storageQuotaBytes: DEFAULT_QUOTA_BYTES,
          createdAt: '2026-11-26T04:00:00.000Z',
        },
      }).error
    ).toBeUndefined();
  });
});
