import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { MAX_UPLOAD_BYTES } from '@photostudio/shared';
import { env, hasR2Config } from '../../config/env.js';
import { HttpError } from '../../middleware/error-handler.js';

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

/** Creates a Cloudflare R2 S3v3 storage wrapper for presigned uploads/downloads and object IO. */
export function createR2Storage(config = env) {
  let client = null;

  function getClient() {
    if (!hasR2Config(config)) {
      throw new HttpError(
        503,
        'STORAGE_NOT_CONFIGURED',
        'Cloudflare R2 storage credentials are not configured'
      );
    }

    if (!client) {
      client = new S3Client({
        region: 'auto',
        endpoint: `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: config.R2_ACCESS_KEY_ID,
          secretAccessKey: config.R2_SECRET_ACCESS_KEY,
        },
      });
    }

    return client;
  }

  return {
    assertConfigured() {
      getClient();
    },

    async presignPut({ key, contentType, expiresIn = 900 }) {
      const s3 = getClient();
      const command = new PutObjectCommand({
        Bucket: config.R2_BUCKET,
        Key: key,
        ContentType: contentType,
      });
      const uploadUrl = await getSignedUrl(s3, command, { expiresIn });
      return {
        uploadUrl,
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
      };
    },

    async presignGet({ key, expiresIn = 3600 }) {
      const s3 = getClient();
      const command = new GetObjectCommand({
        Bucket: config.R2_BUCKET,
        Key: key,
      });
      return getSignedUrl(s3, command, { expiresIn });
    },

    async getObjectBuffer(key, { maxBytes = MAX_UPLOAD_BYTES } = {}) {
      const s3 = getClient();
      let response;
      try {
        response = await s3.send(
          new GetObjectCommand({
            Bucket: config.R2_BUCKET,
            Key: key,
          })
        );
      } catch (err) {
        if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
          throw new HttpError(
            404,
            'UPLOADED_OBJECT_NOT_FOUND',
            'Uploaded file was not found in storage'
          );
        }
        throw err;
      }

      if (typeof response.ContentLength === 'number' && response.ContentLength > maxBytes) {
        throw new HttpError(
          413,
          'FILE_TOO_LARGE',
          `Uploaded object exceeds maximum ${maxBytes} bytes limit`
        );
      }

      if (!response.Body) {
        throw new HttpError(400, 'INVALID_IMAGE_FILE', 'Uploaded object is empty');
      }

      return streamToBuffer(response.Body, maxBytes);
    },

    async putObjectBuffer({ key, body, contentType, cacheControl = 'private, max-age=3600' }) {
      const s3 = getClient();
      await s3.send(
        new PutObjectCommand({
          Bucket: config.R2_BUCKET,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: cacheControl,
        })
      );
    },

    async deleteObjects(keys) {
      const uniqueKeys = [...new Set(keys.filter(Boolean))];
      if (uniqueKeys.length === 0) {
        return;
      }

      const s3 = getClient();
      await s3.send(
        new DeleteObjectsCommand({
          Bucket: config.R2_BUCKET,
          Delete: {
            Objects: uniqueKeys.map((Key) => ({ Key })),
            Quiet: true,
          },
        })
      );
    },
  };
}
