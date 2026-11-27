import { describe, expect, it } from 'vitest';
import { buildPoolConfig } from './pool.js';

describe('buildPoolConfig', () => {
  it('leaves ssl unset for local non-SSL development URLs so local Postgres connects cleanly', () => {
    const config = buildPoolConfig({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/photostudio_dev',
    });

    expect(config.connectionTimeoutMillis).toBe(15_000);
    expect(config.keepAlive).toBe(true);
    expect(config.ssl).toBeUndefined();
    expect(config.sslnegotiation).toBeUndefined();
  });

  it('enables SSL and direct TLS negotiation in development when DATABASE_URL specifies sslmode=require (e.g., Neon)', () => {
    const config = buildPoolConfig({
      NODE_ENV: 'development',
      DATABASE_URL:
        'postgresql://user:pass@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require',
    });

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config.sslnegotiation).toBe('direct');
    expect(config.connectionString).toContain('uselibpqcompat=true');
    expect(config.connectionTimeoutMillis).toBe(15_000);
  });

  it('enables SSL and direct TLS negotiation in production regardless of query parameters', () => {
    const config = buildPoolConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://user:pass@db.internal:5432/photostudio',
    });

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config.sslnegotiation).toBe('direct');
  });

  it('respects explicit sslnegotiation=postgres when requested in DATABASE_URL', () => {
    const config = buildPoolConfig({
      NODE_ENV: 'development',
      DATABASE_URL:
        'postgresql://user:pass@db.example.com:5432/photostudio?sslmode=require&sslnegotiation=postgres',
    });

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config.sslnegotiation).toBeUndefined();
  });
});
