import { MAX_BATCH_FILES, MAX_UPLOAD_BYTES } from '@photostudio/shared';
import { AlertCircle, CheckCircle2, FolderPlus, Loader2, RotateCw, Upload, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { PeekingCapybaraCritters } from '../landing/StorybookIllustrations';
import { usePhotoUploadQueue } from './use-photo-upload-queue';

const MAX_UPLOAD_MB = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));

const QUOTA_ERROR_PATTERN = /quota|5\s*gb|storage\s*full|storage\s*limit/i;

function UploadDropzoneView({
  queue,
  pendingFilesBatch = null,
  onPendingFilesHandled,
  targetAlbum = null,
  onViewTrash = null,
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const dragDepthRef = useRef(0);
  const lastBatchIdRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const {
    items,
    isUploading,
    isRetryingAlbumAttach = false,
    batchError,
    albumAttachStatus,
    unattachedAlbumCount = 0,
    unattachedAlbumTitle = null,
    completedCount,
    cancelledCount = 0,
    failedCount,
    retryableCount,
    handleFiles,
    handleCancelUpload,
    handleRetryFailed,
    handleRetryAlbumAttach,
    clearQueue,
    dismissAlbumStatus,
    dismissBatchError,
  } = queue;

  useEffect(() => {
    if (!pendingFilesBatch?.files?.length || pendingFilesBatch.id === lastBatchIdRef.current) {
      return;
    }
    lastBatchIdRef.current = pendingFilesBatch.id;
    onPendingFilesHandled?.();
    handleFiles(pendingFilesBatch.files);
  }, [pendingFilesBatch, onPendingFilesHandled, handleFiles]);

  function handleInputChange(event) {
    handleFiles(event.target.files);
    event.target.value = '';
  }

  function handleDragEnter(event) {
    event.preventDefault();
    if (isUploading) {
      return;
    }
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(event) {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = isUploading ? 'none' : 'copy';
    }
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
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    handleFiles(event.dataTransfer?.files);
  }

  const idleSummaryParts = [];
  if (completedCount > 0) {
    idleSummaryParts.push(`${completedCount} ready`);
  }
  if (failedCount > 0) {
    idleSummaryParts.push(`${failedCount} failed`);
  }
  if (cancelledCount > 0) {
    idleSummaryParts.push(`${cancelledCount} cancelled`);
  }

  const queueAnnouncement =
    items.length === 0
      ? ''
      : isUploading
        ? `Uploading photos: ${completedCount} of ${items.length} ready.`
        : cancelledCount > 0 && failedCount > 0
          ? `Upload stopped: ${completedCount} of ${items.length} ready, ${failedCount} failed, ${cancelledCount} cancelled.`
          : cancelledCount > 0
            ? `Upload cancelled: ${completedCount} of ${items.length} ready, ${cancelledCount} cancelled.`
            : failedCount > 0
              ? `Upload finished: ${completedCount} of ${items.length} ready, ${failedCount} failed.`
              : `Upload finished: ${completedCount} of ${items.length} ready.`;

  return (
    <section aria-label="Photo uploader" className="space-y-3">
      {targetAlbum ? (
        <div
          role="note"
          className="flex items-center gap-2 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-3.5 py-2 text-xs font-bold text-[#6B1B3D]"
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
        className={`upload-dropzone-well flex flex-col items-center justify-between gap-4 rounded-[16px] border-[2.5px] border-[#C43670] p-5 transition-colors sm:flex-row ${
          isDragging && !isUploading
            ? 'border-solid bg-[#F3CC97]'
            : isUploading
              ? 'border-dashed bg-[#FBF4EB] opacity-80'
              : 'border-dashed bg-[#FBF4EB] hover:bg-[#FBD9E5]/60'
        }`}
      >
        <div className="flex items-center gap-3.5 text-center sm:text-left">
          <span
            aria-hidden="true"
            className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#C43670] bg-[#FBD9E5] text-[#C43670] sm:inline-flex"
          >
            <Upload className="h-5 w-5" />
          </span>
          <div className="space-y-0.5">
            <p className="text-sm font-extrabold text-[#6B1B3D]">
              Upload JPEG, PNG, WebP, or HEIC photos
            </p>
            <p className="text-xs font-semibold text-[#6B1B3D]">
              Drop files here or browse · up to {MAX_UPLOAD_MB} MB each and {MAX_BATCH_FILES} per batch inside your 5 GB vault.
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            multiple
            tabIndex={-1}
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
            className="bs-press-pill bs-btn-primary-shadow bs-focus inline-flex min-h-11 items-center gap-2 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-5 py-2.5 text-sm font-extrabold text-[#FBF4EB] hover:border-[#6B1B3D] hover:bg-[#6B1B3D] disabled:cursor-not-allowed disabled:opacity-50"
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
          className="flex items-center justify-between gap-2 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-semibold text-[#6B1B3D]"
        >
          <span>{albumAttachStatus}</span>
          <button
            type="button"
            aria-label="Dismiss album upload notice"
            onClick={dismissAlbumStatus}
            className="bs-press bs-focus inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBD9E5]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {batchError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-3.5 py-2.5 text-xs font-bold text-[#6B1B3D]"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{batchError}</span>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {unattachedAlbumCount > 0 && handleRetryAlbumAttach && !isUploading ? (
              <button
                type="button"
                disabled={isRetryingAlbumAttach}
                onClick={handleRetryAlbumAttach}
                className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F3CC97] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#E5B678] disabled:opacity-50"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isRetryingAlbumAttach
                    ? 'Adding…'
                    : unattachedAlbumTitle
                      ? `Retry Add to "${unattachedAlbumTitle}" (${unattachedAlbumCount})`
                      : `Retry Album Add (${unattachedAlbumCount})`}
                </span>
              </button>
            ) : null}
            {onViewTrash && QUOTA_ERROR_PATTERN.test(batchError) ? (
              <button
                type="button"
                onClick={onViewTrash}
                className="bs-press bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
              >
                View Trash
              </button>
            ) : null}
            {dismissBatchError ? (
              <button
                type="button"
                aria-label="Dismiss upload error"
                onClick={dismissBatchError}
                className="bs-press bs-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBD9E5]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {queueAnnouncement ? (
        <p role="status" aria-live="polite" className="sr-only">
          {queueAnnouncement}
        </p>
      ) : null}

      {items.length > 0 ? (
        <div className="overflow-hidden rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[2.5px] border-[#C43670] bg-[#F3CC97] px-3.5 py-2">
            <span className="bs-font-display tabular-nums text-sm font-semibold text-[#6B1B3D]">
              Upload queue ({items.length})
              {isUploading
                ? ` · ${completedCount}/${items.length} ready`
                : idleSummaryParts.length > 0
                  ? ` · ${idleSummaryParts.join(' · ')}`
                  : ''}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {isUploading ? (
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="bs-press bs-btn-primary-shadow bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#6B1B3D] bg-[#6B1B3D] px-3.5 py-2 text-xs font-bold text-[#FBF4EB] hover:border-[#C43670] hover:bg-[#C43670]"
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
                      className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5]"
                    >
                      <RotateCw className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Retry Failed ({retryableCount})</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={clearQueue}
                    className="bs-press bs-focus inline-flex min-h-11 items-center gap-1 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5]"
                  >
                    <X className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                </>
              )}
            </div>
          </div>
          <ul className="max-h-[42vh] overflow-y-auto">
            {items.map((entry) => {
              const showProgressBar =
                entry.status === 'uploading' || entry.status === 'processing';
              const pct =
                entry.status === 'processing' ? 100 : Math.max(0, Math.min(100, entry.progress ?? 0));
              return (
                <li
                  key={entry.id}
                  className="space-y-1.5 px-3.5 py-2 text-xs odd:bg-[#FBD9E5] even:bg-[#FBF4EB]"
                >
                  <div className="flex min-h-8 min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                    <span
                      title={entry.filename}
                      className="min-w-0 max-w-full flex-1 truncate font-bold text-[#6B1B3D]"
                    >
                      {entry.filename}
                    </span>
                    <span
                      className={`inline-flex max-w-full items-center gap-1.5 font-bold tabular-nums break-words ${
                        entry.status === 'done'
                          ? 'shrink-0 text-[#6B1B3D]'
                          : entry.status === 'error'
                            ? 'rounded-[10px] border-2 border-[#C43670] bg-[#C43670] px-2.5 py-0.5 text-[#FBF4EB]'
                            : entry.status === 'cancelled'
                              ? 'rounded-[10px] border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5 text-[#6B1B3D]'
                              : 'shrink-0 text-[#6B1B3D]'
                      }`}
                    >
                      {entry.status === 'done' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                      ) : entry.status === 'error' ? (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#FBF4EB]" aria-hidden="true" />
                      ) : entry.status === 'cancelled' ? (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                      ) : (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C43670] motion-reduce:animate-none" aria-hidden="true" />
                      )}
                      <span className="min-w-0 break-words">{entry.message}</span>
                    </span>
                  </div>
                  {showProgressBar ? (
                    <div
                      aria-hidden="true"
                      className="h-2.5 w-full overflow-hidden rounded-full border-2 border-[#C43670] bg-[#FBF4EB]"
                    >
                      <span
                        className="block h-full bg-[#C43670] transition-[width] duration-150 motion-reduce:transition-none"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="bs-striped-footer" aria-hidden="true">
            <PeekingCapybaraCritters className="bs-sticker-svg" />
          </div>
        </div>
      ) : null}
    </section>
  );
}

function StandaloneUploadDropzone(props) {
  const internalQueue = usePhotoUploadQueue({ targetAlbum: props.targetAlbum });
  return <UploadDropzoneView {...props} queue={internalQueue} />;
}

export function UploadDropzone({ uploadQueue = null, ...props }) {
  if (uploadQueue) {
    return <UploadDropzoneView {...props} queue={uploadQueue} />;
  }
  return <StandaloneUploadDropzone {...props} />;
}
