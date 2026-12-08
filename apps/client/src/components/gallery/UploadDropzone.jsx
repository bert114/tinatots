import { MAX_BATCH_FILES } from '@photostudio/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, FolderPlus, Loader2, RotateCw, Upload, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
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

export function UploadDropzone({
  pendingFilesBatch = null,
  onPendingFilesHandled,
  targetAlbum = null,
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const dragDepthRef = useRef(0);
  const lastBatchIdRef = useRef(null);
  const handleFilesRef = useRef(null);
  const abortControllerRef = useRef(null);
  const targetAlbumRef = useRef(targetAlbum);
  targetAlbumRef.current = targetAlbum;
  const api = useApiClient();
  const queryClient = useQueryClient();

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [batchError, setBatchError] = useState(null);
  const [albumAttachStatus, setAlbumAttachStatus] = useState(null);
  const [items, setItems] = useState([]);

  function updateItem(id, patch) {
    setItems((prev) => prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }

  async function runUploadBatch(entriesToUpload) {
    if (entriesToUpload.length === 0) {
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const activeTargetAlbum = targetAlbumRef.current;
    const uploadIds = new Set(entriesToUpload.map((entry) => entry.id));

    setBatchError(null);
    setAlbumAttachStatus(null);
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
            updateItem(entry.id, { status: 'uploading', message: 'Uploading to storage...' });
            await api.photos.uploadBinary(signed, entry.file, { signal: controller.signal });

            if (controller.signal.aborted) {
              updateItem(entry.id, { status: 'cancelled', message: 'Cancelled' });
              return;
            }

            updateItem(entry.id, { status: 'processing', message: 'Creating thumbnail...' });
            await api.photos.complete(signed.photoId, { signal: controller.signal });

            anySucceeded = true;
            completedPhotoIds.push(signed.photoId);
            updateItem(entry.id, { status: 'done', message: 'Ready' });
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
            setBatchError(
              attachErr?.message ??
                `Photos uploaded to Library, but could not be added to "${activeTargetAlbum.title}".`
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
      setIsUploading(false);
    }
  }

  async function handleFiles(fileList) {
    const selected = Array.from(fileList ?? []);
    if (selected.length === 0) {
      return;
    }

    setBatchError(null);
    if (selected.length > MAX_BATCH_FILES) {
      setBatchError(`Select at most ${MAX_BATCH_FILES} photos per upload batch.`);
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
          message: 'Queued',
        };
        nextItems.push(entry);
        validEntries.push(entry);
      }
    });

    setItems(nextItems);
    if (validEntries.length === 0) {
      return;
    }

    await runUploadBatch(validEntries);
  }

  function handleCancelUpload() {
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
  }

  async function handleRetryFailed() {
    if (isUploading) {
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
        retryIds.has(entry.id) ? { ...entry, status: 'queued', message: 'Queued' } : entry
      )
    );
    await runUploadBatch(retryable);
  }

  const retryableCount = items.filter(
    (entry) => (entry.status === 'error' || entry.status === 'cancelled') && entry.file
  ).length;

  handleFilesRef.current = handleFiles;

  useEffect(() => {
    if (!pendingFilesBatch?.files?.length || pendingFilesBatch.id === lastBatchIdRef.current) {
      return;
    }
    lastBatchIdRef.current = pendingFilesBatch.id;
    onPendingFilesHandled?.();
    handleFilesRef.current?.(pendingFilesBatch.files);
  }, [pendingFilesBatch, onPendingFilesHandled]);

  function handleInputChange(event) {
    handleFiles(event.target.files);
    event.target.value = '';
  }

  function handleDragEnter(event) {
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(event) {
    event.preventDefault();
  }

  function handleDragLeave(event) {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (!isUploading) {
      handleFiles(event.dataTransfer?.files);
    }
  }

  return (
    <section aria-label="Photo uploader" className="space-y-3">
      {targetAlbum ? (
        <div
          role="note"
          className="flex items-center gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-3.5 py-2 text-xs font-bold text-[#9B2656]"
        >
          <FolderPlus className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
          <span>{`Uploading into "${targetAlbum.title}"`}</span>
        </div>
      ) : null}

      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`upload-dropzone-well flex flex-col items-center justify-between gap-4 rounded-[22px] border-[2.5px] border-[#C43670] p-5 transition-colors sm:flex-row ${
          isDragging
            ? 'border-solid bg-[#F3CC97]'
            : 'border-dashed bg-[#FBF4EB] hover:bg-[#FBD9E5]/60'
        }`}
      >
        <div className="space-y-1 text-center sm:text-left">
          <p className="text-sm font-extrabold text-[#9B2656]">
            Upload JPEG, PNG, WebP, or HEIC photos
          </p>
          <p className="text-xs font-semibold text-[#9B2656]">
            Up to 20 MB per photo and 25 files per batch inside your 5 GB vault.
          </p>
        </div>

        <div>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
            aria-label="Upload photos"
            disabled={isUploading}
            onChange={handleInputChange}
            className="sr-only"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
            className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-2 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-5 py-2.5 text-sm font-bold text-[#FBF4EB] hover:bg-[#9B2656] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isUploading ? 'Uploading...' : 'Select Photos'}</span>
          </button>
        </div>
      </div>

      {albumAttachStatus ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-semibold text-[#9B2656]"
        >
          <span>{albumAttachStatus}</span>
          <button
            type="button"
            aria-label="Dismiss album upload notice"
            onClick={() => setAlbumAttachStatus(null)}
            className="bs-press bs-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#9B2656] hover:bg-[#FBD9E5]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {batchError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-3.5 py-2.5 text-xs font-bold text-[#9B2656]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
          <span>{batchError}</span>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div
          aria-live="polite"
          className="overflow-hidden rounded-[22px] border-[2.5px] border-[#C43670] bg-[#FBF4EB]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[2.5px] border-[#C43670] bg-[#F3CC97] px-3.5 py-2">
            <span className="bs-font-display tabular-nums text-sm font-semibold text-[#9B2656]">
              Upload queue ({items.length})
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {isUploading ? (
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#9B2656] px-3.5 py-2 text-xs font-bold text-[#FBF4EB] hover:bg-[#C43670]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              ) : (
                <>
                  {retryableCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleRetryFailed}
                      className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#9B2656] hover:bg-[#FBD9E5]"
                    >
                      <RotateCw className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Retry Failed ({retryableCount})</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setItems([]);
                      setBatchError(null);
                      setAlbumAttachStatus(null);
                    }}
                    className="bs-press bs-focus inline-flex min-h-11 items-center gap-1 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#9B2656] hover:bg-[#FBD9E5]"
                  >
                    <X className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                </>
              )}
            </div>
          </div>
          <ul>
            {items.map((entry) => (
              <li
                key={entry.id}
                className="flex min-h-11 min-w-0 items-center justify-between gap-3 px-3.5 py-2 text-xs odd:bg-[#FBD9E5] even:bg-[#FBF4EB]"
              >
                <span className="min-w-0 truncate font-bold text-[#9B2656]">{entry.filename}</span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 font-bold ${
                    entry.status === 'done'
                      ? 'text-[#9B2656]'
                      : entry.status === 'error'
                        ? 'rounded-full border-2 border-[#C43670] bg-[#F9C6D8] px-2.5 py-0.5 text-[#9B2656]'
                        : entry.status === 'cancelled'
                          ? 'rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5 text-[#9B2656]'
                          : 'text-[#9B2656]'
                  }`}
                >
                  {entry.status === 'done' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  ) : entry.status === 'error' || entry.status === 'cancelled' ? (
                    <AlertCircle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  ) : (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C43670] motion-reduce:animate-none" aria-hidden="true" />
                  )}
                  <span>{entry.message}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
