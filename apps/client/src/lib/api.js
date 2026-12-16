import { useAuth } from '@clerk/react';
import {
  API_ENDPOINTS,
  albumDetailResponseSchema,
  albumPhotosModifyResponseSchema,
  albumResponseSchema,
  completePhotoResponseSchema,
  deleteAlbumResponseSchema,
  deletePhotoResponseSchema,
  editorStateResponseSchema,
  healthResponseSchema,
  listAlbumsResponseSchema,
  listPhotosResponseSchema,
  listShareLinksResponseSchema,
  listTogetherSignalsResponseSchema,
  meResponseSchema,
  permanentDeletePhotoResponseSchema,
  photoDetailResponseSchema,
  presignBatchResponseSchema,
  publicShareResponseSchema,
  restorePhotoResponseSchema,
  savePhotoVersionResponseSchema,
  sendTogetherSignalResponseSchema,
  shareLinkResponseSchema,
  togetherGuestStatusResponseSchema,
  togetherInviteInfoResponseSchema,
  togetherJoinRequestResponseSchema,
  togetherLeaveResponseSchema,
  togetherParticipantUpdateResponseSchema,
  togetherRoomResponseSchema,
  togetherTimeResponseSchema,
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
          albumId,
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
            albumId,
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

      getEditor(photoId, config = {}) {
        return client.get(API_ENDPOINTS.photoEditor(photoId), {
          ...config,
          responseSchema: editorStateResponseSchema,
        });
      },

      saveEditor(photoId, payload, config = {}) {
        return client.put(API_ENDPOINTS.photoEditor(photoId), payload, {
          ...config,
          responseSchema: editorStateResponseSchema,
        });
      },

      saveVersion(photoId, payload, config = {}) {
        return client.post(API_ENDPOINTS.photoSaveVersion(photoId), payload, {
          ...config,
          responseSchema: savePhotoVersionResponseSchema,
        });
      },

      downloadBlob(photoId, { version = 'edited', stripExif = true } = {}, config = {}) {
        return client.get(API_ENDPOINTS.photoDownload(photoId, { version, stripExif }), {
          ...config,
          responseType: 'blob',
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

    albums: {
      list(config = {}) {
        return client.get(API_ENDPOINTS.albumsList(), {
          ...config,
          responseSchema: listAlbumsResponseSchema,
        });
      },

      create(payload, config = {}) {
        return client.post(API_ENDPOINTS.albumsList(), payload, {
          ...config,
          responseSchema: albumResponseSchema,
        });
      },

      getById(albumId, config = {}) {
        return client.get(API_ENDPOINTS.albumById(albumId), {
          ...config,
          responseSchema: albumDetailResponseSchema,
        });
      },

      update(albumId, patch, config = {}) {
        return client.patch(API_ENDPOINTS.albumById(albumId), patch, {
          ...config,
          responseSchema: albumResponseSchema,
        });
      },

      addPhotos(albumId, photoIds, config = {}) {
        return client.post(
          API_ENDPOINTS.albumPhotos(albumId),
          { photoIds },
          {
            ...config,
            responseSchema: albumPhotosModifyResponseSchema,
          }
        );
      },

      removePhoto(albumId, photoId, config = {}) {
        return client.delete(API_ENDPOINTS.albumPhotoById(albumId, photoId), {
          ...config,
          responseSchema: albumPhotosModifyResponseSchema,
        });
      },

      reorderPhotos(albumId, photoIds, config = {}) {
        return client.put(
          API_ENDPOINTS.albumPhotosOrder(albumId),
          { photoIds },
          {
            ...config,
            responseSchema: albumDetailResponseSchema,
          }
        );
      },

      remove(albumId, { mode = 'album_only' } = {}, config = {}) {
        return client.delete(API_ENDPOINTS.albumDelete(albumId, { mode }), {
          ...config,
          responseSchema: deleteAlbumResponseSchema,
        });
      },
    },

    exports: {
      downloadZip(payload, config = {}) {
        return client.post(API_ENDPOINTS.exportsZip(), payload, {
          ...config,
          responseType: 'blob',
        });
      },
    },

    shares: {
      create(payload, config = {}) {
        return client.post(API_ENDPOINTS.sharesList(), payload, {
          ...config,
          responseSchema: shareLinkResponseSchema,
        });
      },

      list(filters = {}, config = {}) {
        return client.get(API_ENDPOINTS.sharesList(filters), {
          ...config,
          responseSchema: listShareLinksResponseSchema,
        });
      },

      revoke(id, config = {}) {
        return client.delete(API_ENDPOINTS.shareById(id), {
          ...config,
          responseSchema: shareLinkResponseSchema,
        });
      },

      getPublic(token, config = {}) {
        return client.get(API_ENDPOINTS.sharePublicInfo(token), {
          ...config,
          auth: false,
          responseSchema: publicShareResponseSchema,
        });
      },

      unlockPublic(token, pin, config = {}) {
        return client.post(
          API_ENDPOINTS.sharePublicUnlock(token),
          { pin },
          {
            ...config,
            auth: false,
            responseSchema: publicShareResponseSchema,
          }
        );
      },
    },

    together: {
      getServerTime(config = {}) {
        return client.get(API_ENDPOINTS.togetherTime(), {
          ...config,
          auth: false,
          responseSchema: togetherTimeResponseSchema,
        });
      },

      createRoom(payload = {}, config = {}) {
        return client.post(API_ENDPOINTS.togetherRooms(), payload, {
          ...config,
          responseSchema: togetherRoomResponseSchema,
        });
      },

      getRoom(roomId, config = {}) {
        return client.get(API_ENDPOINTS.togetherRoomById(roomId), {
          ...config,
          responseSchema: togetherRoomResponseSchema,
        });
      },

      revokeInvite(roomId, config = {}) {
        return client.post(API_ENDPOINTS.togetherRoomRevoke(roomId), undefined, {
          ...config,
          responseSchema: togetherRoomResponseSchema,
        });
      },

      decideRequest(roomId, requestId, decision, config = {}) {
        return client.post(
          API_ENDPOINTS.togetherRoomDecision(roomId, requestId),
          { decision },
          {
            ...config,
            responseSchema: togetherRoomResponseSchema,
          }
        );
      },

      endRoom(roomId, config = {}) {
        return client.post(API_ENDPOINTS.togetherRoomEnd(roomId), undefined, {
          ...config,
          responseSchema: togetherRoomResponseSchema,
        });
      },

      getInvite(token, config = {}) {
        return client.get(API_ENDPOINTS.togetherInviteInfo(token), {
          ...config,
          auth: false,
          responseSchema: togetherInviteInfoResponseSchema,
        });
      },

      submitJoinRequest(token, guestName, config = {}) {
        return client.post(
          API_ENDPOINTS.togetherInviteJoinRequest(token),
          { guestName },
          {
            ...config,
            auth: false,
            responseSchema: togetherJoinRequestResponseSchema,
          }
        );
      },

      getGuestStatus(token, config = {}) {
        // Optional Clerk identity lets the owner reopen their own invite. Guests
        // need only the browser's HttpOnly cookie after requesting admission.
        return client.get(API_ENDPOINTS.togetherInviteStatus(token), {
          ...config,
          responseSchema: togetherGuestStatusResponseSchema,
        });
      },

      leaveRoom(roomId, config = {}) {
        return client.post(API_ENDPOINTS.togetherRoomLeave(roomId), undefined, {
          ...config,
          auth: false,
          responseSchema: togetherLeaveResponseSchema,
        });
      },

      updateScene(roomId, payload, config = {}) {
        return client.patch(API_ENDPOINTS.togetherRoomScene(roomId), payload, {
          ...config,
          responseSchema: togetherRoomResponseSchema,
        });
      },

      updateParticipant(roomId, payload, { isGuest = false, ...config } = {}) {
        return client.patch(API_ENDPOINTS.togetherRoomParticipant(roomId), payload, {
          ...config,
          auth: !isGuest,
          responseSchema: togetherParticipantUpdateResponseSchema,
        });
      },

      cancelCountdown(roomId, { isGuest = false, ...config } = {}) {
        return client.post(API_ENDPOINTS.togetherRoomCaptureCancel(roomId), undefined, {
          ...config,
          auth: !isGuest,
          responseSchema: togetherParticipantUpdateResponseSchema,
        });
      },

      submitShot(roomId, payload, { isGuest = false, ...config } = {}) {
        return client.post(API_ENDPOINTS.togetherRoomCaptureShot(roomId), payload, {
          ...config,
          auth: !isGuest,
          responseSchema: togetherParticipantUpdateResponseSchema,
        });
      },

      retakeReview(roomId, payload, { isGuest = false, ...config } = {}) {
        return client.post(API_ENDPOINTS.togetherRoomReviewRetake(roomId), payload, {
          ...config,
          auth: !isGuest,
          responseSchema: togetherParticipantUpdateResponseSchema,
        });
      },

      approveResult(roomId, payload, { isGuest = false, ...config } = {}) {
        return client.post(API_ENDPOINTS.togetherRoomReviewApprove(roomId), payload, {
          ...config,
          auth: !isGuest,
          responseSchema: togetherParticipantUpdateResponseSchema,
        });
      },

      sendSignal(roomId, payload, { isGuest = false, ...config } = {}) {
        return client.post(API_ENDPOINTS.togetherRoomSignals(roomId), payload, {
          ...config,
          auth: !isGuest,
          responseSchema: sendTogetherSignalResponseSchema,
        });
      },

      pollSignals(roomId, { afterSeq = 0, isGuest = false, ...config } = {}) {
        return client.get(API_ENDPOINTS.togetherRoomSignals(roomId, { afterSeq }), {
          ...config,
          auth: !isGuest,
          responseSchema: listTogetherSignalsResponseSchema,
        });
      },

      reportInterruption(roomId, { isGuest = false, ...config } = {}) {
        return client.post(API_ENDPOINTS.togetherRoomInterrupt(roomId), undefined, {
          ...config,
          auth: !isGuest,
          responseSchema: togetherParticipantUpdateResponseSchema,
        });
      },

      resumeFromInterruption(roomId, { isGuest = false, ...config } = {}) {
        return client.post(API_ENDPOINTS.togetherRoomResume(roomId), undefined, {
          ...config,
          auth: !isGuest,
          responseSchema: togetherParticipantUpdateResponseSchema,
        });
      },

      updatePosePrompt(roomId, payload, { isGuest = false, ...config } = {}) {
        return client.patch(API_ENDPOINTS.togetherRoomPosePrompt(roomId), payload, {
          ...config,
          auth: !isGuest,
          responseSchema: togetherParticipantUpdateResponseSchema,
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
