import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const mockUseAuth = vi.fn();

vi.mock('@clerk/react', () => ({
  useAuth: () => mockUseAuth(),
  SignIn: () => <div data-testid="clerk-sign-in">Clerk Sign In Widget</div>,
  SignUp: () => <div data-testid="clerk-sign-up">Clerk Sign Up Widget</div>,
  UserButton: () => <button type="button">Account Menu</button>,
}));

function renderApp(initialEntries = ['/']) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PhotoStudio Clerk Routing & Minimal Homepage', () => {
  it('redirects unauthenticated visitors from / to Clerk /sign-in', async () => {
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: false,
      userId: null,
      getToken: vi.fn().mockResolvedValue(null),
    });

    renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('clerk-sign-in')).toBeInTheDocument();
    });
  });

  it('redirects already signed-in users from /sign-in to / and renders the big h1 homepage', async () => {
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: 'user_2clerk123',
      getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
    });

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('DB offline during UI check'));

    renderApp(['/sign-in']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: 'Welcome to PhotoStudio' })
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Account Menu' })).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer clerk-jwt-token',
        }),
      })
    );
  });
});
