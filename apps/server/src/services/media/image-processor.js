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

    async renderEditedVariant(
      rawBuffer,
      {
        width = null,
        height = null,
        format = 'image/webp',
        targetKb = null,
        autoScale = true,
        adjustments = {},
      } = {}
    ) {
      if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
        throw new HttpError(400, 'INVALID_IMAGE_FILE', 'Source image is empty');
      }

      const detected = await detectFileType(rawBuffer);
      if (!detected || !ALLOWED_IMAGE_MIMES.includes(detected.mime)) {
        throw new HttpError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Source file type is not a supported image format'
        );
      }

      let sharpInput = rawBuffer;
      if (detected.mime === 'image/heic' || detected.mime === 'image/heif') {
        const decoded = await decodeHeic({ buffer: rawBuffer, format: 'PNG' });
        sharpInput = Buffer.isBuffer(decoded) ? decoded : Buffer.from(decoded);
      }

      const metadata = await sharpFn(sharpInput, {
        limitInputPixels: MAX_INPUT_PIXELS,
      }).metadata();
      const oriented = computeOrientedDimensions(metadata);
      const baseWidth = Math.max(16, Number(width) || oriented.width);
      const baseHeight = Math.max(16, Number(height) || oriented.height);
      const outputMime = format === 'image/jpeg' ? 'image/jpeg' : 'image/webp';

      async function encodeAt(scaleFactor, quality) {
        const scaledW = Math.max(16, Math.round(baseWidth * scaleFactor));
        const scaledH = Math.max(16, Math.round(baseHeight * scaleFactor));

        let pipeline = sharpFn(sharpInput, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
        if (adjustments?.rotation) {
          pipeline = pipeline.rotate(Number(adjustments.rotation));
        }
        if (adjustments?.flipV) {
          pipeline = pipeline.flip();
        }
        if (adjustments?.flipH) {
          pipeline = pipeline.flop();
        }
        if (adjustments?.brightness || adjustments?.saturation) {
          const bFactor = Math.max(0.2, 1 + Number(adjustments.brightness || 0) / 100);
          const sFactor = Math.max(0, 1 + Number(adjustments.saturation || 0) / 100);
          pipeline = pipeline.modulate({ brightness: bFactor, saturation: sFactor });
        }

        pipeline = pipeline.resize({ width: scaledW, height: scaledH, fit: 'fill' });

        if (outputMime === 'image/jpeg') {
          pipeline = pipeline.flatten({ background: '#ffffff' }).jpeg({ quality });
        } else {
          pipeline = pipeline.webp({ quality });
        }

        const buffer = await pipeline.toBuffer();
        return { buffer, width: scaledW, height: scaledH };
      }

      let chosen = null;
      if (!targetKb) {
        chosen = await encodeAt(1, 86);
      } else {
        const targetBytes = Number(targetKb) * 1024;
        let scaleFactor = 1;
        const maxScaleSteps = autoScale ? 6 : 1;

        for (let step = 0; step < maxScaleSteps; step += 1) {
          let low = 15;
          let high = 95;
          let bestAtScale = null;
          let smallestAtScale = null;

          for (let iter = 0; iter < 7 && low <= high; iter += 1) {
            const mid = Math.floor((low + high) / 2);
            const attempt = await encodeAt(scaleFactor, mid);
            if (!smallestAtScale || attempt.buffer.length < smallestAtScale.buffer.length) {
              smallestAtScale = attempt;
            }
            if (attempt.buffer.length <= targetBytes) {
              bestAtScale = attempt;
              low = mid + 1;
            } else {
              high = mid - 1;
            }
          }

          if (bestAtScale) {
            chosen = bestAtScale;
            break;
          }
          chosen = smallestAtScale;
          scaleFactor *= 0.85;
        }
      }

      const thumbnailBuffer = await sharpFn(chosen.buffer, {
        limitInputPixels: MAX_INPUT_PIXELS,
      })
        .resize({
          width: THUMBNAIL_MAX_WIDTH,
          height: THUMBNAIL_MAX_WIDTH,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 80 })
        .toBuffer();

      return {
        buffer: chosen.buffer,
        thumbnailBuffer,
        sizeBytes: chosen.buffer.length,
        mimeType: outputMime,
        width: chosen.width,
        height: chosen.height,
      };
    },

    async prepareDownloadBuffer(rawBuffer, { stripExif = true } = {}) {
      if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
        throw new HttpError(400, 'INVALID_IMAGE_FILE', 'Downloaded image is empty');
      }

      const detected = await detectFileType(rawBuffer);
      if (!detected || !ALLOWED_IMAGE_MIMES.includes(detected.mime)) {
        throw new HttpError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Stored file type is not a supported image format'
        );
      }

      if (!stripExif) {
        return {
          buffer: rawBuffer,
          mimeType: detected.mime,
        };
      }

      let sharpInput = rawBuffer;
      let outputMime = detected.mime;
      if (detected.mime === 'image/heic' || detected.mime === 'image/heif') {
        const decoded = await decodeHeic({ buffer: rawBuffer, format: 'PNG' });
        sharpInput = Buffer.isBuffer(decoded) ? decoded : Buffer.from(decoded);
        outputMime = 'image/jpeg';
      }

      let pipeline = sharpFn(sharpInput, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();

      if (outputMime === 'image/png') {
        pipeline = pipeline.png();
      } else if (outputMime === 'image/webp') {
        pipeline = pipeline.webp({ quality: 92 });
      } else {
        outputMime = 'image/jpeg';
        pipeline = pipeline.jpeg({ quality: 92 });
      }

      const strippedBuffer = await pipeline.toBuffer();
      return {
        buffer: strippedBuffer,
        mimeType: outputMime,
      };
    },
  };
}
