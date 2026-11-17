import { clerkMiddleware } from '@clerk/express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { checkDbHealth } from './db/pool.js';
import { createUsersRepo } from './db/repositories/users-repo.js';
import { createClerkAuthMiddleware } from './middleware/clerk-auth.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createAuthRouter } from './routes/auth.js';
import { createHealthRouter } from './routes/health.js';
import { logger } from './utils/logger.js';

/** Configures and returns the Express application without binding a network port. */
export function createApp(options = {}) {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'no-referrer' },
    })
  );
  app.use(
    cors({
      origin: env.APP_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));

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

  const usersRepo = options.usersRepo ?? createUsersRepo();
  const { requireClerkAuth, ensureLocalUser } = createClerkAuthMiddleware({
    usersRepo,
    getAuthFn: options.getAuthFn,
    fetchClerkUser: options.fetchClerkUser,
    canFetchClerkProfile: options.canFetchClerkProfile ?? Boolean(env.CLERK_SECRET_KEY),
  });

  app.use('/api/health', createHealthRouter({ checkDb: options.checkDb ?? checkDbHealth }));
  app.use('/api/auth', createAuthRouter({ requireClerkAuth, ensureLocalUser }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
