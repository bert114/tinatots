import crypto from 'node:crypto';
import { MAX_UPLOAD_BYTES } from '@photostudio/shared';
import { env, hasCloudinaryConfig } from '../../config/env.js';
import { HttpError } from '../../middleware/error-handler.js';

/** Converts a storage object key (e.g. `originals/user/photo.png`) into a Cloudinary `public_id`. */
export function keyToPublicId(key) {
  return String(key ?? '')
    .replace(/^\/+/, '')
    .replace(/\.[a-zA-Z0-9]+$/, '');
}

/** Computes a Cloudinary SHA-1 upload/destroy signature over sorted non-empty parameters. */
export function signCloudinaryParams(params, apiSecret) {
  const paramString = Object.keys(params)
    .sort()
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .map((key) => `${key}=${params[key]}`)
    .join('&');

  return crypto
    .createHash('sha1')
    .update(`${paramString}${apiSecret}`, 'utf8')
    .digest('hex');
}

async function streamToBuffer(body, maxBytes) {
  const chunks = [];
  let total = 0;

  for await (const chunk of body) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new HttpError(
        413,
        'FILE_TOO_LARGE',
        `Uploaded object exceeds maximum ${maxBytes} bytes limit`
      );
    }
    chunks.push(buf);
  }

  return Buffer.concat(chunks);
}

function createCloudinaryError(message, details) {
  return Object.assign(new Error(message), {
    storageProvider: 'cloudinary',
    ...(details ? { details } : {}),
  });
}

async function readErrorSummary(response) {
  try {
    const text = await response.text();
    return text.slice(0, 300);
  } catch {
    return response.statusText || `HTTP ${response.status}`;
  }
}

/** Creates a Cloudinary Free Tier storage wrapper for signed uploads, delivery URLs, and object IO. */
export function createCloudinaryStorage(config = env, { fetchFn = fetch } = {}) {
  function assertConfigured() {
    if (!hasCloudinaryConfig(config)) {
      throw new HttpError(
        503,
        'STORAGE_NOT_CONFIGURED',
        'Cloudinary storage credentials are not configured'
      );
    }
  }

  function getUploadEndpoint() {
    return `https://api.cloudinary.com/v1_1/${config.CLOUDINARY_CLOUD_NAME}/image/upload`;
  }

  function getDestroyEndpoint() {
    return `https://api.cloudinary.com/v1_1/${config.CLOUDINARY_CLOUD_NAME}/image/destroy`;
  }

  function getDeliveryUrl(pathSegment) {
    const clean = String(pathSegment ?? '').replace(/^\/+/, '');
    return `https://res.cloudinary.com/${config.CLOUDINARY_CLOUD_NAME}/image/upload/${clean}`;
  }

  return {
    assertConfigured,

    async presignPut({ key, expiresIn = 900 }) {
      assertConfigured();
      const timestamp = Math.floor(Date.now() / 1000);
      const publicId = keyToPublicId(key);
      const signedParams = {
        overwrite: 'true',
        public_id: publicId,
        timestamp,
      };
      const signature = signCloudinaryParams(signedParams, config.CLOUDINARY_API_SECRET);

      return {
        uploadUrl: getUploadEndpoint(),
        method: 'POST',
        headers: {},
        fields: {
          api_key: config.CLOUDINARY_API_KEY,
          timestamp: String(timestamp),
          public_id: publicId,
          overwrite: 'true',
          signature,
        },
        expiresAt: new Date((timestamp + expiresIn) * 1000).toISOString(),
      };
    },

    async presignGet({ key }) {
      assertConfigured();
      return getDeliveryUrl(key);
    },

    async getObjectBuffer(key, { maxBytes = MAX_UPLOAD_BYTES } = {}) {
      assertConfigured();
      const response = await fetchFn(getDeliveryUrl(keyToPublicId(key)));

      if (response.status === 404) {
        throw new HttpError(
          404,
          'UPLOADED_OBJECT_NOT_FOUND',
          'Uploaded file was not found in storage'
        );
      }

      if (!response.ok) {
        const detail = await readErrorSummary(response);
        throw createCloudinaryError(
          `Cloudinary download failed (${response.status}): ${detail}`
        );
      }

      const rawLength = response.headers?.get?.('content-length');
      const contentLength = rawLength !== null && rawLength !== undefined ? Number(rawLength) : NaN;
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        throw new HttpError(
          413,
          'FILE_TOO_LARGE',
          `Uploaded object exceeds maximum ${maxBytes} bytes limit`
        );
      }

      if (!response.body) {
        throw new HttpError(400, 'INVALID_IMAGE_FILE', 'Uploaded object is empty');
      }

      const buffer = await streamToBuffer(response.body, maxBytes);
      if (buffer.length === 0) {
        throw new HttpError(400, 'INVALID_IMAGE_FILE', 'Uploaded object is empty');
      }

      return buffer;
    },

    async putObjectBuffer({ key, body, contentType = 'image/webp' }) {
      assertConfigured();
      const timestamp = Math.floor(Date.now() / 1000);
      const publicId = keyToPublicId(key);
      const signedParams = {
        overwrite: 'true',
        public_id: publicId,
        timestamp,
      };
      const signature = signCloudinaryParams(signedParams, config.CLOUDINARY_API_SECRET);

      const formData = new FormData();
      formData.append('api_key', config.CLOUDINARY_API_KEY);
      formData.append('timestamp', String(timestamp));
      formData.append('public_id', publicId);
      formData.append('overwrite', 'true');
      formData.append('signature', signature);
      formData.append('file', new Blob([body], { type: contentType }), 'upload');

      const response = await fetchFn(getUploadEndpoint(), {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const detail = await readErrorSummary(response);
        throw createCloudinaryError(
          `Cloudinary upload failed (${response.status}): ${detail}`
        );
      }
    },

    async deleteObjects(keys) {
      assertConfigured();
      const uniqueKeys = [...new Set(keys.filter(Boolean))];
      if (uniqueKeys.length === 0) {
        return;
      }

      for (const key of uniqueKeys) {
        const timestamp = Math.floor(Date.now() / 1000);
        const publicId = keyToPublicId(key);
        const signedParams = {
          invalidate: 'true',
          public_id: publicId,
          timestamp,
        };
        const signature = signCloudinaryParams(signedParams, config.CLOUDINARY_API_SECRET);

        const formData = new FormData();
        formData.append('api_key', config.CLOUDINARY_API_KEY);
        formData.append('timestamp', String(timestamp));
        formData.append('public_id', publicId);
        formData.append('invalidate', 'true');
        formData.append('signature', signature);

        const response = await fetchFn(getDestroyEndpoint(), {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const detail = await readErrorSummary(response);
          throw createCloudinaryError(
            `Cloudinary delete failed (${response.status}): ${detail}`
          );
        }
      }
    },
  };
}
