import {
  DEFAULT_QUOTA_BYTES,
  albumDetailResponseSchema,
  albumPhotosModifyResponseSchema,
  albumResponseSchema,
  deleteAlbumResponseSchema,
  listAlbumsResponseSchema,
} from '@photostudio/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';

function createAlbumsMemoryEnv() {
  const users = new Map();
  const photos = new Map();
  const albums = new Map();
  const albumPhotos = [];
  let albumCounter = 0;

  const usersRepo = {
    async findById(id) {
      return users.get(id) ?? null;
    },
    async ensureUser({ id, email, username }) {
      const existing = users.get(id);
      if (existing) {
        return existing;
      }
      const created = {
        id,
        email: email ?? null,
        username: username ?? null,
        storage_used_bytes: '0',
        storage_quota_bytes: String(DEFAULT_QUOTA_BYTES),
        created_at: new Date('2026-11-17T04:00:00.000Z'),
        updated_at: new Date('2026-11-17T04:00:00.000Z'),
      };
      users.set(id, created);
      return created;
    },
  };

  function enrichAlbum(album) {
    const activeEntries = albumPhotos
      .filter((entry) => entry.album_id === album.id)
      .map((entry) => ({ entry, photo: photos.get(entry.photo_id) }))
      .filter(
        ({ photo }) =>
          photo && photo.user_id === album.user_id && photo.status === 'ready' && !photo.is_trashed
      );

    let effectiveCover = null;
    if (album.cover_photo_id) {
      const match = activeEntries.find(({ photo }) => photo.id === album.cover_photo_id);
      if (match) {
        effectiveCover = match.photo.thumbnail_key;
      }
    }
    if (!effectiveCover && activeEntries.length > 0) {
      effectiveCover = activeEntries[0].photo.thumbnail_key;
    }

    return {
      ...album,
      photo_count: activeEntries.length,
      effective_cover_thumbnail_key: effectiveCover,
    };
  }

  const albumsRepo = {
    async listByUser({ userId }) {
      return [...albums.values()]
        .filter((a) => a.user_id === userId)
        .map(enrichAlbum);
    },
    async findByIdForUser({ albumId, userId }) {
      const album = albums.get(albumId);
      return album && album.user_id === userId ? enrichAlbum(album) : null;
    },
    async createAlbum({
      userId,
      title,
      description = null,
      customDate = null,
      coverPhotoId = null,
      sortPreference = 'date_taken_desc',
      photoIds = [],
    }) {
      albumCounter += 1;
      const now = new Date('2026-11-20T08:00:00.000Z');
      const album = {
        id: `album_${albumCounter}`,
        user_id: userId,
        title,
        description: description ? description : null,
        custom_date: customDate ? new Date(customDate) : null,
        cover_photo_id: coverPhotoId ?? null,
        sort_preference: sortPreference,
        created_at: now,
        updated_at: now,
      };
      albums.set(album.id, album);

      for (const pid of photoIds) {
        const photo = photos.get(pid);
        if (photo && photo.user_id === userId && photo.status === 'ready' && !photo.is_trashed) {
          albumPhotos.push({ album_id: album.id, photo_id: pid, position: 0, added_at: now });
        }
      }

      return enrichAlbum(album);
    },
    async updateById({ albumId, userId, patch }) {
      const album = albums.get(albumId);
      if (!album || album.user_id !== userId) {
        return null;
      }
      if (patch.title !== undefined) album.title = patch.title;
      if (patch.description !== undefined) album.description = patch.description || null;
      if (patch.customDate !== undefined) {
        album.custom_date = patch.customDate ? new Date(patch.customDate) : null;
      }
      if (patch.coverPhotoId !== undefined) album.cover_photo_id = patch.coverPhotoId;
      if (patch.sortPreference !== undefined) album.sort_preference = patch.sortPreference;
      album.updated_at = new Date('2026-11-20T09:00:00.000Z');
      return enrichAlbum(album);
    },
    async addPhotos({ albumId, userId, photoIds }) {
      const album = albums.get(albumId);
      if (!album || album.user_id !== userId) {
        return null;
      }
      let addedCount = 0;
      const now = new Date('2026-11-20T09:10:00.000Z');
      for (const pid of photoIds) {
        const photo = photos.get(pid);
        const exists = albumPhotos.some((ap) => ap.album_id === albumId && ap.photo_id === pid);
        if (
          !exists &&
          photo &&
          photo.user_id === userId &&
          photo.status === 'ready' &&
          !photo.is_trashed
        ) {
          albumPhotos.push({ album_id: albumId, photo_id: pid, position: 0, added_at: now });
          addedCount += 1;
        }
      }
      return { album: enrichAlbum(album), addedCount };
    },
    async removePhoto({ albumId, userId, photoId }) {
      const album = albums.get(albumId);
      if (!album || album.user_id !== userId) {
        return null;
      }
      const idx = albumPhotos.findIndex((ap) => ap.album_id === albumId && ap.photo_id === photoId);
      let removed = false;
      if (idx !== -1) {
        albumPhotos.splice(idx, 1);
        removed = true;
      }
      return { album: enrichAlbum(album), removed };
    },
    async listPhotosInAlbum({ albumId, userId, sortPreference = 'date_taken_desc' }) {
      const items = albumPhotos
        .filter((ap) => ap.album_id === albumId)
        .map((ap) => ({ ap, photo: photos.get(ap.photo_id) }))
        .filter(
          ({ photo }) =>
            photo && photo.user_id === userId && photo.status === 'ready' && !photo.is_trashed
        );

      items.sort((a, b) => {
        if (sortPreference === 'custom') {
          const posDiff = (a.ap.position ?? 0) - (b.ap.position ?? 0);
          if (posDiff !== 0) {
            return posDiff;
          }
          return a.ap.added_at - b.ap.added_at;
        }
        if (sortPreference === 'name_asc') {
          return a.photo.filename.localeCompare(b.photo.filename);
        }
        if (sortPreference === 'size_desc') {
          return b.photo.size_bytes - a.photo.size_bytes;
        }
        if (sortPreference === 'date_added_desc') {
          return b.ap.added_at - a.ap.added_at;
        }
        const aTaken = new Date(a.photo.captured_at ?? a.photo.created_at).getTime();
        const bTaken = new Date(b.photo.captured_at ?? b.photo.created_at).getTime();
        return bTaken - aTaken;
      });

      return items.map(({ photo }) => photo);
    },
    async reorderPhotos({ albumId, userId, photoIds }) {
      const album = albums.get(albumId);
      if (!album || album.user_id !== userId) {
        return null;
      }
      const activeIds = albumPhotos
        .filter((ap) => ap.album_id === albumId)
        .map((ap) => ap.photo_id)
        .filter((pid) => {
          const p = photos.get(pid);
          return p && p.user_id === userId && p.status === 'ready' && !p.is_trashed;
        });
      const activeSet = new Set(activeIds);
      for (const pid of photoIds) {
        if (!activeSet.has(pid)) {
          const err = new Error('One or more photos do not belong to this album');
          err.status = 400;
          err.code = 'INVALID_PHOTO_ORDER';
          throw err;
        }
      }
      const providedSet = new Set(photoIds);
      const orderedIds = [...photoIds, ...activeIds.filter((pid) => !providedSet.has(pid))];
      orderedIds.forEach((pid, idx) => {
        const entry = albumPhotos.find((ap) => ap.album_id === albumId && ap.photo_id === pid);
        if (entry) {
          entry.position = idx;
        }
      });
      album.sort_preference = 'custom';
      album.updated_at = new Date('2026-11-20T09:30:00.000Z');
      return enrichAlbum(album);
    },
    async deleteById({ albumId, userId, mode = 'album_only' }) {
      const album = albums.get(albumId);
      if (!album || album.user_id !== userId) {
        return null;
      }
      let trashedPhotosCount = 0;
      if (mode === 'with_photos_trash') {
        for (const ap of albumPhotos.filter((e) => e.album_id === albumId)) {
          const p = photos.get(ap.photo_id);
          if (p && p.user_id === userId && p.status === 'ready' && !p.is_trashed) {
            p.is_trashed = true;
            p.trashed_at = new Date('2026-11-20T10:00:00.000Z');
            trashedPhotosCount += 1;
          }
        }
      }
      for (let i = albumPhotos.length - 1; i >= 0; i -= 1) {
        if (albumPhotos[i].album_id === albumId) {
          albumPhotos.splice(i, 1);
        }
      }
      albums.delete(albumId);
      return { deleted: true, id: albumId, mode, trashedPhotosCount };
    },
  };

  const photosRepo = {
    async listReadyByUser({ userId, albumId, trashed = false }) {
      const isTrashed = Boolean(trashed);
      const matching = [...photos.values()].filter((p) => {
        if (p.user_id !== userId || p.status !== 'ready' || Boolean(p.is_trashed) !== isTrashed) {
          return false;
        }
        if (albumId === 'unassigned') {
          return !albumPhotos.some((ap) => ap.photo_id === p.id);
        }
        if (albumId) {
          return albumPhotos.some((ap) => ap.album_id === albumId && ap.photo_id === p.id);
        }
        return true;
      });
      return { photos: matching, total: matching.length };
    },
  };

  const storageService = {
    assertConfigured() {},
    async presignGet({ key }) {
      return `https://res.cloudinary.com/demo/image/upload/${key}`;
    },
  };

  return { users, photos, albums, albumPhotos, usersRepo, albumsRepo, photosRepo, storageService };
}

describe('Albums API routes (/api/albums)', () => {
  it('rejects unauthenticated requests with 401 UNAUTHORIZED', async () => {
    const env = createAlbumsMemoryEnv();
    const app = createApp({
      usersRepo: env.usersRepo,
      albumsRepo: env.albumsRepo,
      photosRepo: env.photosRepo,
      storageService: env.storageService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: null }),
    });

    const responses = await Promise.all([
      request(app).get('/api/albums'),
      request(app).post('/api/albums').send({ title: 'Trip' }),
      request(app).get('/api/albums/album_1'),
      request(app).patch('/api/albums/album_1').send({ title: 'New' }),
      request(app).post('/api/albums/album_1/photos').send({ photoIds: ['p1'] }),
      request(app).put('/api/albums/album_1/photos/order').send({ photoIds: ['p1'] }),
      request(app).delete('/api/albums/album_1/photos/p1'),
      request(app).delete('/api/albums/album_1'),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('supports create, cover fallback, rename/sort, add/remove photo, and album_only vs with_photos_trash deletion', async () => {
    const env = createAlbumsMemoryEnv();
    let currentUserId = 'user_alice';
    const app = createApp({
      usersRepo: env.usersRepo,
      albumsRepo: env.albumsRepo,
      photosRepo: env.photosRepo,
      storageService: env.storageService,
      authMiddleware: (_req, _res, next) => next(),
      getAuthFn: () => ({ userId: currentUserId, sessionClaims: {} }),
      canFetchClerkProfile: false,
    });

    const now = new Date('2026-11-18T00:00:00.000Z');
    env.photos.set('photo_b', {
      id: 'photo_b',
      user_id: 'user_alice',
      status: 'ready',
      original_key: 'originals/user_alice/b.jpg',
      edited_key: null,
      thumbnail_key: 'thumbnails/user_alice/b.webp',
      filename: 'zeta.jpg',
      mime_type: 'image/jpeg',
      size_bytes: 5000,
      edited_bytes: 0,
      width: 1000,
      height: 800,
      captured_at: new Date('2026-11-05T00:00:00.000Z'),
      caption: null,
      tags: [],
      is_trashed: false,
      trashed_at: null,
      created_at: now,
      updated_at: now,
    });
    env.photos.set('photo_a', {
      id: 'photo_a',
      user_id: 'user_alice',
      status: 'ready',
      original_key: 'originals/user_alice/a.jpg',
      edited_key: null,
      thumbnail_key: 'thumbnails/user_alice/a.webp',
      filename: 'alpha.jpg',
      mime_type: 'image/jpeg',
      size_bytes: 12000,
      edited_bytes: 0,
      width: 1000,
      height: 800,
      captured_at: new Date('2026-11-12T00:00:00.000Z'),
      caption: null,
      tags: [],
      is_trashed: false,
      trashed_at: null,
      created_at: now,
      updated_at: now,
    });

    // 1. Create album with custom date and photo_b -> cover falls back to photo_b
    const createRes = await request(app).post('/api/albums').send({
      title: 'Palawan',
      description: 'Island trip',
      customDate: '2026-11-10T00:00:00.000Z',
      photoIds: ['photo_b'],
    });
    expect(createRes.status).toBe(201);
    expect(albumResponseSchema.validate(createRes.body).error).toBeUndefined();
    expect(createRes.body.album).toMatchObject({
      title: 'Palawan',
      photoCount: 1,
      coverThumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumbnails/user_alice/b.webp',
    });
    const albumId = createRes.body.album.id;

    // 2. Add photo_a and check unassigned filter
    const unassignedBefore = await request(app).get('/api/photos?albumId=unassigned');
    expect(unassignedBefore.body.photos.map((p) => p.id)).toEqual(['photo_a']);

    const addRes = await request(app)
      .post(`/api/albums/${albumId}/photos`)
      .send({ photoIds: ['photo_a'] });
    expect(addRes.status).toBe(200);
    expect(albumPhotosModifyResponseSchema.validate(addRes.body).error).toBeUndefined();
    expect(addRes.body.addedCount).toBe(1);
    expect(addRes.body.album.photoCount).toBe(2);

    // 3. Customize title, cover, and sortPreference=name_asc
    const patchRes = await request(app).patch(`/api/albums/${albumId}`).send({
      title: 'Palawan 2026',
      coverPhotoId: 'photo_a',
      sortPreference: 'name_asc',
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.album.coverThumbnailUrl).toContain('thumbnails/user_alice/a.webp');

    const detailRes = await request(app).get(`/api/albums/${albumId}`);
    expect(detailRes.status).toBe(200);
    expect(albumDetailResponseSchema.validate(detailRes.body).error).toBeUndefined();
    expect(detailRes.body.photos.map((p) => p.filename)).toEqual(['alpha.jpg', 'zeta.jpg']);

    // 3b. Reorder album photos via PUT /api/albums/:id/photos/order and persist custom order
    const reorderRes = await request(app)
      .put(`/api/albums/${albumId}/photos/order`)
      .send({ photoIds: ['photo_b', 'photo_a'] });
    expect(reorderRes.status).toBe(200);
    expect(albumDetailResponseSchema.validate(reorderRes.body).error).toBeUndefined();
    expect(reorderRes.body.album.sortPreference).toBe('custom');
    expect(reorderRes.body.photos.map((p) => p.id)).toEqual(['photo_b', 'photo_a']);

    const customDetailRes = await request(app).get(`/api/albums/${albumId}`);
    expect(customDetailRes.status).toBe(200);
    expect(customDetailRes.body.photos.map((p) => p.id)).toEqual(['photo_b', 'photo_a']);

    const badReorderRes = await request(app)
      .put(`/api/albums/${albumId}/photos/order`)
      .send({ photoIds: ['photo_unknown'] });
    expect(badReorderRes.status).toBe(400);
    expect(badReorderRes.body.error.code).toBe('INVALID_PHOTO_ORDER');

    // 4. Cover fallback when cover photo is moved to Trash
    env.photos.get('photo_a').is_trashed = true;
    const listAfterTrashCover = await request(app).get('/api/albums');
    expect(listAlbumsResponseSchema.validate(listAfterTrashCover.body).error).toBeUndefined();
    expect(listAfterTrashCover.body.albums[0].photoCount).toBe(1);
    expect(listAfterTrashCover.body.albums[0].coverThumbnailUrl).toContain(
      'thumbnails/user_alice/b.webp'
    );
    env.photos.get('photo_a').is_trashed = false;

    // 5. Cross-user isolation
    currentUserId = 'user_bob';
    await env.usersRepo.ensureUser({ id: 'user_bob', email: 'bob@example.com', username: 'bob' });
    expect((await request(app).get(`/api/albums/${albumId}`)).status).toBe(404);
    expect((await request(app).delete(`/api/albums/${albumId}`)).status).toBe(404);

    // 6. Remove photo from album keeps photo in library
    currentUserId = 'user_alice';
    const remRes = await request(app).delete(`/api/albums/${albumId}/photos/photo_b`);
    expect(remRes.status).toBe(200);
    expect(remRes.body.removed).toBe(true);
    expect(env.photos.get('photo_b').is_trashed).toBe(false);

    // 7. Delete album_only keeps photo_a active
    const delOnlyRes = await request(app).delete(`/api/albums/${albumId}?mode=album_only`);
    expect(delOnlyRes.status).toBe(200);
    expect(deleteAlbumResponseSchema.validate(delOnlyRes.body).error).toBeUndefined();
    expect(delOnlyRes.body.trashedPhotosCount).toBe(0);
    expect(env.photos.get('photo_a').is_trashed).toBe(false);

    // 8. Create second album and delete with_photos_trash -> moves photo_a to Trash
    const secondAlbumRes = await request(app)
      .post('/api/albums')
      .send({ title: 'Temp', photoIds: ['photo_a'] });
    const delTrashRes = await request(app).delete(
      `/api/albums/${secondAlbumRes.body.album.id}?mode=with_photos_trash`
    );
    expect(delTrashRes.status).toBe(200);
    expect(delTrashRes.body.trashedPhotosCount).toBe(1);
    expect(env.photos.get('photo_a').is_trashed).toBe(true);
  });
});
