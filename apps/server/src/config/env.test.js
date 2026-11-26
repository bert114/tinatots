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
