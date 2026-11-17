import Joi from 'joi';

/** Structured server health check schema returned by GET /api/health. */
export const healthResponseSchema = Joi.object({
  status: Joi.string().valid('ok', 'degraded').required(),
  service: Joi.string().valid('photostudio-server').required(),
  database: Joi.string().valid('connected', 'disconnected').required(),
  migrationsApplied: Joi.number().integer().min(0).required(),
  smsProviderMode: Joi.string().valid('mock', 'live').required(),
  timestamp: Joi.string().isoDate().required(),
});

/** Standardized API error schema returned by the Express error handler. */
export const apiErrorSchema = Joi.object({
  error: Joi.object({
    code: Joi.string().required(),
    message: Joi.string().required(),
    details: Joi.any().optional(),
  }).required(),
});
