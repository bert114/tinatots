import { MAX_UPLOAD_BYTES } from '@photostudio/shared';
import { HttpError } from '../../middleware/error-handler.js';

function sanitizeZipDownloadBaseName(rawName, fallback = 'photostudio-export') {
  const cleaned = String(rawName || '')
    .replace(/[^\w.\- ()]/g, '_')
    .replace(/\s+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

/** Coordinates ownership validation and target-key resolution for streaming ZIP exports. */
export function createExportsService({ photosRepo, albumsRepo, storageService }) {
  return {
    async resolveZipExportEntries({ userId, albumId, photoIds, version = 'edited' }) {
      let rows = [];
      let baseName = 'photostudio-export';

      if (albumId) {
        const album = await albumsRepo.findByIdForUser({ albumId, userId });
        if (!album) {
          throw new HttpError(404, 'NOT_FOUND', 'Album not found');
        }
        baseName = sanitizeZipDownloadBaseName(album.title, 'album-export');
        rows = await albumsRepo.listPhotosInAlbum({
          albumId,
          userId,
          sortPreference: album.sort_preference,
        });
        if (!rows || rows.length === 0) {
          throw new HttpError(400, 'EXPORT_EMPTY', 'Album has no downloadable photos');
        }
      } else {
        rows = await photosRepo.findReadyByIdsForUser({ userId, photoIds });
        if (!rows || rows.length === 0) {
          throw new HttpError(404, 'NOT_FOUND', 'No downloadable photos found');
        }
      }

      const entries = rows.map((row) => {
        const useEdited = version === 'edited' && Boolean(row.edited_key);
        return {
          id: row.id,
          filename: row.filename,
          targetKey: useEdited ? row.edited_key : row.original_key,
        };
      });

      return {
        archiveFilename: `${baseName}.zip`,
        entries,
      };
    },

    async fetchEntryBuffer(entry) {
      return storageService.getObjectBuffer(entry.targetKey, {
        maxBytes: MAX_UPLOAD_BYTES,
      });
    },
  };
}
