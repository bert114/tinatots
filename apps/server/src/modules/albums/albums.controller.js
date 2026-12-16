import { createCloudinaryStorage } from '../../services/storage/cloudinary-storage.js';
import { createAlbumsQueries } from './albums.queries.js';
import { createAlbumService } from './albums.service.js';

const defaultAlbumService = createAlbumService({
  albumsQueries: createAlbumsQueries(),
  objectStorage: createCloudinaryStorage(),
});

function resolveAlbumService(req) {
  return req.app?.locals?.deps?.albumService ?? defaultAlbumService;
}

export async function listAlbums(req, res) {
  const result = await resolveAlbumService(req).listAlbums({
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}

export async function createAlbum(req, res) {
  const result = await resolveAlbumService(req).createAlbum({
    userId: req.auth.userId,
    payload: req.body,
  });
  res.status(201).json(result);
}

export async function getAlbumDetail(req, res) {
  const result = await resolveAlbumService(req).getAlbumDetail({
    albumId: req.params.id,
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}

export async function updateAlbum(req, res) {
  const result = await resolveAlbumService(req).updateAlbum({
    albumId: req.params.id,
    userId: req.auth.userId,
    patch: req.body,
  });
  res.status(200).json(result);
}

export async function addAlbumPhotos(req, res) {
  const result = await resolveAlbumService(req).addPhotos({
    albumId: req.params.id,
    userId: req.auth.userId,
    photoIds: req.body.photoIds,
  });
  res.status(200).json(result);
}

export async function removeAlbumPhoto(req, res) {
  const result = await resolveAlbumService(req).removePhoto({
    albumId: req.params.id,
    userId: req.auth.userId,
    photoId: req.params.photoId,
  });
  res.status(200).json(result);
}

export async function reorderAlbumPhotos(req, res) {
  const result = await resolveAlbumService(req).reorderPhotos({
    albumId: req.params.id,
    userId: req.auth.userId,
    photoIds: req.body.photoIds,
  });
  res.status(200).json(result);
}

export async function deleteAlbum(req, res) {
  const { mode } = req.validatedQuery ?? {};
  const result = await resolveAlbumService(req).deleteAlbum({
    albumId: req.params.id,
    userId: req.auth.userId,
    mode,
  });
  res.status(200).json(result);
}
