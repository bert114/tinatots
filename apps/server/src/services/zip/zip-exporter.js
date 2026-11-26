import { MIME_TO_EXTENSION } from '@photostudio/shared';
import { ZipArchive } from 'archiver';

/** Sanitizes a single archive entry filename and deduplicates collisions case-insensitively. */
export function buildUniqueZipEntryName(rawFilename, usedNames, ext = 'jpg') {
  const safeBaseRaw = String(rawFilename || 'photo')
    .replace(/[/\\]+/g, '_')
    .replace(/\.[a-zA-Z0-9]+$/, '')
    .replace(/[^\w.\- ()]/g, '_')
    .trim();
  const baseName = safeBaseRaw || 'photo';
  const safeExt = String(ext || 'jpg').replace(/[^a-zA-Z0-9]/g, '') || 'jpg';

  let candidate = `${baseName}.${safeExt}`;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${baseName} (${counter}).${safeExt}`;
    counter += 1;
  }

  usedNames.add(candidate.toLowerCase());
  return candidate;
}

/** Creates a streaming sequential ZIP exporter wired with EXIF/GPS stripping. */
export function createZipExporter({
  imageProcessor,
  createArchive = () => new ZipArchive({ zlib: { level: 1 } }),
} = {}) {
  return {
    async streamZipToResponse({
      res,
      entries,
      fetchBufferFn,
      stripExif = true,
      onCloseSource,
    }) {
      const archive = createArchive();
      const usedNames = new Set();
      let aborted = false;

      const finishPromise = new Promise((resolve, reject) => {
        res.on('close', () => {
          if (!res.writableEnded) {
            aborted = true;
            archive.abort?.();
            resolve();
          }
        });
        res.on('finish', resolve);
        archive.on('warning', (err) => {
          if (err?.code !== 'ENOENT') {
            reject(err);
          }
        });
        archive.on('error', reject);
      });

      if (onCloseSource) {
        onCloseSource(() => {
          aborted = true;
          archive.abort?.();
        });
      }

      archive.pipe(res);

      try {
        for (const entry of entries) {
          if (aborted || res.destroyed || res.writableEnded) {
            break;
          }

          const rawBuffer = await fetchBufferFn(entry);
          const prepared = await imageProcessor.prepareDownloadBuffer(rawBuffer, {
            stripExif,
          });
          const ext = MIME_TO_EXTENSION[prepared.mimeType] ?? 'jpg';
          const entryName = buildUniqueZipEntryName(entry.filename, usedNames, ext);
          archive.append(prepared.buffer, { name: entryName });
        }

        if (!aborted) {
          await archive.finalize();
        }
        await finishPromise;
      } catch (err) {
        archive.abort?.();
        throw err;
      }
    },
  };
}
