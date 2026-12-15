import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios, { AxiosError } from 'axios';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const mockUseAuth = vi.fn();
const originalAdapter = axios.defaults.adapter;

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
  axios.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe('PhotoStudio Clerk Routing & Centralized Axios Homepage', () => {
  it('renders Cozy Kawaii Stationery session loader while Clerk auth is initializing', () => {
    mockUseAuth.mockReturnValue({
      isLoaded: false,
      isSignedIn: false,
      userId: null,
      getToken: vi.fn().mockResolvedValue(null),
    });

    renderApp(['/booth']);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading PhotoStudio...');
    expect(status.className).toContain('bg-[#FBF4EB]');
    expect(status.className).not.toContain('bg-zinc-950');
  });

  it('shows the public Blossom Storybook landing page to unauthenticated visitors on /', () => {
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: false,
      userId: null,
      getToken: vi.fn().mockResolvedValue(null),
    });

    renderApp(['/']);

    expect(screen.getByRole('heading', { level: 1, name: 'PhotoStudio' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'start free' })).toHaveAttribute('href', '/sign-up');
    expect(screen.queryByTestId('clerk-sign-in')).not.toBeInTheDocument();
  });

  it('still redirects unauthenticated visitors from protected routes to Clerk /sign-in', async () => {
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: false,
      userId: null,
      getToken: vi.fn().mockResolvedValue(null),
    });

    renderApp(['/library']);

    await waitFor(() => {
      expect(screen.getByTestId('clerk-sign-in')).toBeInTheDocument();
    });
  });

  it('redirects already signed-in users from /sign-in to / and calls /api/auth/me via Axios', async () => {
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: 'user_2clerk123',
      getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
    });

    const adapterSpy = vi.fn(async (config) => {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    });
    axios.defaults.adapter = adapterSpy;

    renderApp(['/sign-in']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: 'PhotoStudio' })
      ).toBeInTheDocument();
      expect(screen.getByText('Unable to sync storage')).toBeInTheDocument();
      expect(screen.queryByText('0 B / 5.00 GB')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Account Menu' })).toBeInTheDocument();
    });

    const meCall = adapterSpy.mock.calls.find(
      ([cfg]) => axios.getUri(cfg) === '/api/auth/me'
    );
    expect(meCall).toBeDefined();
    expect(
      meCall[0].headers?.get?.('Authorization') ?? meCall[0].headers?.Authorization
    ).toBe('Bearer clerk-jwt-token');
  });

  it('syncs workspace view tabs directly with /library, /albums, /booth, and /trash routes', async () => {
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: 'user_2clerk123',
      getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
    });

    axios.defaults.adapter = vi.fn(async (config) => ({
      data: { photos: [], total: 0, albums: [] },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }));

    renderApp(['/trash']);

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Trash' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'tab-trash');
    });
  });

  it('collapses left navigation rail to icon-only by default with page tooltips and persistent expand toggle', async () => {
    window.localStorage.removeItem('photostudio:nav-rail-collapsed');
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: 'user_2clerk123',
      getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
    });

    axios.defaults.adapter = vi.fn(async (config) => ({
      data: { photos: [], total: 0, albums: [] },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }));

    const { container } = renderApp(['/booth']);

    const nav = await waitFor(() => container.querySelector('nav.bs-rail'));
    expect(nav).toHaveAttribute('data-rail-collapsed', 'true');
    expect(container.querySelector('.blossom-shell')).toHaveAttribute('data-rail-collapsed', 'true');

    // Collapsed tabs expose custom stationery tooltips with page names and suppress native OS title popups
    for (const [id, label] of [
      ['library', 'Library'],
      ['albums', 'Albums'],
      ['booth', 'Photo Booth'],
      ['trash', 'Trash'],
    ]) {
      const tab = screen.getByRole('tab', { name: label });
      expect(tab).not.toHaveAttribute('title');
      expect(tab.querySelector(`[data-rail-tooltip="${id}"]`)).toHaveTextContent(label);
    }

    const toggleBtn = container.querySelector('[data-rail-collapse-toggle="true"]');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(toggleBtn).toHaveAttribute('aria-label', 'Expand navigation');

    fireEvent.click(toggleBtn);
    expect(nav).toHaveAttribute('data-rail-collapsed', 'false');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(toggleBtn).toHaveAttribute('aria-label', 'Collapse navigation');
    expect(screen.getByRole('tab', { name: 'Library' })).toHaveAttribute('title', 'Library');
    expect(window.localStorage.getItem('photostudio:nav-rail-collapsed')).toBe('false');
  });
});
