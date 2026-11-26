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
  const {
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
    albumId,
  } = req.validatedQuery ?? {};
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
    albumId,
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

export async function getEditorState(req, res) {
  const result = await resolvePhotoService(req).getEditorState({
    photoId: req.params.id,
    userId: req.auth.userId,
  });
  res.status(200).json(result);
}

export async function saveEditorState(req, res) {
  const result = await resolvePhotoService(req).saveEditorState({
    photoId: req.params.id,
    userId: req.auth.userId,
    adjustments: req.body.adjustments,
    layers: req.body.layers,
  });
  res.status(200).json(result);
}

export async function savePhotoVersion(req, res) {
  const result = await resolvePhotoService(req).savePhotoVersion({
    photoId: req.params.id,
    userId: req.auth.userId,
    payload: req.body,
  });
  res.status(200).json(result);
}

export async function downloadPhoto(req, res) {
  const { version, stripExif } = req.validatedQuery ?? {};
  const result = await resolvePhotoService(req).getDownloadPayload({
    photoId: req.params.id,
    userId: req.auth.userId,
    version,
    stripExif,
  });
  const safeName = String(result.filename || 'photo').replace(/["\r\n\\]/g, '_');
  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).send(result.buffer);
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
