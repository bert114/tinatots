import { redactTogetherInviteUrl } from '@photostudio/shared';
import Joi from 'joi';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const DEFAULT_INTERNAL_ERROR_MESSAGE = 'An unexpected error occurred';

const PG_ERROR_CATALOG = {
  '28P01': {
    code: 'DB_AUTH_FAILED',
    label: 'PostgreSQL authentication failed',
    hint: 'Check DATABASE_URL username and password in .env',
  },
  '28000': {
    code: 'DB_AUTH_FAILED',
    label: 'PostgreSQL authorization failed',
    hint: 'Check DATABASE_URL credentials and PostgreSQL pg_hba.conf rules',
  },
  '3D000': {
    code: 'DB_NOT_FOUND',
    label: 'PostgreSQL database does not exist',
    hint: 'Create the target database or update the database name in DATABASE_URL',
  },
  '42P01': {
    code: 'DB_RELATION_MISSING',
    label: 'PostgreSQL table or relation is missing',
    hint: 'Run `npm run db:migrate -w apps/server` to apply SQL migrations',
  },
  '42703': {
    code: 'DB_COLUMN_MISSING',
    label: 'PostgreSQL column does not exist',
    hint: 'Verify SQL query columns against apps/server/src/db/migrations/001_init.sql',
  },
  '23505': {
    code: 'DB_UNIQUE_VIOLATION',
    label: 'PostgreSQL unique constraint violation',
    hint: 'A record with this unique key already exists',
  },
  '23503': {
    code: 'DB_FOREIGN_KEY_VIOLATION',
    label: 'PostgreSQL foreign key violation',
    hint: 'The referenced parent record does not exist',
  },
  '23502': {
    code: 'DB_NOT_NULL_VIOLATION',
    label: 'PostgreSQL NOT NULL constraint violation',
    hint: 'A required database column received NULL',
  },
  '22P02': {
    code: 'DB_INVALID_SYNTAX',
    label: 'PostgreSQL invalid input syntax',
    hint: 'Check parameter types and formats passed to the SQL query',
  },
};

const R2_ERROR_NAMES = new Set([
  'NoSuchBucket',
  'NoSuchKey',
  'InvalidAccessKeyId',
  'SignatureDoesNotMatch',
  'AccessDenied',
  'CredentialsProviderError',
]);

const NETWORK_ERROR_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET']);

export class HttpError extends Error {
  constructor(statusCode, code, message, details, cause) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/** Redacts credential-like patterns before including diagnostic text in development responses. */
export function redactSensitiveText(input) {
  if (typeof input !== 'string' || input.length === 0) {
    return input;
  }

  return input
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi, '$1[REDACTED]@')
    .replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bsk_(?:live|test)_[A-Za-z0-9_-]+/g, '[REDACTED_SECRET]')
    .replace(/\b(password|secret|token|apikey|api_key)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]');
}

function compactObject(obj) {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && value !== null && value !== '') {
      result[key] = value;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function formatStack(stack) {
  if (typeof stack !== 'string' || stack.length === 0) {
    return undefined;
  }

  return stack
    .split('\n')
    .slice(0, 8)
    .map((line) => redactSensitiveText(line.trim()));
}

function extractOriginFrame(stack) {
  if (typeof stack !== 'string' || stack.length === 0) {
    return undefined;
  }

  const frames = stack
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at '));

  const appFrame = frames.find((line) => {
    const normalized = line.replace(/\\/g, '/');
    return (
      normalized.includes('apps/server/src/') &&
      !normalized.includes('apps/server/src/middleware/error-handler.js')
    );
  });

  const chosen = appFrame ?? frames.find((line) => !line.includes('node:internal'));
  if (!chosen) {
    return undefined;
  }

  const normalized = chosen.replace(/\\/g, '/').replace(/^at\s+/, '');
  const srcIndex = normalized.indexOf('apps/server/src/');
  if (srcIndex !== -1) {
    const fnMatch = normalized.match(/^([^\s(]+)\s+\(/);
    const location = normalized.slice(srcIndex).replace(/\)$/, '');
    return fnMatch ? `${fnMatch[1]} (${location})` : location;
  }

  return redactSensitiveText(normalized);
}

function formatCause(cause) {
  if (!cause) {
    return undefined;
  }
  if (cause instanceof Error) {
    return redactSensitiveText(`${cause.name}: ${cause.message}`);
  }
  return redactSensitiveText(String(cause));
}

function extractPostgresDebug(err) {
  return compactObject({
    code: err?.code,
    severity: err?.severity,
    detail: redactSensitiveText(err?.detail),
    table: err?.table,
    column: err?.column,
    constraint: err?.constraint,
    routine: err?.routine,
  });
}

function buildDebugInfo({ err, req, trigger, hint, database }) {
  return compactObject({
    environment: 'development',
    trigger,
    origin: extractOriginFrame(err?.stack) ?? extractOriginFrame(err?.cause?.stack),
    method: req?.method,
    path: redactTogetherInviteUrl(req?.originalUrl ?? req?.url),
    errorName: err?.name,
    errorCode: typeof err?.code === 'string' ? err.code : undefined,
    hint,
    database,
    cause: formatCause(err?.cause),
    stack: formatStack(err?.stack),
  });
}

function classifyDevelopmentServerError(err) {
  const safeMessage = redactSensitiveText(err?.message || 'Unknown error');
  const pgCode = typeof err?.code === 'string' ? err.code : undefined;

  if (pgCode && PG_ERROR_CATALOG[pgCode]) {
    const entry = PG_ERROR_CATALOG[pgCode];
    return {
      code: entry.code,
      message: `${entry.label} (${pgCode}): ${safeMessage}`,
      trigger: 'postgresql',
      hint: entry.hint,
      database: extractPostgresDebug(err),
    };
  }

  if (err?.severity || err?.routine || err?.schema || err?.constraint) {
    return {
      code: 'DB_QUERY_ERROR',
      message: `PostgreSQL query error${pgCode ? ` (${pgCode})` : ''}: ${safeMessage}`,
      trigger: 'postgresql',
      hint: 'Inspect debug.database and debug.origin to fix the failing SQL query',
      database: extractPostgresDebug(err),
    };
  }

  if (pgCode && NETWORK_ERROR_CODES.has(pgCode)) {
    const looksLikePostgres =
      err?.port === 5432 ||
      /postgres|pg\b|5432/i.test(`${safeMessage} ${err?.stack ?? ''}`);
    return {
      code: looksLikePostgres ? 'DB_CONNECTION_FAILED' : 'NETWORK_CONNECTION_FAILED',
      message: `${looksLikePostgres ? 'PostgreSQL' : 'Network'} connection error (${pgCode}): ${safeMessage}`,
      trigger: looksLikePostgres ? 'postgresql' : 'network',
      hint: looksLikePostgres
        ? 'Ensure PostgreSQL is running and DATABASE_URL host/port are reachable'
        : 'Verify the upstream service host, port, and network connectivity',
    };
  }

  if (err?.storageProvider === 'cloudinary') {
    return {
      code: 'CLOUDINARY_STORAGE_ERROR',
      message: `Cloudinary storage error: ${safeMessage}`,
      trigger: 'cloudinary_storage',
      hint: 'Check CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env',
    };
  }

  if (err?.$metadata || R2_ERROR_NAMES.has(err?.name)) {
    const sdkName = err?.name || 'S3Error';
    return {
      code: 'R2_STORAGE_ERROR',
      message: `Cloudflare R2 storage error (${sdkName}): ${safeMessage}`,
      trigger: 'r2_storage',
      hint: 'Check R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, and bucket CORS/permissions in .env',
    };
  }

  if (err?.clerkError || /clerk/i.test(String(err?.name ?? ''))) {
    return {
      code: 'CLERK_AUTH_ERROR',
      message: `Clerk auth error: ${safeMessage}`,
      trigger: 'clerk_auth',
      hint: 'Check CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in .env',
    };
  }

  return {
    code: 'INTERNAL_SERVER_ERROR',
    message: `${err?.name || 'Error'}: ${safeMessage}`,
    trigger: 'unhandled_exception',
    hint: 'Inspect debug.origin and debug.stack to locate the failing code path',
  };
}

function sendError(res, statusCode, code, message, { details, debug } = {}) {
  res.status(statusCode).json({
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      ...(debug !== undefined ? { debug } : {}),
    },
  });
}

function resolveIsDevelopment(req, explicitNodeEnv) {
  const activeEnv = explicitNodeEnv ?? req?.app?.locals?.deps?.nodeEnv ?? env.NODE_ENV;
  return activeEnv === 'development';
}

/** Creates an Express 404 handler with route diagnostics in development and safe default in production. */
export function createNotFoundHandler({ nodeEnv } = {}) {
  return function notFoundMiddleware(req, res) {
    const isDevelopment = resolveIsDevelopment(req, nodeEnv);
    const method = req?.method ?? 'UNKNOWN';
    const path = redactTogetherInviteUrl(req?.originalUrl ?? req?.url ?? '/');

    if (isDevelopment) {
      sendError(res, 404, 'NOT_FOUND', `Route not found: ${method} ${path}`, {
        debug: compactObject({
          environment: 'development',
          trigger: 'not_found',
          method,
          path,
          hint: 'Verify the HTTP method and /api route registration in apps/server/src/modules/index.js',
        }),
      });
      return;
    }

    sendError(res, 404, 'NOT_FOUND', 'Resource not found');
  };
}

export const notFoundHandler = createNotFoundHandler();

/**
 * Creates the global Express error-handling middleware.
 * In `development`, returns specific trigger details and developer diagnostics (`debug`).
 * In `production` (and non-development defaults), returns safe user-facing/default errors only.
 */
export function createErrorHandler({ nodeEnv } = {}) {
  return function errorMiddleware(err, req, res, _next) {
    const isDevelopment = resolveIsDevelopment(req, nodeEnv);

    if (Joi.isError(err)) {
      const target = err.validationTarget || 'payload';
      const details = err.details.map((item) => ({
        message: item.message,
        path: item.path,
      }));
      const message = isDevelopment
        ? `Invalid request ${target}: ${details[0]?.message ?? err.message}`
        : 'Invalid request payload';

      sendError(res, 400, 'VALIDATION_ERROR', message, {
        details,
        debug: isDevelopment
          ? buildDebugInfo({
              err,
              req,
              trigger: `validation:${target}`,
              hint: `Check the invalid fields in req.${target}`,
            })
          : undefined,
      });
      return;
    }

    if (err instanceof HttpError) {
      sendError(res, err.statusCode, err.code, err.message, {
        details: err.details,
        debug: isDevelopment
          ? buildDebugInfo({
              err,
              req,
              trigger: 'http_error',
            })
          : undefined,
      });
      return;
    }

    if (
      err?.type === 'entity.parse.failed' ||
      (err instanceof SyntaxError && err?.status === 400 && 'body' in err)
    ) {
      const message = isDevelopment
        ? `Malformed JSON request body: ${redactSensitiveText(err.message)}`
        : 'Malformed JSON request body';

      sendError(res, 400, 'INVALID_JSON', message, {
        debug: isDevelopment
          ? buildDebugInfo({
              err,
              req,
              trigger: 'json_parser',
              hint: 'Verify the request Content-Type and valid JSON syntax',
            })
          : undefined,
      });
      return;
    }

    if (err?.type === 'entity.too.large') {
      const message = isDevelopment
        ? `Request payload exceeds maximum allowed size (${err.length ?? 'unknown'} bytes > ${err.limit ?? 'limit'} bytes)`
        : 'Request payload exceeds maximum allowed size';

      sendError(res, 413, 'PAYLOAD_TOO_LARGE', message, {
        debug: isDevelopment
          ? buildDebugInfo({
              err,
              req,
              trigger: 'body_size_limit',
              hint: 'Reduce JSON body size or use presigned R2 uploads for binary files',
            })
          : undefined,
      });
      return;
    }

    const rawStatus = Number(err?.statusCode ?? err?.status ?? 0);
    if (rawStatus >= 400 && rawStatus < 500) {
      const code =
        typeof err?.code === 'string' && err.code.length > 0 ? err.code : 'BAD_REQUEST';
      sendError(res, rawStatus, code, err?.message || 'Request rejected', {
        debug: isDevelopment
          ? buildDebugInfo({
              err,
              req,
              trigger: 'client_error',
            })
          : undefined,
      });
      return;
    }

    logger.error(
      { err, method: req?.method, path: redactTogetherInviteUrl(req?.originalUrl) },
      'Unhandled server error'
    );

    if (isDevelopment) {
      const classified = classifyDevelopmentServerError(err);
      sendError(res, 500, classified.code, classified.message, {
        debug: buildDebugInfo({
          err,
          req,
          trigger: classified.trigger,
          hint: classified.hint,
          database: classified.database,
        }),
      });
      return;
    }

    sendError(res, 500, 'INTERNAL_SERVER_ERROR', DEFAULT_INTERNAL_ERROR_MESSAGE);
  };
}

export const errorHandler = createErrorHandler();
