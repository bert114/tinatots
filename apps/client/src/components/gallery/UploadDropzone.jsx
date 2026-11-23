import { MAX_BATCH_FILES } from '@photostudio/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2, Upload, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { validateClientPhotoFile } from '../../lib/format';

const UPLOAD_CONCURRENCY = 3;

export function UploadDropzone() {
  const inputId = useId();
  const inputRef = useRef(null);
  const api = useApiClient();
  const queryClient = useQueryClient();

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [batchError, setBatchError] = useState(null);
  const [items, setItems] = useState([]);

  function updateItem(id, patch) {
    setItems((prev) => prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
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

    setIsUploading(true);
    try {
      const { items: presigned } = await api.photos.presignBatch(
        validEntries.map((entry) => ({
          filename: entry.file.name,
          mimeType: entry.mimeType,
          sizeBytes: entry.file.size,
        }))
      );

      let cursor = 0;
      let anySucceeded = false;

      async function runWorker() {
        while (cursor < validEntries.length) {
          const index = cursor;
          cursor += 1;
          const entry = validEntries[index];
          const signed = presigned[index];

          try {
            updateItem(entry.id, { status: 'uploading', message: 'Uploading to storage...' });
            await api.photos.uploadBinary(signed, entry.file);

            updateItem(entry.id, { status: 'processing', message: 'Creating thumbnail...' });
            await api.photos.complete(signed.photoId);

            anySucceeded = true;
            updateItem(entry.id, { status: 'done', message: 'Ready' });
          } catch (err) {
            updateItem(entry.id, {
              status: 'error',
              message: err?.message ?? 'Upload failed',
            });
          }
        }
      }

      const workers = Array.from(
        { length: Math.min(UPLOAD_CONCURRENCY, validEntries.length) },
        () => runWorker()
      );
      await Promise.all(workers);

      if (anySucceeded) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['photos'] }),
          queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        ]);
      }
    } catch (err) {
      const message = err?.message ?? 'Unable to start upload';
      setBatchError(message);
      setItems((prev) =>
        prev.map((entry) =>
          entry.status === 'queued' ? { ...entry, status: 'error', message } : entry
        )
      );
    } finally {
      setIsUploading(false);
    }
  }

  function handleInputChange(event) {
    handleFiles(event.target.files);
    event.target.value = '';
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    if (!isUploading) {
      handleFiles(event.dataTransfer?.files);
    }
  }

  return (
    <section aria-label="Photo uploader" className="space-y-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-between gap-4 rounded-2xl border border-dashed p-5 transition-colors sm:flex-row ${
          isDragging
            ? 'border-sky-400 bg-sky-950/30'
            : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
        }`}
      >
        <div className="space-y-1 text-center sm:text-left">
          <p className="text-sm font-medium text-zinc-100">
            Upload JPEG, PNG, WebP, or HEIC photos
          </p>
          <p className="text-xs text-zinc-400">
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
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isUploading ? 'Uploading...' : 'Select Photos'}</span>
          </button>
        </div>
      </div>

      {batchError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-900/60 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{batchError}</span>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-300">
              Upload queue ({items.length})
            </span>
            {!isUploading ? (
              <button
                type="button"
                onClick={() => setItems([])}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            ) : null}
          </div>
          <ul className="space-y-1.5">
            {items.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-lg bg-zinc-950/60 px-3 py-1.5 text-xs"
              >
                <span className="truncate font-medium text-zinc-200">{entry.filename}</span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 ${
                    entry.status === 'done'
                      ? 'text-emerald-400'
                      : entry.status === 'error'
                        ? 'text-rose-400'
                        : 'text-sky-300'
                  }`}
                >
                  {entry.status === 'done' ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : entry.status === 'error' ? (
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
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
