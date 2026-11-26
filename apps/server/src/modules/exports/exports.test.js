import zlib from 'node:zlib';
import request from 'supertest';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { createApp } from '../../app.js';

function binaryParser(res, callback) {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

function extractZipEntries(zipBuffer) {
  const entries = [];
  let offset = 0;

  while (offset + 30 <= zipBuffer.length) {
    if (zipBuffer.readUInt32LE(offset) !== 0x04034b50) {
      break;
    }
    const compressionMethod = zipBuffer.readUInt16LE(offset + 8);
    const flags = zipBuffer.readUInt16LE(offset + 6);
    let compressedSize = zipBuffer.readUInt32LE(offset + 18);
    const nameLen = zipBuffer.readUInt16LE(offset + 26);
    const extraLen = zipBuffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const filename = zipBuffer.subarray(nameStart, nameStart + nameLen).toString('utf8');

    if ((flags & 0x08) !== 0) {
      const ddSig = Buffer.from([0x50, 0x4b, 0x07, 0x08]);
      const ddOffset = zipBuffer.indexOf(ddSig, dataStart);
      if (ddOffset === -1) {
        break;
      }
      compressedSize = zipBuffer.readUInt32LE(ddOffset + 8);
      offset = ddOffset + 16;
    } else {
      offset = dataStart + compressedSize;
    }

    const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
    const content =
      compressionMethod === 8 ? zlib.inflateRawSync(compressedData) : compressedData;
    entries.push({ filename, content });
  }

  return entries;
}

function createExportsTestEnv() {
  const users = new Map([
    [
      'user_maya',
      {
        id: 'user_maya',
        email: 'maya@example.com',
        username: 'maya',
        storage_used_bytes: '4096',
        storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
        created_at: new Date('2026-11-17T04:00:00.000Z'),
        updated_at: new Date('2026-11-17T04:00:00.000Z'),
      },
    ],
  ]);

  const photos = new Map();
  const albums = new Map();
  const albumPhotoMap = new Map();
  const objects = new Map();

  const app = createApp({
    authMiddleware: (_req, _res, next) => next(),
    getAuthFn: (req) => {
      const userId = req.header('x-test-user-id');
      return userId ? { userId } : { userId: null };
    },
    canFetchClerkProfile: false,
    usersRepo: {
      async findById(id) {
        return users.get(id) ?? null;
      },
      async ensureUser({ id }) {
        return users.get(id) ?? null;
      },
    },
    photosRepo: {
      async findReadyByIdsForUser({ userId, photoIds }) {
        const result = [];
        for (const id of photoIds) {
          const row = photos.get(id);
          if (row && row.user_id === userId && row.status === 'ready' && !row.is_trashed) {
            result.push(row);
          }
        }
        return result;
      },
    },
    albumsRepo: {
      async findByIdForUser({ albumId, userId }) {
        const album = albums.get(albumId);
        return album && album.user_id === userId ? album : null;
      },
      async listPhotosInAlbum({ albumId, userId }) {
        const ids = albumPhotoMap.get(albumId) ?? [];
        const rows = [];
        for (const id of ids) {
          const row = photos.get(id);
          if (row && row.user_id === userId && row.status === 'ready' && !row.is_trashed) {
            rows.push(row);
          }
        }
        return rows;
      },
    },
    storageService: {
      assertConfigured() {},
      async getObjectBuffer(key) {
        const buf = objects.get(key);
        if (!buf) {
          throw new Error(`Missing test object: ${key}`);
        }
        return buf;
      },
    },
  });

  return { app, photos, albums, albumPhotoMap, objects };
}

describe('Exports API routes (/api/exports)', () => {
  it('rejects unauthenticated requests to POST /api/exports/zip with 401 UNAUTHORIZED', async () => {
    const { app } = createExportsTestEnv();
    const res = await request(app)
      .post('/api/exports/zip')
      .send({ photoIds: ['photo_1'] });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('streams ZIP for photoIds and albums with EXIF GPS stripped by default and ownership/trash isolation', async () => {
    const { app, photos, albums, albumPhotoMap, objects } = createExportsTestEnv();

    const jpegWithExif = await sharp({
      create: {
        width: 100,
        height: 80,
        channels: 3,
        background: { r: 240, g: 120, b: 40 },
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

    const editedWebp = await sharp({
      create: {
        width: 80,
        height: 60,
        channels: 3,
        background: { r: 10, g: 200, b: 140 },
      },
    })
      .webp()
      .toBuffer();

    photos.set('p1', {
      id: 'p1',
      user_id: 'user_maya',
      status: 'ready',
      is_trashed: false,
      filename: 'sunset.jpg',
      original_key: 'originals/user_maya/p1.jpg',
      edited_key: 'edited/user_maya/p1.webp',
    });
    photos.set('p2', {
      id: 'p2',
      user_id: 'user_maya',
      status: 'ready',
      is_trashed: false,
      filename: 'sunset.jpg',
      original_key: 'originals/user_maya/p2.jpg',
      edited_key: null,
    });
    photos.set('p_trashed', {
      id: 'p_trashed',
      user_id: 'user_maya',
      status: 'ready',
      is_trashed: true,
      filename: 'trashed.jpg',
      original_key: 'originals/user_maya/trashed.jpg',
      edited_key: null,
    });
    photos.set('p_other', {
      id: 'p_other',
      user_id: 'user_alex',
      status: 'ready',
      is_trashed: false,
      filename: 'secret.jpg',
      original_key: 'originals/user_alex/p_other.jpg',
      edited_key: null,
    });

    objects.set('originals/user_maya/p1.jpg', jpegWithExif);
    objects.set('edited/user_maya/p1.webp', editedWebp);
    objects.set('originals/user_maya/p2.jpg', jpegWithExif);

    albums.set('alb_1', {
      id: 'alb_1',
      user_id: 'user_maya',
      title: 'Boracay Trip 2026',
      sort_preference: 'date_taken_desc',
    });
    albumPhotoMap.set('alb_1', ['p1', 'p2', 'p_trashed']);

    albums.set('alb_empty', {
      id: 'alb_empty',
      user_id: 'user_maya',
      title: 'Empty Album',
      sort_preference: 'date_taken_desc',
    });
    albumPhotoMap.set('alb_empty', ['p_trashed']);

    // 1. Export photoIds with original version & stripExif=true (default)
    const strippedRes = await request(app)
      .post('/api/exports/zip')
      .set('x-test-user-id', 'user_maya')
      .send({ photoIds: ['p1', 'p2', 'p_trashed', 'p_other'], version: 'original' })
      .buffer(true)
      .parse(binaryParser);

    expect(strippedRes.status).toBe(200);
    expect(strippedRes.headers['content-type']).toContain('application/zip');
    expect(strippedRes.headers['content-disposition']).toBe(
      'attachment; filename="photostudio-export.zip"'
    );
    expect(strippedRes.body.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));

    const strippedEntries = extractZipEntries(strippedRes.body);
    expect(strippedEntries.map((e) => e.filename)).toEqual(['sunset.jpg', 'sunset (2).jpg']);
    for (const item of strippedEntries) {
      const meta = await sharp(item.content).metadata();
      expect(meta.exif).toBeUndefined();
    }

    // 2. Export album with edited default & stripExif=false
    const albumRes = await request(app)
      .post('/api/exports/zip')
      .set('x-test-user-id', 'user_maya')
      .send({ albumId: 'alb_1', stripExif: false })
      .buffer(true)
      .parse(binaryParser);

    expect(albumRes.status).toBe(200);
    expect(albumRes.headers['content-disposition']).toBe(
      'attachment; filename="Boracay-Trip-2026.zip"'
    );
    const albumEntries = extractZipEntries(albumRes.body);
    expect(albumEntries.map((e) => e.filename)).toEqual(['sunset.webp', 'sunset.jpg']);
    const preservedMeta = await sharp(albumEntries[1].content).metadata();
    expect(preservedMeta.exif).toBeDefined();

    // 3. Reject empty album and cross-user / trashed photoIds
    const emptyAlbumRes = await request(app)
      .post('/api/exports/zip')
      .set('x-test-user-id', 'user_maya')
      .send({ albumId: 'alb_empty' });
    expect(emptyAlbumRes.status).toBe(400);
    expect(emptyAlbumRes.body.error.code).toBe('EXPORT_EMPTY');

    const forbiddenPhotosRes = await request(app)
      .post('/api/exports/zip')
      .set('x-test-user-id', 'user_maya')
      .send({ photoIds: ['p_other', 'p_trashed'] });
    expect(forbiddenPhotosRes.status).toBe(404);
  });
});
