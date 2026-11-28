import { describe, expect, it } from 'vitest';
import { hasCloudinaryConfig, parseEnv } from './env.js';

describe('parseEnv (Joi + Clerk)', () => {
  it('treats blank Clerk keys as undefined in development and sets default port', () => {
    const parsed = parseEnv({
      NODE_ENV: 'development',
      CLERK_SECRET_KEY: '   ',
    });

    expect(parsed.CLERK_SECRET_KEY).toBeUndefined();
    expect(parsed.PORT).toBe(4000);
    expect(parsed.DATABASE_URL).toContain('photostudio_dev');
  });

  it('requires DATABASE_URL and Clerk keys when NODE_ENV=production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
      })
    ).toThrow(/DATABASE_URL.*CLERK_PUBLISHABLE_KEY.*CLERK_SECRET_KEY/);
  });

  it('normalizes trailing slashes and comma-separated APP_ORIGIN entries and falls back CLERK_PUBLISHABLE_KEY to VITE_CLERK_PUBLISHABLE_KEY', () => {
    const parsed = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL:
        'postgresql://user:pass@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
      VITE_CLERK_PUBLISHABLE_KEY: 'pk_test_fallback_key',
      CLERK_SECRET_KEY: 'sk_test_secret_key',
      APP_ORIGIN:
        'https://photostudio-client.onrender.com/, https://photostudio-preview.onrender.com///',
    });

    expect(parsed.CLERK_PUBLISHABLE_KEY).toBe('pk_test_fallback_key');
    expect(parsed.APP_ORIGIN).toBe('https://photostudio-client.onrender.com');
    expect(parsed.APP_ORIGINS).toEqual([
      'https://photostudio-client.onrender.com',
      'https://photostudio-preview.onrender.com',
    ]);
  });

  it('selects DEV_APP_ORIGIN in development and PROD_APP_ORIGIN in production when APP_ORIGIN is unset', () => {
    const devParsed = parseEnv({
      NODE_ENV: 'development',
      DEV_APP_ORIGIN: 'http://localhost:5173/',
      PROD_APP_ORIGIN: 'https://tinatots.onrender.com/',
    });
    expect(devParsed.APP_ORIGIN).toBe('http://localhost:5173');

    const prodParsed = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL:
        'postgresql://user:pass@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
      CLERK_PUBLISHABLE_KEY: 'pk_live_123',
      CLERK_SECRET_KEY: 'sk_live_123',
      DEV_APP_ORIGIN: 'http://localhost:5173/',
      PROD_APP_ORIGIN: 'https://tinatots.onrender.com/',
    });
    expect(prodParsed.APP_ORIGIN).toBe('https://tinatots.onrender.com');
  });

  it('rejects invalid APP_ORIGIN entries', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        APP_ORIGIN: 'not-a-valid-uri',
      })
    ).toThrow(/APP_ORIGIN/);
  });

  it('detects Cloudinary credentials accurately via hasCloudinaryConfig', () => {
    expect(hasCloudinaryConfig({})).toBe(false);
    expect(
      hasCloudinaryConfig(
        parseEnv({
          CLOUDINARY_CLOUD_NAME: 'demo',
          CLOUDINARY_API_KEY: '   ',
          CLOUDINARY_API_SECRET: 'secret',
        })
      )
    ).toBe(false);
    expect(
      hasCloudinaryConfig(
        parseEnv({
          CLOUDINARY_CLOUD_NAME: 'demo',
          CLOUDINARY_API_KEY: '123456',
          CLOUDINARY_API_SECRET: 'secret',
        })
      )
    ).toBe(true);
  });
});
