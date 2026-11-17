import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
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

  app.use('/api/health', createHealthRouter({ checkDb: options.checkDb }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
