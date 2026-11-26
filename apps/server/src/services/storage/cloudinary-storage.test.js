import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import {
  createCloudinaryStorage,
  keyToPublicId,
  signCloudinaryParams,
} from './cloudinary-storage.js';

const TEST_CONFIG = {
  CLOUDINARY_CLOUD_NAME: 'demo-cloud',
  CLOUDINARY_API_KEY: '123456789',
  CLOUDINARY_API_SECRET: 'super_secret',
};

describe('cloudinary-storage', () => {
  it('converts storage object keys into Cloudinary public_ids and computes SHA-1 signatures', () => {
    expect(keyToPublicId('/originals/user_1/photo_1.png')).toBe('originals/user_1/photo_1');
    expect(keyToPublicId('thumbnails/user_1/photo_1.webp')).toBe('thumbnails/user_1/photo_1');

    const sig = signCloudinaryParams(
      { timestamp: 1700000000, public_id: 'originals/user_1/photo_1', overwrite: 'true', empty: '' },
      'super_secret'
    );
    const expected = crypto
      .createHash('sha1')
      .update('overwrite=true&public_id=originals/user_1/photo_1&timestamp=1700000000super_secret')
      .digest('hex');
    expect(sig).toBe(expected);
  });

  it('throws 503 STORAGE_NOT_CONFIGURED when Cloudinary credentials are missing', () => {
    const storage = createCloudinaryStorage({});
    expect(() => storage.assertConfigured()).toThrow(/Cloudinary storage credentials/);
  });

  it('generates signed POST upload payloads and delivery URLs', async () => {
    const storage = createCloudinaryStorage(TEST_CONFIG);
    const signed = await storage.presignPut({ key: 'originals/user_1/photo_1.png' });

    expect(signed.method).toBe('POST');
    expect(signed.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(signed.headers).toEqual({});
    expect(signed.fields).toMatchObject({
      api_key: '123456789',
      public_id: 'originals/user_1/photo_1',
      overwrite: 'true',
    });
    expect(signed.fields.signature).toMatch(/^[a-f0-9]{40}$/);

    const viewUrl = await storage.presignGet({ key: 'thumbnails/user_1/photo_1.webp' });
    expect(viewUrl).toBe(
      'https://res.cloudinary.com/demo-cloud/image/upload/thumbnails/user_1/photo_1.webp'
    );
  });

  it('downloads object buffers and enforces 404 and maxBytes limits', async () => {
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-length': '5' }),
      body: Readable.from([Buffer.from('hello')]),
    });
    const storage = createCloudinaryStorage(TEST_CONFIG, { fetchFn: okFetch });
    const buf = await storage.getObjectBuffer('originals/user_1/photo_1.png');
    expect(buf.toString()).toBe('hello');
    expect(okFetch).toHaveBeenCalledWith(
      'https://res.cloudinary.com/demo-cloud/image/upload/originals/user_1/photo_1'
    );

    const notFoundStorage = createCloudinaryStorage(TEST_CONFIG, {
      fetchFn: vi.fn().mockResolvedValue({ ok: false, status: 404 }),
    });
    await expect(
      notFoundStorage.getObjectBuffer('originals/user_1/missing.png')
    ).rejects.toMatchObject({ statusCode: 404, code: 'UPLOADED_OBJECT_NOT_FOUND' });

    const tooLargeStorage = createCloudinaryStorage(TEST_CONFIG, {
      fetchFn: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-length': '1024' }),
        body: Readable.from([Buffer.alloc(1024)]),
      }),
    });
    await expect(
      tooLargeStorage.getObjectBuffer('originals/user_1/big.png', { maxBytes: 100 })
    ).rejects.toMatchObject({ statusCode: 413, code: 'FILE_TOO_LARGE' });
  });

  it('uploads buffers and invalidates/destroys unique keys via signed POST', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const storage = createCloudinaryStorage(TEST_CONFIG, { fetchFn: fetchSpy });

    await storage.putObjectBuffer({
      key: 'thumbnails/user_1/photo_1.webp',
      body: Buffer.from('webp-bytes'),
      contentType: 'image/webp',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(
      'https://api.cloudinary.com/v1_1/demo-cloud/image/upload'
    );
    expect(fetchSpy.mock.calls[0][1].body).toBeInstanceOf(FormData);
    expect(fetchSpy.mock.calls[0][1].body.get('public_id')).toBe('thumbnails/user_1/photo_1');

    await storage.deleteObjects([
      'originals/user_1/photo_1.png',
      'originals/user_1/photo_1.png',
      null,
      'thumbnails/user_1/photo_1.webp',
    ]);

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(fetchSpy.mock.calls[1][0]).toBe(
      'https://api.cloudinary.com/v1_1/demo-cloud/image/destroy'
    );
    expect(fetchSpy.mock.calls[1][1].body.get('invalidate')).toBe('true');
    expect(fetchSpy.mock.calls[2][1].body.get('public_id')).toBe('thumbnails/user_1/photo_1');
  });
});
