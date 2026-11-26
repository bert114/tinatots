import { useAuth } from '@clerk/react';
import {
  API_ENDPOINTS,
  completePhotoResponseSchema,
  deletePhotoResponseSchema,
  healthResponseSchema,
  listPhotosResponseSchema,
  meResponseSchema,
  permanentDeletePhotoResponseSchema,
  photoDetailResponseSchema,
  presignBatchResponseSchema,
  restorePhotoResponseSchema,
} from '@photostudio/shared';
import { useMemo } from 'react';
import { ApiClientError, createApiClient, uploadExternal } from './api-client';

export { ApiClientError, createApiClient, uploadExternal } from './api-client';

/** Builds the typed PhotoStudio REST endpoint facade over an Axios `apiClient`. */
export function createPhotoStudioApi(client = createApiClient()) {
  return {
    client,

    health: {
      check(config = {}) {
        return client.get(API_ENDPOINTS.HEALTH, {
          ...config,
          auth: false,
          responseSchema: healthResponseSchema,
        });
      },
    },

    auth: {
      async me(config = {}) {
        try {
          const data = await client.get(API_ENDPOINTS.AUTH_ME, {
            ...config,
            responseSchema: meResponseSchema,
          });
          return data.user;
        } catch (err) {
          if (err instanceof ApiClientError && err.status === 401) {
            return null;
          }
          throw err;
        }
      },
    },

    photos: {
      presignBatch(files, config = {}) {
        return client.post(
          API_ENDPOINTS.photosPresignBatch(),
          { files },
          { ...config, responseSchema: presignBatchResponseSchema }
        );
      },

      uploadBinary(presignItem, file, options = {}) {
        return uploadExternal({
          url: presignItem.uploadUrl,
          method: presignItem.method ?? 'POST',
          headers: presignItem.headers,
          fields: presignItem.fields,
          body: file,
          onUploadProgress: options.onUploadProgress,
          signal: options.signal,
        });
      },

      complete(photoId, config = {}) {
        return client.post(API_ENDPOINTS.photoComplete(photoId), undefined, {
          ...config,
          responseSchema: completePhotoResponseSchema,
        });
      },

      list(
        {
          limit = 60,
          offset = 0,
          trashed = false,
          q,
          dateMode,
          from,
          to,
          format,
          sizeBucket,
          orientation,
        } = {},
        config = {}
      ) {
        return client.get(
          API_ENDPOINTS.photosList({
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
          }),
          {
            ...config,
            responseSchema: listPhotosResponseSchema,
          }
        );
      },

      getById(photoId, config = {}) {
        return client.get(API_ENDPOINTS.photoById(photoId), {
          ...config,
          responseSchema: photoDetailResponseSchema,
        });
      },

      updateMetadata(photoId, patch, config = {}) {
        return client.patch(API_ENDPOINTS.photoById(photoId), patch, {
          ...config,
          responseSchema: photoDetailResponseSchema,
        });
      },

      softDelete(photoId, config = {}) {
        return client.delete(API_ENDPOINTS.photoById(photoId), {
          ...config,
          responseSchema: deletePhotoResponseSchema,
        });
      },

      restore(photoId, config = {}) {
        return client.post(API_ENDPOINTS.photoRestore(photoId), undefined, {
          ...config,
          responseSchema: restorePhotoResponseSchema,
        });
      },

      permanentDelete(photoId, config = {}) {
        return client.delete(API_ENDPOINTS.photoPermanentDelete(photoId), {
          ...config,
          responseSchema: permanentDeletePhotoResponseSchema,
        });
      },
    },
  };
}

/** React hook returning a memoized PhotoStudio Axios REST API client bound to Clerk `getToken`. */
export function useApiClient() {
  const { getToken } = useAuth();
  return useMemo(() => createPhotoStudioApi(createApiClient({ getToken })), [getToken]);
}

export function fetchHealth() {
  return createPhotoStudioApi().health.check();
}

export function fetchMe(getToken) {
  return createPhotoStudioApi(createApiClient({ getToken })).auth.me();
}

export function presignPhotoBatch(getToken, files) {
  return createPhotoStudioApi(createApiClient({ getToken })).photos.presignBatch(files);
}

export function uploadFileToPresignedUrl(presignItem, file, options) {
  return createPhotoStudioApi().photos.uploadBinary(presignItem, file, options);
}

export function completePhotoUpload(getToken, photoId) {
  return createPhotoStudioApi(createApiClient({ getToken })).photos.complete(photoId);
}

export function fetchPhotos(getToken, params) {
  return createPhotoStudioApi(createApiClient({ getToken })).photos.list(params);
}

export function softDeletePhoto(getToken, photoId) {
  return createPhotoStudioApi(createApiClient({ getToken })).photos.softDelete(photoId);
}

export function restorePhoto(getToken, photoId) {
  return createPhotoStudioApi(createApiClient({ getToken })).photos.restore(photoId);
}

export function permanentDeletePhoto(getToken, photoId) {
  return createPhotoStudioApi(createApiClient({ getToken })).photos.permanentDelete(photoId);
}

export function updatePhotoMetadata(getToken, photoId, patch) {
  return createPhotoStudioApi(createApiClient({ getToken })).photos.updateMetadata(photoId, patch);
}
