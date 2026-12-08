import { MAX_BATCH_FILES } from '@photostudio/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { validateClientPhotoFile } from '../../lib/format';

const UPLOAD_CONCURRENCY = 3;
const MAX_FILENAME_LENGTH = 255;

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
  const batchTargetAlbumRef = useRef(targetAlbum);

  useEffect(() => {
    targetAlbumRef.current = targetAlbum;
  }, [targetAlbum]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const [isUploading, setIsUploading] = useState(false);
  const [isRetryingAlbumAttach, setIsRetryingAlbumAttach] = useState(false);
  const [batchRunId, setBatchRunId] = useState(0);
  const [batchError, setBatchError] = useState(null);
  const [albumAttachStatus, setAlbumAttachStatus] = useState(null);
  const [unattachedAlbum, setUnattachedAlbum] = useState(null);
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

  const mergeUnattachedIds = useCallback((album, nextIds) => {
    if (!album?.id || !nextIds.length) {
      return;
    }
    setUnattachedAlbum((prev) => {
      const existing = prev?.album?.id === album.id ? prev.photoIds : [];
      const merged = Array.from(new Set([...existing, ...nextIds]));
      return { album, photoIds: merged };
    });
  }, []);

  const runUploadBatch = useCallback(
    async (entriesToUpload, explicitTargetAlbum = null) => {
      if (entriesToUpload.length === 0 || isUploadingRef.current) {
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      isUploadingRef.current = true;
      const activeTargetAlbum = explicitTargetAlbum ?? targetAlbumRef.current;
      batchTargetAlbumRef.current = activeTargetAlbum;
      const uploadIds = new Set(entriesToUpload.map((entry) => entry.id));

      let didPresign = false;
      let anySucceeded = false;
      let anyEnteredProcessing = false;
      const completedPhotoIds = [];

      setBatchError(null);
      setAlbumAttachStatus(null);
      setBatchRunId((prev) => prev + 1);
      setIsUploading(true);
      try {
        const response = await api.photos.presignBatch(
          entriesToUpload.map((entry) => ({
            filename: entry.filename,
            mimeType: entry.mimeType,
            sizeBytes: entry.file.size,
          })),
          { signal: controller.signal }
        );
        const presigned = Array.isArray(response?.items) ? response.items : [];
        didPresign = true;

        let cursor = 0;

        async function runWorker() {
          while (cursor < entriesToUpload.length) {
            if (controller.signal.aborted) {
              return;
            }
            const index = cursor;
            cursor += 1;
            const entry = entriesToUpload[index];
            const signed = presigned[index];

            if (!signed?.uploadUrl || !signed?.photoId) {
              updateItem(entry.id, {
                status: 'error',
                message: 'Missing upload slot from server',
              });
              continue;
            }

            try {
              updateItem(entry.id, {
                status: 'uploading',
                progress: 0,
                message: 'Uploading to storage…',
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

              anyEnteredProcessing = true;
              updateItem(entry.id, {
                status: 'processing',
                progress: 100,
                message: 'Creating thumbnail…',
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

        if (activeTargetAlbum?.id && completedPhotoIds.length > 0) {
          if (controller.signal.aborted) {
            mergeUnattachedIds(activeTargetAlbum, completedPhotoIds);
            setBatchError(
              `Upload cancelled: ${completedPhotoIds.length} finished ${
                completedPhotoIds.length === 1 ? 'photo stayed' : 'photos stayed'
              } in Library (not added to "${activeTargetAlbum.title}").`
            );
          } else {
            try {
              await api.albums.addPhotos(activeTargetAlbum.id, completedPhotoIds, {
                signal: controller.signal,
              });
              setUnattachedAlbum((prev) => {
                if (!prev || prev.album.id !== activeTargetAlbum.id) {
                  return prev;
                }
                const attachedSet = new Set(completedPhotoIds);
                const remaining = prev.photoIds.filter((id) => !attachedSet.has(id));
                return remaining.length > 0 ? { album: prev.album, photoIds: remaining } : null;
              });
              setAlbumAttachStatus(
                `Added ${completedPhotoIds.length} ${
                  completedPhotoIds.length === 1 ? 'photo' : 'photos'
                } to "${activeTargetAlbum.title}".`
              );
            } catch (attachErr) {
              mergeUnattachedIds(activeTargetAlbum, completedPhotoIds);
              if (!controller.signal.aborted && !isAbortError(attachErr)) {
                const detail = attachErr?.message ? ` (${attachErr.message})` : '';
                setBatchError(
                  `Photos uploaded to Library, but could not be added to "${activeTargetAlbum.title}"${detail}.`
                );
              }
            }
          }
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
                ? { ...entry, status: 'error', message: 'Not started' }
                : entry
            )
          );
        }
      } finally {
        if (didPresign || anySucceeded || anyEnteredProcessing) {
          const invalidations = [queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })];
          if (anySucceeded || anyEnteredProcessing) {
            invalidations.push(queryClient.invalidateQueries({ queryKey: ['photos'] }));
          }
          if (anySucceeded && activeTargetAlbum?.id) {
            invalidations.push(
              queryClient.invalidateQueries({ queryKey: ['albums'] }),
              queryClient.invalidateQueries({ queryKey: ['album'] })
            );
          }
          await Promise.all(invalidations);
        }
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        isUploadingRef.current = false;
        setIsUploading(false);
      }
    },
    [api, mergeUnattachedIds, queryClient, updateItem]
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
      setAlbumAttachStatus(null);
      setUnattachedAlbum(null);
      const snapshotAlbum = targetAlbumRef.current;
      batchTargetAlbumRef.current = snapshotAlbum;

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
        const trimmedName = String(file?.name ?? '').trim();
        const id = `${Date.now()}-${index}-${trimmedName || 'file'}`;
        if (!trimmedName || trimmedName.length > MAX_FILENAME_LENGTH) {
          nextItems.push({
            id,
            filename: file?.name || 'Unnamed file',
            status: 'error',
            message: `Filename must be 1–${MAX_FILENAME_LENGTH} characters`,
          });
          return;
        }
        const check = validateClientPhotoFile(file);
        if (!check.valid) {
          nextItems.push({ id, filename: trimmedName, status: 'error', message: check.reason });
        } else {
          const entry = {
            id,
            filename: trimmedName,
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

      await runUploadBatch(validEntries, snapshotAlbum);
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
    await runUploadBatch(retryable, batchTargetAlbumRef.current);
  }, [items, runUploadBatch]);

  const handleRetryAlbumAttach = useCallback(async () => {
    if (isUploadingRef.current || isRetryingAlbumAttach || !unattachedAlbum?.photoIds?.length) {
      return;
    }
    const { album, photoIds } = unattachedAlbum;
    setIsRetryingAlbumAttach(true);
    setBatchError(null);
    try {
      await api.albums.addPhotos(album.id, photoIds);
      setUnattachedAlbum(null);
      setAlbumAttachStatus(
        `Added ${photoIds.length} ${photoIds.length === 1 ? 'photo' : 'photos'} to "${album.title}".`
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    } catch (attachErr) {
      const detail = attachErr?.message ? ` (${attachErr.message})` : '';
      setBatchError(
        `Could not add ${photoIds.length} ${
          photoIds.length === 1 ? 'photo' : 'photos'
        } to "${album.title}"${detail}.`
      );
    } finally {
      setIsRetryingAlbumAttach(false);
    }
  }, [api, isRetryingAlbumAttach, queryClient, unattachedAlbum]);

  const clearQueue = useCallback(() => {
    if (isUploadingRef.current) {
      return;
    }
    setItems([]);
    setBatchError(null);
    setAlbumAttachStatus(null);
    setUnattachedAlbum(null);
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
    isRetryingAlbumAttach,
    batchRunId,
    batchError,
    albumAttachStatus,
    unattachedAlbumCount: unattachedAlbum?.photoIds?.length ?? 0,
    unattachedAlbumTitle: unattachedAlbum?.album?.title ?? null,
    completedCount,
    cancelledCount,
    failedCount,
    retryableCount,
    handleFiles,
    handleCancelUpload,
    handleRetryFailed,
    handleRetryAlbumAttach,
    clearQueue,
    dismissAlbumStatus,
    dismissBatchError,
  };
}
