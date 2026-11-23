import Joi from 'joi';
import { logger } from '../utils/logger.js';

export class HttpError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function sendError(res, statusCode, code, message, details) {
  res.status(statusCode).json({
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  });
}

export function notFoundHandler(_req, res) {
  sendError(res, 404, 'NOT_FOUND', 'Resource not found');
}

/** Global Express error-handling middleware normalizing middleware, controller, and DB errors. */
export function errorHandler(err, req, res, _next) {
  if (Joi.isError(err)) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Invalid request payload',
      err.details.map((item) => ({
        message: item.message,
        path: item.path,
      }))
    );
    return;
  }

  if (err instanceof HttpError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (
    err?.type === 'entity.parse.failed' ||
    (err instanceof SyntaxError && err?.status === 400 && 'body' in err)
  ) {
    sendError(res, 400, 'INVALID_JSON', 'Malformed JSON request body');
    return;
  }

  if (err?.type === 'entity.too.large') {
    sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds maximum allowed size');
    return;
  }

  const rawStatus = Number(err?.statusCode ?? err?.status ?? 0);
  if (rawStatus >= 400 && rawStatus < 500) {
    const code = typeof err?.code === 'string' && err.code.length > 0 ? err.code : 'BAD_REQUEST';
    sendError(res, rawStatus, code, err?.message || 'Request rejected');
    return;
  }

  logger.error(
    { err, method: req?.method, path: req?.originalUrl },
    'Unhandled server error'
  );
  sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred');
}
