import { describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../middleware/error-handler.js';
import { createRetentionCleanup } from './retention-cleanup.js';

describe('createRetentionCleanup', () => {
  it('purges expired Trash and abandoned pending uploads and deletes unique storage keys', async () => {
    const photosRepo = {
      purgeExpiredTrashPhotos: vi.fn().mockResolvedValue({
        purgedPhotos: [{ id: 'p_trash_1' }, { id: 'p_trash_2' }],
        reclaimedByUser: { user_1: 3000 },
        totalReclaimedBytes: 3000,
        storageKeys: [
          'originals/user_1/p_trash_1.jpg',
          'edited/user_1/p_trash_1.webp',
          'thumbs/user_1/p_trash_1.webp',
          'originals/user_1/p_trash_2.png',
        ],
      }),
      purgeAbandonedPendingPhotos: vi.fn().mockResolvedValue({
        purgedPhotos: [{ id: 'p_pend_1' }],
        storageKeys: [
          'originals/user_2/p_pend_1.jpg',
          'originals/user_1/p_trash_1.jpg',
        ],
      }),
    };
    const storageService = {
      deleteObjects: vi.fn().mockResolvedValue(undefined),
    };
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    const cleanup = createRetentionCleanup({
      photosRepo,
      storageService,
      logger,
      retentionDays: 30,
      stalePendingMinutes: 60,
      batchSize: 50,
    });

    const summary = await cleanup.runCleanupPass();

    expect(photosRepo.purgeExpiredTrashPhotos).toHaveBeenCalledWith({
      retentionDays: 30,
      limit: 50,
    });
    expect(photosRepo.purgeAbandonedPendingPhotos).toHaveBeenCalledWith({
      staleMinutes: 60,
      limit: 50,
    });
    expect(storageService.deleteObjects).toHaveBeenCalledWith([
      'originals/user_1/p_trash_1.jpg',
      'edited/user_1/p_trash_1.webp',
      'thumbs/user_1/p_trash_1.webp',
      'originals/user_1/p_trash_2.png',
      'originals/user_2/p_pend_1.jpg',
    ]);
    expect(summary).toEqual({
      purgedTrashCount: 2,
      purgedPendingCount: 1,
      totalReclaimedBytes: 3000,
      deletedObjectCount: 5,
      storageErrorCode: null,
    });
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it('continues gracefully when storage deletion throws (e.g. STORAGE_NOT_CONFIGURED) and stops timer cleanly', async () => {
    vi.useFakeTimers();
    try {
      const photosRepo = {
        purgeExpiredTrashPhotos: vi.fn().mockResolvedValue({
          purgedPhotos: [{ id: 'p_trash_1' }],
          totalReclaimedBytes: 1024,
          storageKeys: ['originals/user_1/p_trash_1.jpg'],
        }),
        purgeAbandonedPendingPhotos: vi.fn().mockResolvedValue({
          purgedPhotos: [],
          storageKeys: [],
        }),
      };
      const storageService = {
        deleteObjects: vi
          .fn()
          .mockRejectedValue(
            new HttpError(503, 'STORAGE_NOT_CONFIGURED', 'Cloudinary credentials unset')
          ),
      };
      const logger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };

      const cleanup = createRetentionCleanup({ photosRepo, storageService, logger });
      const summary = await cleanup.runCleanupPass();

      expect(summary).toEqual({
        purgedTrashCount: 1,
        purgedPendingCount: 0,
        totalReclaimedBytes: 1024,
        deletedObjectCount: 0,
        storageErrorCode: 'STORAGE_NOT_CONFIGURED',
      });
      expect(logger.warn).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'STORAGE_NOT_CONFIGURED',
          keyCount: 1,
        }),
        expect.any(String)
      );

      const handle = cleanup.startScheduledCleanup({
        intervalMs: 1000,
        runOnStart: false,
      });
      await vi.advanceTimersByTimeAsync(1000);
      expect(photosRepo.purgeExpiredTrashPhotos).toHaveBeenCalledTimes(2);

      handle.stop();
      await vi.advanceTimersByTimeAsync(2000);
      expect(photosRepo.purgeExpiredTrashPhotos).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
