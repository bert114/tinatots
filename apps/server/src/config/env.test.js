import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

describe('parseEnv (Joi)', () => {
  it('treats blank SEMAPHORE_SENDER_NAME as undefined and uses mock SMS mode by default', () => {
    const parsed = parseEnv({
      NODE_ENV: 'development',
      SEMAPHORE_SENDER_NAME: '   ',
    });

    expect(parsed.SMS_PROVIDER_MODE).toBe('mock');
    expect(parsed.SEMAPHORE_SENDER_NAME).toBeUndefined();
    expect(parsed.PORT).toBe(4000);
  });

  it('requires production secrets and DATABASE_URL when NODE_ENV=production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
      })
    ).toThrow(/DATABASE_URL/);
  });
});
