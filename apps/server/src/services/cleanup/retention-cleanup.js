import { TRASH_RETENTION_DAYS } from '@photostudio/shared';
import { logger as defaultLogger } from '../../utils/logger.js';

const DEFAULT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const DEFAULT_STALE_PENDING_MINUTES = 60;
const DEFAULT_BATCH_SIZE = 100;

/** Creates a scheduled retention sweeper for expired 30-day Trash and abandoned pending uploads. */
export function createRetentionCleanup({
  photosRepo,
  storageService,
  logger = defaultLogger,
  retentionDays = TRASH_RETENTION_DAYS,
  stalePendingMinutes = DEFAULT_STALE_PENDING_MINUTES,
  batchSize = DEFAULT_BATCH_SIZE,
} = {}) {
  let running = false;

  async function runCleanupPass() {
    if (running) {
      return null;
    }

    running = true;
    try {
      const trashResult = await photosRepo.purgeExpiredTrashPhotos({
        retentionDays,
        limit: batchSize,
      });
      const pendingResult = await photosRepo.purgeAbandonedPendingPhotos({
        staleMinutes: stalePendingMinutes,
        limit: batchSize,
      });

      const storageKeys = [
        ...new Set([
          ...(trashResult?.storageKeys ?? []),
          ...(pendingResult?.storageKeys ?? []),
        ].filter(Boolean)),
      ];

      let deletedObjectCount = 0;
      let storageErrorCode = null;

      if (storageKeys.length > 0 && storageService?.deleteObjects) {
        try {
          await storageService.deleteObjects(storageKeys);
          deletedObjectCount = storageKeys.length;
        } catch (err) {
          storageErrorCode = err?.code || 'STORAGE_DELETE_FAILED';
          logger?.warn?.(
            {
              code: storageErrorCode,
              keyCount: storageKeys.length,
              message: err?.message,
            },
            'Retention cleanup could not remove storage objects'
          );
        }
      }

      const purgedTrashCount = trashResult?.purgedPhotos?.length ?? 0;
      const purgedPendingCount = pendingResult?.purgedPhotos?.length ?? 0;
      const totalReclaimedBytes = Number(trashResult?.totalReclaimedBytes ?? 0);

      if (purgedTrashCount > 0 || purgedPendingCount > 0) {
        logger?.info?.(
          {
            purgedTrashCount,
            purgedPendingCount,
            totalReclaimedBytes,
            deletedObjectCount,
          },
          'Retention cleanup pass completed'
        );
      }

      return {
        purgedTrashCount,
        purgedPendingCount,
        totalReclaimedBytes,
        deletedObjectCount,
        storageErrorCode,
      };
    } finally {
      running = false;
    }
  }

  function startScheduledCleanup({
    intervalMs = DEFAULT_CLEANUP_INTERVAL_MS,
    runOnStart = true,
    unref = true,
  } = {}) {
    const safeRun = () =>
      runCleanupPass().catch((err) => {
        logger?.error?.(
          { code: err?.code, message: err?.message },
          'Retention cleanup pass failed'
        );
        return null;
      });

    if (runOnStart) {
      void safeRun();
    }

    const timer = setInterval(() => {
      void safeRun();
    }, intervalMs);

    if (unref && typeof timer.unref === 'function') {
      timer.unref();
    }

    return {
      stop() {
        clearInterval(timer);
      },
    };
  }

  return {
    runCleanupPass,
    startScheduledCleanup,
  };
}
