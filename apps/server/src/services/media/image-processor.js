import { ALLOWED_IMAGE_MIMES } from '@photostudio/shared';
import { fileTypeFromBuffer } from 'file-type';
import heicConvert from 'heic-convert';
import sharp from 'sharp';
import { HttpError } from '../../middleware/error-handler.js';

const MAX_INPUT_PIXELS = 100_000_000;
const THUMBNAIL_MAX_WIDTH = 400;

function computeOrientedDimensions(metadata) {
  const width = Number(metadata?.width ?? 0);
  const height = Number(metadata?.height ?? 0);
  const orientation = Number(metadata?.orientation ?? 1);

  if (orientation >= 5 && orientation <= 8) {
    return { width: height, height: width };
  }
  return { width, height };
}

/**
 * Validates uploaded image magic bytes, decodes HEIC/HEIF via `heic-convert` when needed,
 * reads normalized dimensions, and generates a 400px progressive WebP thumbnail.
 */
export function createImageProcessor({
  detectFileType = fileTypeFromBuffer,
  decodeHeic = heicConvert,
  sharpFn = sharp,
} = {}) {
  return {
    async processUploadedImage(rawBuffer) {
      if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
        throw new HttpError(400, 'INVALID_IMAGE_FILE', 'Uploaded file is empty');
      }

      const detected = await detectFileType(rawBuffer);
      if (!detected || !ALLOWED_IMAGE_MIMES.includes(detected.mime)) {
        throw new HttpError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Uploaded file type is not a supported image format'
        );
      }

      let sharpInput = rawBuffer;
      if (detected.mime === 'image/heic' || detected.mime === 'image/heif') {
        try {
          // Prebuilt sharp binaries omit libheif, so decode HEIC/HEIF to PNG first.
          const decoded = await decodeHeic({ buffer: rawBuffer, format: 'PNG' });
          sharpInput = Buffer.isBuffer(decoded) ? decoded : Buffer.from(decoded);
        } catch {
          throw new HttpError(
            400,
            'INVALID_IMAGE_FILE',
            'Unable to decode HEIC/HEIF image payload'
          );
        }
      }

      try {
        const metadata = await sharpFn(sharpInput, {
          limitInputPixels: MAX_INPUT_PIXELS,
        }).metadata();
        const { width, height } = computeOrientedDimensions(metadata);

        if (width <= 0 || height <= 0) {
          throw new HttpError(400, 'INVALID_IMAGE_FILE', 'Image dimensions are invalid');
        }

        const thumbnailBuffer = await sharpFn(sharpInput, {
          limitInputPixels: MAX_INPUT_PIXELS,
        })
          .rotate()
          .resize({
            width: THUMBNAIL_MAX_WIDTH,
            height: THUMBNAIL_MAX_WIDTH,
            fit: 'inside',
            withoutEnlargement: true,
          })
          .webp({ quality: 80 })
          .toBuffer();

        return {
          mimeType: detected.mime,
          sizeBytes: rawBuffer.length,
          width,
          height,
          thumbnailBuffer,
        };
      } catch (err) {
        if (err instanceof HttpError) {
          throw err;
        }
        throw new HttpError(
          400,
          'INVALID_IMAGE_FILE',
          'Uploaded file could not be decoded as a valid image'
        );
      }
    },
  };
}
