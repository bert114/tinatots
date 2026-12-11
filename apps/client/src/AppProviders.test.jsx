import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from './AppProviders';

afterEach(() => vi.unstubAllEnvs());

describe('missing Clerk configuration', () => {
  it('shows setup instructions only in development', () => {
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', '');
    vi.stubEnv('MODE', 'development');
    vi.stubEnv('DEV', true);
    vi.stubEnv('PROD', false);

    render(<AppProviders>PhotoStudio</AppProviders>);

    expect(screen.getByRole('alert')).toHaveTextContent('Clerk Configuration Required');
    expect(screen.getByRole('alert')).toHaveTextContent('VITE_CLERK_PUBLISHABLE_KEY');
  });

  it('uses a general availability message in production', () => {
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', '');
    vi.stubEnv('MODE', 'production');
    vi.stubEnv('DEV', false);
    vi.stubEnv('PROD', true);

    render(<AppProviders>PhotoStudio</AppProviders>);

    expect(screen.getByRole('alert')).toHaveTextContent('PhotoStudio is unavailable');
    expect(screen.getByRole('alert')).toHaveTextContent('Please try again later.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('VITE_CLERK_PUBLISHABLE_KEY');
  });
});
