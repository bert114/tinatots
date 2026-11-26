import { createImageProcessor } from '../../services/media/image-processor.js';
import { createCloudinaryStorage } from '../../services/storage/cloudinary-storage.js';
import { createPhotosQueries } from './photos.queries.js';
import { createPhotoService } from './photos.service.js';

const defaultPhotoService = createPhotoService({
  photosQueries: createPhotosQueries(),
  objectStorage: createCloudinaryStorage(),
  imageProcessor: createImageProcessor(),
});

function resolvePhotoService(req) {
  return req.app?.locals?.deps?.photoService ?? defaultPhotoService;
}

export async function presignBatch(req, res) {
  const result = await resolvePhotoService(req).presignBatch({
    userId: req.auth.userId,
    files: req.body.files,
  });
  res.status(201).json(result);
}

export async function completeUpload(req, res) {
  const result = await resolvePhotoService(req).completeUpload({
    photoId: req.params.id,
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}

export async function listPhotos(req, res) {
  const { limit, offset, trashed, q, dateMode, from, to, format, sizeBucket, orientation } =
    req.validatedQuery ?? {};
  const result = await resolvePhotoService(req).listPhotos({
    userId: req.auth.userId,
    limit,
    offset,
    trashed,
    q,
    dateMode,
    from,
    to,
    format,
    sizeBucket,
    orientation,
  });
  res.status(200).json(result);
}

export async function getPhotoById(req, res) {
  const result = await resolvePhotoService(req).getPhotoById({
    photoId: req.params.id,
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}

export async function updatePhotoMetadata(req, res) {
  const result = await resolvePhotoService(req).updatePhotoMetadata({
    photoId: req.params.id,
    userId: req.auth.userId,
    patch: req.body,
  });
  res.status(200).json(result);
}

export async function softDeletePhoto(req, res) {
  const result = await resolvePhotoService(req).softDeletePhoto({
    photoId: req.params.id,
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}

export async function restorePhoto(req, res) {
  const result = await resolvePhotoService(req).restorePhoto({
    photoId: req.params.id,
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}

export async function permanentDeletePhoto(req, res) {
  const result = await resolvePhotoService(req).permanentDeletePhoto({
    photoId: req.params.id,
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}
