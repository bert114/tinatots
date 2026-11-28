import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { createPhotosQueries } from './modules/photos/photos.queries.js';
import { createRetentionCleanup } from './services/cleanup/retention-cleanup.js';
import { createCloudinaryStorage } from './services/storage/cloudinary-storage.js';
import { logger } from './utils/logger.js';

const app = createApp();
const retentionCleanup = createRetentionCleanup({
  photosRepo: createPhotosQueries(),
  storageService: createCloudinaryStorage(),
  logger,
});

const server = app.listen(env.PORT, '0.0.0.0', () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, authProvider: 'clerk' },
    'PhotoStudio server listening'
  );
});

const cleanupHandle =
  env.NODE_ENV === 'test' ? null : retentionCleanup.startScheduledCleanup();

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down PhotoStudio server');
  cleanupHandle?.stop();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
