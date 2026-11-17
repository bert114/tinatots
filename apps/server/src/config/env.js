import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import Joi from 'joi';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(currentDir, '../../../../.env');

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

const optionalNonEmpty = Joi.string().trim().empty('').optional();

const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().integer().min(1).max(65535).default(4000),
  APP_ORIGIN: Joi.string().uri({ scheme: ['http', 'https'] }).default('http://localhost:5173'),
  DATABASE_URL: optionalNonEmpty.when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
  }),
  SESSION_SECRET: optionalNonEmpty.when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
  }),
  OTP_SECRET: optionalNonEmpty.when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
  }),
  SMS_PROVIDER_MODE: Joi.string().valid('mock', 'live').default('mock'),
  SEMAPHORE_API_KEY: optionalNonEmpty,
  SEMAPHORE_SENDER_NAME: optionalNonEmpty,
  TWILIO_ACCOUNT_SID: optionalNonEmpty,
  TWILIO_AUTH_TOKEN: optionalNonEmpty,
  TWILIO_FROM_NUMBER: optionalNonEmpty,
  R2_ACCOUNT_ID: optionalNonEmpty,
  R2_ACCESS_KEY_ID: optionalNonEmpty,
  R2_SECRET_ACCESS_KEY: optionalNonEmpty,
  R2_BUCKET: optionalNonEmpty,
}).unknown(true);

/**
 * Parses and validates environment variables via Joi with safe development/test defaults.
 * Production enforces required database and signing secrets strictly at startup.
 */
export function parseEnv(rawEnv = process.env) {
  const { error, value } = envSchema.validate(rawEnv, {
    abortEarly: false,
    convert: true,
  });

  if (error) {
    throw error;
  }

  const defaultDbName = value.NODE_ENV === 'test' ? 'photostudio_test' : 'photostudio_dev';

  return {
    ...value,
    DATABASE_URL:
      value.DATABASE_URL ?? `postgres://postgres:postgres@localhost:5432/${defaultDbName}`,
    SESSION_SECRET: value.SESSION_SECRET ?? 'dev-only-session-secret',
    OTP_SECRET: value.OTP_SECRET ?? 'dev-only-otp-secret',
  };
}

export const env = parseEnv();
