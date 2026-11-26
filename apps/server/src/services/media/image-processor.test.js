import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { createImageProcessor } from './image-processor.js';

describe('createImageProcessor', () => {
  it('validates real PNG magic bytes, reads dimensions, and builds a <=400px WebP thumbnail', async () => {
    const processor = createImageProcessor();
    const rawPng = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 3,
        background: { r: 40, g: 120, b: 210 },
      },
    })
      .png()
      .toBuffer();

    const result = await processor.processUploadedImage(rawPng);
    const thumbMeta = await sharp(result.thumbnailBuffer).metadata();

    expect(result.mimeType).toBe('image/png');
    expect(result.sizeBytes).toBe(rawPng.length);
    expect(result.width).toBe(800);
    expect(result.height).toBe(600);
    expect(thumbMeta.format).toBe('webp');
    expect(thumbMeta.width).toBe(400);
    expect(thumbMeta.height).toBe(300);
  });

  it('computes oriented dimensions for EXIF-rotated JPEGs', async () => {
    const processor = createImageProcessor();
    const rotatedJpeg = await sharp({
      create: {
        width: 300,
        height: 100,
        channels: 3,
        background: { r: 200, g: 80, b: 80 },
      },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();

    const result = await processor.processUploadedImage(rotatedJpeg);
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.width).toBe(100);
    expect(result.height).toBe(300);
  });

  it('rejects empty buffers and non-image magic bytes', async () => {
    const processor = createImageProcessor();

    await expect(processor.processUploadedImage(Buffer.alloc(0))).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_IMAGE_FILE',
    });

    await expect(
      processor.processUploadedImage(Buffer.from('<html>not an image</html>'))
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
  });

  it('uses heic-convert fallback before passing HEIC/HEIF buffers to sharp', async () => {
    const decodedPng = await sharp({
      create: {
        width: 500,
        height: 500,
        channels: 3,
        background: { r: 10, g: 200, b: 140 },
      },
    })
      .png()
      .toBuffer();

    const decodeHeic = vi.fn().mockResolvedValue(decodedPng);
    const processor = createImageProcessor({
      detectFileType: async () => ({ mime: 'image/heic' }),
      decodeHeic,
    });

    const fakeHeic = Buffer.from('fake-heic-payload');
    const result = await processor.processUploadedImage(fakeHeic);

    expect(decodeHeic).toHaveBeenCalledWith({ buffer: fakeHeic, format: 'PNG' });
    expect(result.mimeType).toBe('image/heic');
    expect(result.width).toBe(500);
    expect(result.height).toBe(500);

    const thumbMeta = await sharp(result.thumbnailBuffer).metadata();
    expect(thumbMeta.format).toBe('webp');
    expect(thumbMeta.width).toBe(400);
  });

  it('resizes and compresses variants strictly <= targetKb via renderEditedVariant', async () => {
    const processor = createImageProcessor();
    const rawPng = await sharp({
      create: {
        width: 1200,
        height: 800,
        channels: 3,
        background: { r: 220, g: 90, b: 40 },
      },
      noise: {
        type: 'gaussian',
        mean: 128,
        sigma: 40,
      },
    })
      .png()
      .toBuffer();

    const variant = await processor.renderEditedVariant(rawPng, {
      width: 800,
      height: 600,
      format: 'image/jpeg',
      targetKb: 25,
      autoScale: true,
      adjustments: { brightness: 10, flipH: true },
    });

    expect(variant.mimeType).toBe('image/jpeg');
    expect(variant.sizeBytes).toBeLessThanOrEqual(25 * 1024);
    expect(variant.width).toBeLessThanOrEqual(800);
    expect(variant.height).toBeLessThanOrEqual(600);

    const thumbMeta = await sharp(variant.thumbnailBuffer).metadata();
    expect(thumbMeta.format).toBe('webp');
  });

  it('strips EXIF and GPS metadata when stripExif=true and preserves original when stripExif=false', async () => {
    const processor = createImageProcessor();
    const jpegWithExif = await sharp({
      create: {
        width: 240,
        height: 180,
        channels: 3,
        background: { r: 80, g: 160, b: 220 },
      },
    })
      .withMetadata({
        exif: {
          IFD0: { Make: 'Canon' },
          IFD3: { GPSLatitudeRef: 'N' },
        },
      })
      .jpeg()
      .toBuffer();

    const originalMeta = await sharp(jpegWithExif).metadata();
    expect(originalMeta.exif).toBeDefined();

    const preserved = await processor.prepareDownloadBuffer(jpegWithExif, { stripExif: false });
    expect(preserved.buffer.equals(jpegWithExif)).toBe(true);

    const stripped = await processor.prepareDownloadBuffer(jpegWithExif, { stripExif: true });
    expect(stripped.mimeType).toBe('image/jpeg');
    const strippedMeta = await sharp(stripped.buffer).metadata();
    expect(strippedMeta.exif).toBeUndefined();
    expect(strippedMeta.width).toBe(240);
    expect(strippedMeta.height).toBe(180);
  });
});
