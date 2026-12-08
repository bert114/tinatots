import { MAX_BATCH_FILES } from '@photostudio/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { validateClientPhotoFile } from '../../lib/format';

const UPLOAD_CONCURRENCY = 3;

function isAbortError(err) {
  return (
    err?.name === 'AbortError' ||
    err?.name === 'CanceledError' ||
    err?.code === 'ERR_CANCELED'
  );
}

/**
 * Owns batch upload state and AbortController outside the Upload popover so
 * closing the popover mid-batch never orphans active uploads or loses Cancel.
 */
export function usePhotoUploadQueue({ targetAlbum = null } = {}) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const abortControllerRef = useRef(null);
  const isUploadingRef = useRef(false);
  const targetAlbumRef = useRef(targetAlbum);
  targetAlbumRef.current = targetAlbum;

  const [isUploading, setIsUploading] = useState(false);
  const [batchRunId, setBatchRunId] = useState(0);
  const [batchError, setBatchError] = useState(null);
  const [albumAttachStatus, setAlbumAttachStatus] = useState(null);
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (!isUploading) {
      return undefined;
    }
    function handleBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isUploading]);

  const updateItem = useCallback((id, patch) => {
    setItems((prev) => prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }, []);

  const runUploadBatch = useCallback(
    async (entriesToUpload) => {
      if (entriesToUpload.length === 0 || isUploadingRef.current) {
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      isUploadingRef.current = true;
      const activeTargetAlbum = targetAlbumRef.current;
      const uploadIds = new Set(entriesToUpload.map((entry) => entry.id));

      setBatchError(null);
      setAlbumAttachStatus(null);
      setBatchRunId((prev) => prev + 1);
      setIsUploading(true);
      try {
        const { items: presigned } = await api.photos.presignBatch(
          entriesToUpload.map((entry) => ({
            filename: entry.file.name,
            mimeType: entry.mimeType,
            sizeBytes: entry.file.size,
          })),
          { signal: controller.signal }
        );

        let cursor = 0;
        let anySucceeded = false;
        const completedPhotoIds = [];

        async function runWorker() {
          while (cursor < entriesToUpload.length) {
            if (controller.signal.aborted) {
              return;
            }
            const index = cursor;
            cursor += 1;
            const entry = entriesToUpload[index];
            const signed = presigned[index];

            try {
              updateItem(entry.id, {
                status: 'uploading',
                progress: 0,
                message: 'Uploading to storage...',
              });
              await api.photos.uploadBinary(signed, entry.file, {
                signal: controller.signal,
                onUploadProgress: (progressEvent) => {
                  const loaded = progressEvent?.loaded ?? 0;
                  const total = progressEvent?.total || entry.file.size || 0;
                  if (total > 0 && !controller.signal.aborted) {
                    const pct = Math.max(0, Math.min(99, Math.round((loaded / total) * 100)));
                    updateItem(entry.id, { progress: pct, message: `Uploading ${pct}%` });
                  }
                },
              });

              if (controller.signal.aborted) {
                updateItem(entry.id, { status: 'cancelled', message: 'Cancelled' });
                return;
              }

              updateItem(entry.id, {
                status: 'processing',
                progress: 100,
                message: 'Creating thumbnail...',
              });
              await api.photos.complete(signed.photoId, { signal: controller.signal });

              anySucceeded = true;
              completedPhotoIds.push(signed.photoId);
              updateItem(entry.id, { status: 'done', progress: 100, message: 'Ready' });
            } catch (err) {
              if (controller.signal.aborted || isAbortError(err)) {
                updateItem(entry.id, { status: 'cancelled', message: 'Cancelled' });
              } else {
                updateItem(entry.id, {
                  status: 'error',
                  message: err?.message ?? 'Upload failed',
                });
              }
            }
          }
        }

        const workers = Array.from(
          { length: Math.min(UPLOAD_CONCURRENCY, entriesToUpload.length) },
          () => runWorker()
        );
        await Promise.all(workers);

        if (activeTargetAlbum?.id && completedPhotoIds.length > 0 && !controller.signal.aborted) {
          try {
            await api.albums.addPhotos(activeTargetAlbum.id, completedPhotoIds, {
              signal: controller.signal,
            });
            setAlbumAttachStatus(
              `Added ${completedPhotoIds.length} ${
                completedPhotoIds.length === 1 ? 'photo' : 'photos'
              } to "${activeTargetAlbum.title}".`
            );
          } catch (attachErr) {
            if (!controller.signal.aborted && !isAbortError(attachErr)) {
              const detail = attachErr?.message ? ` (${attachErr.message})` : '';
              setBatchError(
                `Photos uploaded to Library, but could not be added to "${activeTargetAlbum.title}"${detail}.`
              );
            }
          }
        }

        if (anySucceeded) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['photos'] }),
            queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
            ...(activeTargetAlbum?.id
              ? [
                  queryClient.invalidateQueries({ queryKey: ['albums'] }),
                  queryClient.invalidateQueries({ queryKey: ['album'] }),
                ]
              : []),
          ]);
        }
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) {
          setItems((prev) =>
            prev.map((entry) =>
              uploadIds.has(entry.id) &&
              (entry.status === 'queued' ||
                entry.status === 'uploading' ||
                entry.status === 'processing')
                ? { ...entry, status: 'cancelled', message: 'Cancelled' }
                : entry
            )
          );
        } else {
          const message = err?.message ?? 'Unable to start upload';
          setBatchError(message);
          setItems((prev) =>
            prev.map((entry) =>
              uploadIds.has(entry.id) && entry.status === 'queued'
                ? { ...entry, status: 'error', message }
                : entry
            )
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        isUploadingRef.current = false;
        setIsUploading(false);
      }
    },
    [api, queryClient, updateItem]
  );

  const handleFiles = useCallback(
    async (fileList) => {
      const selected = Array.from(fileList ?? []);
      if (selected.length === 0) {
        return;
      }

      if (isUploadingRef.current) {
        setBatchError(
          'An upload batch is already running. Wait for it to finish or cancel it before adding more photos.'
        );
        return;
      }

      setBatchError(null);
      if (selected.length > MAX_BATCH_FILES) {
        setBatchRunId((prev) => prev + 1);
        setBatchError(
          `Select at most ${MAX_BATCH_FILES} photos per upload batch (you selected ${selected.length}).`
        );
        return;
      }

      const nextItems = [];
      const validEntries = [];

      selected.forEach((file, index) => {
        const check = validateClientPhotoFile(file);
        const id = `${Date.now()}-${index}-${file.name}`;
        if (!check.valid) {
          nextItems.push({ id, filename: file.name, status: 'error', message: check.reason });
        } else {
          const entry = {
            id,
            filename: file.name,
            file,
            mimeType: check.mimeType,
            status: 'queued',
            progress: 0,
            message: 'Queued',
          };
          nextItems.push(entry);
          validEntries.push(entry);
        }
      });

      setItems(nextItems);
      if (validEntries.length === 0) {
        setBatchRunId((prev) => prev + 1);
        return;
      }

      await runUploadBatch(validEntries);
    },
    [runUploadBatch]
  );

  const handleCancelUpload = useCallback(() => {
    abortControllerRef.current?.abort();
    setItems((prev) =>
      prev.map((entry) =>
        entry.status === 'queued' ||
        entry.status === 'uploading' ||
        entry.status === 'processing'
          ? { ...entry, status: 'cancelled', message: 'Cancelled' }
          : entry
      )
    );
  }, []);

  const handleRetryFailed = useCallback(async () => {
    if (isUploadingRef.current) {
      return;
    }
    const retryable = items.filter(
      (entry) => (entry.status === 'error' || entry.status === 'cancelled') && entry.file
    );
    if (retryable.length === 0) {
      return;
    }
    const retryIds = new Set(retryable.map((entry) => entry.id));
    setItems((prev) =>
      prev.map((entry) =>
        retryIds.has(entry.id)
          ? { ...entry, status: 'queued', progress: 0, message: 'Queued' }
          : entry
      )
    );
    await runUploadBatch(retryable);
  }, [items, runUploadBatch]);

  const clearQueue = useCallback(() => {
    if (isUploadingRef.current) {
      return;
    }
    setItems([]);
    setBatchError(null);
    setAlbumAttachStatus(null);
  }, []);

  const dismissAlbumStatus = useCallback(() => {
    setAlbumAttachStatus(null);
  }, []);

  const dismissBatchError = useCallback(() => {
    setBatchError(null);
  }, []);

  const completedCount = items.filter((entry) => entry.status === 'done').length;
  const cancelledCount = items.filter((entry) => entry.status === 'cancelled').length;
  const retryableCount = items.filter(
    (entry) => (entry.status === 'error' || entry.status === 'cancelled') && entry.file
  ).length;
  const failedCount = items.filter((entry) => entry.status === 'error').length;

  return {
    items,
    isUploading,
    batchRunId,
    batchError,
    albumAttachStatus,
    completedCount,
    cancelledCount,
    failedCount,
    retryableCount,
    handleFiles,
    handleCancelUpload,
    handleRetryFailed,
    clearQueue,
    dismissAlbumStatus,
    dismissBatchError,
  };
}
