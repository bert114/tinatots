import { clerkClient, clerkMiddleware, getAuth } from '@clerk/express';
import { API_PREFIX, redactTogetherInviteUrl } from '@photostudio/shared';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { checkDbHealth } from './db/pool.js';
import {
  createErrorHandler,
  createNotFoundHandler,
} from './middleware/error-handler.js';
import { createAlbumsQueries } from './modules/albums/albums.queries.js';
import { createAlbumService } from './modules/albums/albums.service.js';
import { createAuthQueries } from './modules/auth/auth.queries.js';
import { createExportsService } from './modules/exports/exports.service.js';
import apiRoutes from './modules/index.js';
import { createPhotosQueries } from './modules/photos/photos.queries.js';
import { createPhotoService } from './modules/photos/photos.service.js';
import { createSharesQueries } from './modules/shares/shares.queries.js';
import { createSharesService } from './modules/shares/shares.service.js';
import { createTogetherService } from './modules/together/together.service.js';
import { createTogetherStore } from './modules/together/together.store.js';
import { createImageProcessor } from './services/media/image-processor.js';
import { createCloudinaryStorage } from './services/storage/cloudinary-storage.js';
import { createZipExporter } from './services/zip/zip-exporter.js';
import { logger } from './utils/logger.js';

/** Configures and returns the Express application without binding a network port. */
export function createApp(options = {}) {
  const app = express();

  app.set('trust proxy', 1);

  const usersRepo = options.usersRepo ?? createAuthQueries();
  const photosRepo = options.photosRepo ?? createPhotosQueries();
  const albumsRepo = options.albumsRepo ?? createAlbumsQueries();
  const storageService = options.storageService ?? createCloudinaryStorage();
  const imageProcessor = options.imageProcessor ?? createImageProcessor();
  const photoService =
    options.photoService ??
    createPhotoService({ photosRepo, storageService, imageProcessor });
  const albumService =
    options.albumService ?? createAlbumService({ albumsRepo, storageService });
  const exportsService =
    options.exportsService ??
    createExportsService({ photosRepo, albumsRepo, storageService });
  const zipExporter = options.zipExporter ?? createZipExporter({ imageProcessor });
  const sharesRepo = options.sharesRepo ?? createSharesQueries();
  const sharesService =
    options.sharesService ?? createSharesService({ sharesRepo, storageService, imageProcessor });
  const togetherStore = options.togetherStore ?? createTogetherStore();
  const togetherService =
    options.togetherService ?? createTogetherService({ store: togetherStore });

  const nodeEnv = options.nodeEnv ?? env.NODE_ENV;

  app.locals.deps = {
    nodeEnv,
    checkDb: options.checkDb ?? checkDbHealth,
    usersRepo,
    photosRepo,
    albumsRepo,
    storageService,
    imageProcessor,
    photoService,
    albumService,
    exportsService,
    zipExporter,
    sharesRepo,
    sharesService,
    togetherStore,
    togetherService,
    getAuthFn: options.getAuthFn ?? getAuth,
    fetchClerkUser: options.fetchClerkUser ?? ((userId) => clerkClient.users.getUser(userId)),
    canFetchClerkProfile: options.canFetchClerkProfile ?? Boolean(env.CLERK_SECRET_KEY),
  };

  app.use(
    helmet({
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'no-referrer' },
    })
  );
  const allowedOrigins = Array.isArray(env.APP_ORIGINS)
    ? env.APP_ORIGINS
    : [env.APP_ORIGIN].filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.length <= 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(pinoHttp({
    logger,
    serializers: {
      req(request) {
        request.url = redactTogetherInviteUrl(request.url);
        if (request.headers?.referer) {
          request.headers = { ...request.headers, referer: redactTogetherInviteUrl(request.headers.referer) };
        }
        return request;
      },
    },
  }));

  const hasClerkKeys = Boolean(env.CLERK_PUBLISHABLE_KEY && env.CLERK_SECRET_KEY);
  const authMiddleware =
    options.authMiddleware ??
    (hasClerkKeys
      ? clerkMiddleware({
          publishableKey: env.CLERK_PUBLISHABLE_KEY,
          secretKey: env.CLERK_SECRET_KEY,
        })
      : (_req, _res, next) => next());

  app.use(authMiddleware);
  app.use(API_PREFIX, apiRoutes);

  app.use(createNotFoundHandler({ nodeEnv }));
  app.use(createErrorHandler({ nodeEnv }));

  return app;
}
