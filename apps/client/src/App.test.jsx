import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function renderWithQueryClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PhotoStudio Foundation App', () => {
  it('displays healthy server and PostgreSQL migration status from /api/health', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'ok',
          service: 'photostudio-server',
          database: 'connected',
          migrationsApplied: 1,
          smsProviderMode: 'mock',
          timestamp: '2026-11-17T02:20:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderWithQueryClient();

    expect(screen.getByRole('heading', { name: 'PhotoStudio' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/photostudio-server \(ok\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Connected \(1 migration\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/20 MB\/photo · 25 batch · 5 GB quota/i)).toBeInTheDocument();
  });

  it('displays degraded state gracefully when PostgreSQL is disconnected', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'degraded',
          service: 'photostudio-server',
          database: 'disconnected',
          migrationsApplied: 0,
          smsProviderMode: 'mock',
          timestamp: '2026-11-17T02:20:00.000Z',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderWithQueryClient();

    await waitFor(() => {
      expect(screen.getByText(/photostudio-server \(degraded\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Disconnected/i)).toBeInTheDocument();
    });
  });
});
