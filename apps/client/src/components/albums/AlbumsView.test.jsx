import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { formatCalendarDate, formatShortDate, sanitizeZipFilename } from '../../lib/format';
import { AlbumsView } from './AlbumsView';

const mockUseAuth = vi.fn();
const originalAdapter = axios.defaults.adapter;

vi.mock('@clerk/react', () => ({
  useAuth: () => mockUseAuth(),
  SignIn: () => <div data-testid="clerk-sign-in">Clerk Sign In</div>,
  SignUp: () => <div data-testid="clerk-sign-up">Clerk Sign Up</div>,
  UserButton: () => <button type="button">Account Menu</button>,
}));

function adapterResponse(config, data, status = 200) {
  return {
    data,
    status,
    statusText: status === 200 ? 'OK' : 'Status',
    headers: {},
    config,
  };
}

function adapterError(config, status, code, message) {
  const err = new Error(message);
  err.isAxiosError = true;
  err.config = config;
  err.response = {
    status,
    data: { error: { code, message } },
  };
  return Promise.reject(err);
}

function makePhoto(id, overrides = {}) {
  return {
    id,
    filename: `${id}.jpg`,
    mimeType: 'image/jpeg',
    sizeBytes: 204800,
    editedBytes: 0,
    width: 1600,
    height: 1200,
    capturedAt: '2026-11-12T08:00:00.000Z',
    caption: null,
    tags: [],
    isTrashed: false,
    trashedAt: null,
    createdAt: '2026-11-12T08:00:00.000Z',
    updatedAt: '2026-11-12T08:00:00.000Z',
    thumbnailUrl: `https://cdn.example.com/thumbs/${id}.webp`,
    viewUrl: `https://cdn.example.com/view/${id}.jpg`,
    ...overrides,
  };
}

function makeAlbum(id, overrides = {}) {
  return {
    id,
    title: 'Kyoto Autumn',
    description: 'Shrines, tea houses, and red maple leaves across Arashiyama.',
    customDate: '2026-11-10T00:00:00.000Z',
    coverPhotoId: null,
    coverThumbnailUrl: 'https://cdn.example.com/thumbs/p1.webp',
    sortPreference: 'date_taken_desc',
    photoCount: 2,
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-11-15T10:00:00.000Z',
    ...overrides,
  };
}

function renderStandaloneAlbums(props = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AlbumsView {...props} />
    </QueryClientProvider>
  );
}

function renderRoutedApp(initialEntries = ['/albums']) {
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

beforeEach(() => {
  mockUseAuth.mockReturnValue({
    isLoaded: true,
    isSignedIn: true,
    userId: 'user_albums_1',
    getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
  });
});

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe('AlbumsView utilities', () => {
  it('formats UTC-midnight calendar dates using timeZone: UTC without shifting a day', () => {
    const spy = vi.spyOn(Date.prototype, 'toLocaleDateString');
    const formatted = formatCalendarDate('2026-11-10T00:00:00.000Z');
    expect(formatted).toContain('2026');
    expect(formatted).toContain('10');
    expect(spy).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' })
    );

    expect(formatShortDate('2026-11-10T00:00:00.000Z', { utc: true })).toBe(formatted);
    expect(formatCalendarDate(null)).toBe('—');
  });

  it('preserves Unicode and emoji in .zip filenames while stripping filesystem-forbidden chars', () => {
    expect(sanitizeZipFilename('Tokyo 🌸 2026 / Day:1?')).toBe('Tokyo-🌸-2026-Day1');
    expect(sanitizeZipFilename('日本語 アルバム 🎌')).toBe('日本語-アルバム-🎌');
    expect(sanitizeZipFilename('a*b"c<d>e|f\\g')).toBe('abcdefg');
    expect(sanitizeZipFilename(`bad${String.fromCharCode(0)}name${String.fromCharCode(31)}`)).toBe(
      'badname'
    );
    expect(sanitizeZipFilename('???')).toBe('album');
  });
});

describe('AlbumsView (Colorize, Distill, Shape, Harden, Adapt)', () => {
  it('enforces Cozy Kawaii Stationery tokens, heading hierarchy, touch targets, reduced motion, and index search/sort', async () => {
    const albums = [
      makeAlbum('alb_1', {
        title: 'Zebra Safari',
        description: 'Morning drive through the savanna plains',
        customDate: '2026-08-01T00:00:00.000Z',
        photoCount: 4,
        createdAt: '2026-11-01T10:00:00.000Z',
      }),
      makeAlbum('alb_2', {
        title: 'Alps Winter',
        description: null,
        customDate: null,
        photoCount: 12,
        createdAt: '2026-11-18T10:00:00.000Z',
      }),
    ];

    let resolveList;
    const pendingListPromise = new Promise((resolve) => {
      resolveList = resolve;
    });

    axios.defaults.adapter = vi.fn(async (config) => {
      const parsed = new URL(axios.getUri(config), 'http://localhost');
      if (parsed.pathname === '/api/albums' && config.method?.toUpperCase() === 'GET') {
        return pendingListPromise.then(() => adapterResponse(config, { albums }));
      }
      return adapterResponse(config, {}, 404);
    });

    const { container } = renderStandaloneAlbums();

    const loadingStatus = screen.getByRole('status', { name: 'Loading albums' });
    expect(loadingStatus.querySelectorAll('[aria-hidden="true"]')).toHaveLength(3);
    expect(loadingStatus.querySelector('button')).toBeNull();

    resolveList();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 3, name: 'Zebra Safari' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 3, name: 'Alps Winter' })).toBeInTheDocument();
    });
    expect(loadingStatus).not.toBeInTheDocument();

    // No legacy dark theme tokens anywhere
    const html = container.innerHTML;
    expect(html).not.toMatch(/\b(bg|text|border)-(zinc|sky|emerald|rose|amber)-/);
    expect(html).not.toContain('text-white');
    expect(html).not.toContain('backdrop-blur');
    // Folio covers keep a neutral matte and stay still on hover.
    expect(html).toContain('bg-[#1E1E20]');
    expect(screen.getByRole('img', { name: 'Zebra Safari' }).className).not.toContain('group-hover:scale');

    // Heading hierarchy h2 -> h3
    expect(screen.getByRole('heading', { level: 2, name: 'Albums' })).toBeInTheDocument();

    // New Album is collapsed when albums.length > 0
    expect(screen.queryByRole('form', { name: 'Create album' })).not.toBeInTheDocument();
    const newAlbumBtn = screen.getByRole('button', { name: 'New Album' });
    expect(newAlbumBtn.className).toContain('min-h-11');
    expect(newAlbumBtn.className).toContain('focus-visible:outline-[#C43670]');

    // Album cards display event dates when available, show 2-line clamped description, and use AA+ Deep Berry Ink (#6B1B3D) on Blush/Cherry surfaces
    expect(screen.getByText(/Event:/i)).toBeInTheDocument();
    expect(screen.queryByText(/Created:/i)).not.toBeInTheDocument();
    const descEl = screen.getByText('Morning drive through the savanna plains');
    expect(descEl.className).toContain('line-clamp-2');
    expect(descEl.className).toContain('text-[#6B1B3D]');
    expect(descEl.className).not.toContain('text-[#9B5672]');
    for (const blushEl of container.querySelectorAll('[class*="bg-[#FBD9E5]"], [class*="bg-[#FBC2D6]"], [class*="bg-[#F3CC97]"]')) {
      for (const mutedEl of blushEl.querySelectorAll('[class*="text-[#9B5672]"]')) {
        // #9B5672 is only WCAG AA on Champagne (#FBF4EB) surfaces
        expect(mutedEl.closest('[class*="bg-[#FBF4EB]"]')).not.toBeNull();
      }
    }

    // Sort albums by Name A–Z and Most Photos
    const sortSelect = screen.getByLabelText('Sort albums by');
    expect(sortSelect.className).toContain('text-base');
    fireEvent.change(sortSelect, { target: { value: 'name_asc' } });
    let headings = screen.getAllByRole('heading', { level: 3 }).map((el) => el.textContent);
    expect(headings).toEqual(['Alps Winter', 'Zebra Safari']);

    fireEvent.change(sortSelect, { target: { value: 'event_date' } });
    headings = screen.getAllByRole('heading', { level: 3 }).map((el) => el.textContent);
    expect(headings).toEqual(['Zebra Safari', 'Alps Winter']);

    fireEvent.change(sortSelect, { target: { value: 'most_photos' } });
    headings = screen.getAllByRole('heading', { level: 3 }).map((el) => el.textContent);
    expect(headings).toEqual(['Alps Winter', 'Zebra Safari']);

    // Search albums filters list and provides Clear search on empty match
    const searchToggle = screen.getByRole('button', { name: 'Search albums' });
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    fireEvent.click(searchToggle);
    const searchInput = screen.getByRole('searchbox', { name: 'Search albums' });
    expect(searchInput).toHaveFocus();
    fireEvent.change(searchInput, { target: { value: 'savanna' } });
    expect(screen.getByText('Zebra Safari')).toBeInTheDocument();
    expect(screen.queryByText('Alps Winter')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'nonexistent-xyz' } });
    expect(screen.getByText('No matching albums')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('Alps Winter')).toBeInTheDocument();
    fireEvent.keyDown(searchInput, { key: 'Escape' });
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(searchToggle).toHaveFocus();
  });

  it('auto-opens New Album when empty, allows optional photoIds selection, and renders inline Cozy Kawaii SVG illustration', async () => {
    const libraryPhotos = [
      makePhoto('p_lib_1', { filename: 'sakura.jpg' }),
      makePhoto('p_lib_2', { filename: 'ramen.jpg' }),
    ];
    const albums = [];
    const createdPayloads = [];

    axios.defaults.adapter = vi.fn(async (config) => {
      const method = config.method?.toUpperCase() ?? 'GET';
      const parsed = new URL(axios.getUri(config), 'http://localhost');

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [...albums] });
      }
      if (parsed.pathname === '/api/photos' && method === 'GET') {
        return adapterResponse(config, { photos: libraryPhotos, total: libraryPhotos.length });
      }
      if (parsed.pathname === '/api/albums' && method === 'POST') {
        const body = JSON.parse(config.data);
        createdPayloads.push(body);
        const created = makeAlbum('alb_new', {
          title: body.title,
          photoCount: body.photoIds?.length ?? 0,
        });
        albums.push(created);
        return adapterResponse(config, { album: created }, 201);
      }
      return adapterResponse(config, {}, 404);
    });

    const { container } = renderStandaloneAlbums();

    await waitFor(() => {
      expect(screen.getByText('No albums yet')).toBeInTheDocument();
    });

    // Empty index auto-opens New Album with unified Album Title label and SVG illustration
    expect(screen.getByLabelText('Album Title')).toBeInTheDocument();
    expect(container.querySelector('svg [stroke="#C43670"]')).not.toBeNull();

    // Pick optional photos via modal
    fireEvent.click(screen.getByRole('button', { name: /Choose Photos/i }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('sakura.jpg')).toBeInTheDocument();
    expect(within(dialog).getByText(/Showing 2 of 2/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /sakura\.jpg/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select 1 Photo' }));

    expect(screen.getByRole('button', { name: 'Selected Photos (1)' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Album Title'), { target: { value: 'Japan 2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Album' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Created album "Japan 2026".');
      expect(screen.getByRole('button', { name: 'Open Album' })).toBeInTheDocument();
    });
    expect(createdPayloads[0]).toEqual(
      expect.objectContaining({
        title: 'Japan 2026',
        photoIds: ['p_lib_1'],
      })
    );
  });

  it('supports collapsed Edit Details with dirty-state protection, instant sort pills, visual cover picker, Edited badge, and Add Photos modal', async () => {
    const p1 = makePhoto('p1', { filename: 'sunset.jpg', sizeBytes: 512000, editedBytes: 420000 });
    const p2 = makePhoto('p2', { filename: 'temple.jpg', sizeBytes: 102400, editedBytes: 0 });
    const p3 = makePhoto('p3', { filename: 'lantern.jpg', sizeBytes: 307200, caption: 'Night glow' });

    let album = makeAlbum('alb_detail', {
      title: 'Kyoto',
      coverPhotoId: 'p1',
      sortPreference: 'date_taken_desc',
      photoCount: 2,
      updatedAt: '2026-11-15T10:00:00.000Z',
    });
    let albumPhotos = [p1, p2];
    const patchPayloads = [];
    const addPayloads = [];

    axios.defaults.adapter = vi.fn(async (config) => {
      const method = config.method?.toUpperCase() ?? 'GET';
      const parsed = new URL(axios.getUri(config), 'http://localhost');

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [album] });
      }
      if (parsed.pathname === '/api/albums/alb_detail' && method === 'GET') {
        return adapterResponse(config, { album, photos: [...albumPhotos] });
      }
      if (parsed.pathname === '/api/albums/alb_detail' && method === 'PATCH') {
        const patch = JSON.parse(config.data);
        patchPayloads.push(patch);
        album = {
          ...album,
          ...patch,
          updatedAt: new Date(Date.parse(album.updatedAt) + 60_000).toISOString(),
        };
        return adapterResponse(config, { album });
      }
      if (parsed.pathname === '/api/photos' && method === 'GET') {
        const q = (parsed.searchParams.get('q') ?? '').trim().toLowerCase();
        const all = [p1, p2, p3];
        const filtered = q
          ? all.filter(
              (item) =>
                item.filename.toLowerCase().includes(q) ||
                (item.caption ?? '').toLowerCase().includes(q)
            )
          : all;
        return adapterResponse(config, { photos: filtered, total: filtered.length });
      }
      if (parsed.pathname === '/api/albums/alb_detail/photos' && method === 'POST') {
        const body = JSON.parse(config.data);
        addPayloads.push(body);
        albumPhotos = [p1, p2, p3];
        album = { ...album, photoCount: albumPhotos.length };
        return adapterResponse(config, { album, addedCount: body.photoIds.length });
      }
      return adapterResponse(config, {}, 404);
    });

    renderStandaloneAlbums({ selectedAlbumId: 'alb_detail', onSelectAlbum: vi.fn() });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Kyoto' })).toBeInTheDocument();
    });

    // Photos lead above the fold; Edit Details is collapsed by default
    expect(screen.queryByRole('form', { name: 'Edit album details' })).not.toBeInTheDocument();
    expect(screen.getByText('sunset.jpg')).toBeInTheDocument();
    expect(screen.getByText('500.0 KB')).toBeInTheDocument();
    expect(screen.getByText('Edited')).toBeInTheDocument();
    expect(screen.getByText('Cover')).toBeInTheDocument();

    // Open Edit Details from Album menu: Save Album is disabled while clean or whitespace-only padded
    fireEvent.click(screen.getByRole('button', { name: 'Album menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit Details' }));
    const titleInput = screen.getByLabelText('Album Title');
    const saveBtn = screen.getByRole('button', { name: 'Save Album' });
    expect(saveBtn).toBeDisabled();
    fireEvent.change(titleInput, { target: { value: 'Kyoto   ' } });
    expect(saveBtn).toBeDisabled();

    // Make form dirty, verify X/Esc unsaved guard, then click compact sort (updating album.updatedAt!)
    fireEvent.change(titleInput, { target: { value: 'Kyoto Unsaved Draft' } });
    expect(saveBtn).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Close edit details' }));
    expect(
      screen.getByText('You have unsaved album details. Discard your edits?')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep Editing' }));
    expect(screen.getByLabelText('Album Title')).toHaveValue('Kyoto Unsaved Draft');

    fireEvent.change(screen.getByLabelText('Sort photos by'), { target: { value: 'size_desc' } });
    await waitFor(() => {
      expect(screen.getByText('Sorted photos by File Size.')).toBeInTheDocument();
    });
    expect(patchPayloads).toContainEqual({ sortPreference: 'size_desc' });
    // Dirty draft MUST NOT be wiped out when album.updatedAt updated!
    expect(screen.getByLabelText('Album Title')).toHaveValue('Kyoto Unsaved Draft');

    // Visual cover action inside single per-card overflow menu updates coverPhotoId and shows status notice
    fireEvent.click(screen.getByRole('button', { name: 'Photo actions for temple.jpg' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Set as Cover' }));
    await waitFor(() => {
      expect(screen.getByText('Updated cover photo to "temple.jpg".')).toBeInTheDocument();
    });
    expect(patchPayloads).toContainEqual({ coverPhotoId: 'p2' });
    // Still preserves dirty Edit Details input
    expect(screen.getByLabelText('Album Title')).toHaveValue('Kyoto Unsaved Draft');

    // Save Edit Details now succeeds and auto-closes Edit Details panel
    fireEvent.click(screen.getByRole('button', { name: 'Save Album' }));
    await waitFor(() => {
      expect(screen.getByText('Saved changes to "Kyoto Unsaved Draft".')).toBeInTheDocument();
      expect(screen.queryByRole('form', { name: 'Edit album details' })).not.toBeInTheDocument();
    });

    // Open Add Photos modal via unified Add Photos menu: excludes p1 & p2 already in album, shows p3 + metadata
    const addPhotosTrigger = screen.getByRole('button', { name: 'Add Photos' });
    fireEvent.click(addPhotosTrigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'From Library' }));
    const modal = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(modal).getByText('lantern.jpg')).toBeInTheDocument();
      expect(within(modal).getByText('300.0 KB')).toBeInTheDocument();
    });
    expect(within(modal).queryByText('sunset.jpg')).not.toBeInTheDocument();
    expect(within(modal).queryByText('temple.jpg')).not.toBeInTheDocument();

    // Verify background inert + Tab focus trap
    expect(addPhotosTrigger.closest('[inert]')).not.toBeNull();
    const closePickerBtn = within(modal).getByRole('button', { name: 'Close photo picker' });
    closePickerBtn.focus();
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(within(modal).getByRole('button', { name: 'Cancel' })).toHaveFocus();

    fireEvent.change(within(modal).getByLabelText('Search library photos'), {
      target: { value: 'Night' },
    });
    await waitFor(() => {
      expect(within(modal).getByText(/Showing 1 of 1/)).toBeInTheDocument();
      expect(within(modal).getByText('lantern.jpg')).toBeInTheDocument();
    });

    fireEvent.click(within(modal).getByRole('button', { name: /lantern\.jpg/i }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Add 1 Photo' }));

    await waitFor(() => {
      expect(addPayloads).toEqual([{ photoIds: ['p3'] }]);
      expect(screen.getByText('Added 1 photo to "Kyoto Unsaved Draft".')).toBeInTheDocument();
    });
    // Background inert is cleaned up and focus restored to Add Photos trigger
    expect(addPhotosTrigger.closest('[inert]')).toBeNull();
    expect(addPhotosTrigger).toHaveFocus();
  });

  it('surfaces swallowed remove/delete errors, retries failed queries, handles safe Delete dialog, and supports photo removal Undo', async () => {
    const p1 = makePhoto('p1', { filename: 'one.jpg' });
    let album = makeAlbum('alb_hard', { title: 'Hardening Test', photoCount: 1 });
    let albumPhotos = [p1];
    let failAlbumsList = true;
    let failDetail = true;
    let failRemove = true;
    let failDelete = true;
    const readdedPayloads = [];

    axios.defaults.adapter = vi.fn(async (config) => {
      const method = config.method?.toUpperCase() ?? 'GET';
      const parsed = new URL(axios.getUri(config), 'http://localhost');

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        if (failAlbumsList) {
          failAlbumsList = false;
          return adapterError(config, 500, 'SERVER_ERROR', 'Albums list offline');
        }
        return adapterResponse(config, { albums: [album] });
      }
      if (parsed.pathname === '/api/albums/alb_hard' && method === 'GET') {
        if (failDetail) {
          failDetail = false;
          return adapterError(config, 500, 'SERVER_ERROR', 'Album detail offline');
        }
        return adapterResponse(config, { album, photos: [...albumPhotos] });
      }
      if (parsed.pathname === '/api/albums/alb_hard/photos/p1' && method === 'DELETE') {
        if (failRemove) {
          failRemove = false;
          return adapterError(config, 500, 'REMOVE_FAILED', 'Could not detach photo');
        }
        albumPhotos = [];
        album = { ...album, photoCount: 0 };
        return adapterResponse(config, { album, removed: true });
      }
      if (parsed.pathname === '/api/albums/alb_hard/photos' && method === 'POST') {
        const body = JSON.parse(config.data);
        readdedPayloads.push(body);
        albumPhotos = [p1];
        album = { ...album, photoCount: 1 };
        return adapterResponse(config, { album, addedCount: 1 });
      }
      if (parsed.pathname === '/api/albums/alb_hard' && method === 'DELETE') {
        if (failDelete) {
          failDelete = false;
          return adapterError(config, 500, 'DELETE_FAILED', 'Could not delete album');
        }
        return adapterResponse(config, {
          deleted: true,
          id: 'alb_hard',
          mode: 'album_only',
          trashedPhotosCount: 0,
        });
      }
      return adapterResponse(config, {}, 404);
    });

    renderStandaloneAlbums();

    // 1. albumsQuery.error renders role="alert" + Retry
    const listAlert = await screen.findByRole('alert');
    expect(listAlert).toHaveTextContent('Something went wrong. Please try again.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    fireEvent.click(await screen.findByRole('button', { name: /Hardening Test/i }));

    // 2. detailQuery.error renders role="alert" + Retry
    const detailAlert = await screen.findByRole('alert');
    expect(detailAlert).toHaveTextContent('Something went wrong. Please try again.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(screen.getByText('one.jpg')).toBeInTheDocument();
    });

    // 3. Previously swallowed removePhotoMutation.error shows dismissible alert
    fireEvent.click(screen.getByRole('button', { name: 'Photo actions for one.jpg' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from Album' }));
    const removeAlert = await screen.findByRole('alert');
    expect(removeAlert).toHaveTextContent('Something went wrong. Please try again.');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss error' }));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    // 4. Successful remove shows Undo banner & empty album state with Trash option hidden in Delete dialog
    fireEvent.click(screen.getByRole('button', { name: 'Photo actions for one.jpg' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from Album' }));
    await waitFor(() => {
      expect(
        screen.getByText('Removed from the album. The photo is still in your Library.')
      ).toBeInTheDocument();
      expect(screen.getByText('This album has no photos yet')).toBeInTheDocument();
    });

    // Open Delete dialog when photos.length === 0: Trash option hidden, Cancel focused, Tab trapped, background inert, Escape restores focus to trigger
    const albumMenuTrigger = screen.getByRole('button', { name: 'Album menu' });
    fireEvent.click(albumMenuTrigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete Album' }));
    const emptyDialog = await screen.findByRole('alertdialog');
    expect(albumMenuTrigger.closest('[inert]')).not.toBeNull();
    expect(within(emptyDialog).getByText(/0 photos/i)).toBeInTheDocument();
    expect(
      within(emptyDialog).queryByRole('button', { name: /Move Photos to Trash/i })
    ).not.toBeInTheDocument();
    const cancelBtn = within(emptyDialog).getByRole('button', { name: 'Cancel' });
    const keepPhotosBtn = within(emptyDialog).getByRole('button', {
      name: 'Delete Album Only (Keep Photos)',
    });
    expect(cancelBtn).toHaveFocus();
    // Shift+Tab from first button wraps to last button inside dialog
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(keepPhotosBtn).toHaveFocus();
    // Tab from last button wraps back to first button
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(cancelBtn).toHaveFocus();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(albumMenuTrigger.closest('[inert]')).toBeNull();
    expect(albumMenuTrigger).toHaveFocus();

    // 5. Click Undo to restore photo back to album
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      expect(readdedPayloads).toEqual([{ photoIds: ['p1'] }]);
      expect(screen.getByText('Restored photo to album.')).toBeInTheDocument();
      expect(screen.getByText('one.jpg')).toBeInTheDocument();
    });

    // 6. Open Delete dialog when photos.length === 1: distinct danger treatment separated from positive #C43670 CTA
    fireEvent.click(screen.getByRole('button', { name: 'Album menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete Album' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/30 days/i)).toBeInTheDocument();
    const deleteWithTrashBtn = within(dialog).getByRole('button', {
      name: 'Delete Album & Move Photos to Trash',
    });
    expect(deleteWithTrashBtn.className).toContain('bg-[#6B1B3D]');
    expect(deleteWithTrashBtn.className).not.toContain('bg-[#C43670]');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete Album Only (Keep Photos)' }));
    const deleteAlert = await within(dialog).findByRole('alert');
    expect(deleteAlert).toHaveTextContent('Something went wrong. Please try again.');

    // Retry delete succeeds and shows completion notice on index
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete Album Only (Keep Photos)' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Deleted album "Hardening Test".');
    });
  });

  it('supports in-album batch selection for Download Selected (.zip) honoring stripExif and Remove Selected', async () => {
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:selected-zip');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      const p1 = makePhoto('p1', { filename: 'alpha.jpg' });
      const p2 = makePhoto('p2', { filename: 'beta.jpg' });
      let album = makeAlbum('alb_batch', { title: 'Tokyo 🌸', photoCount: 2 });
      let albumPhotos = [p1, p2];
      const zipPayloads = [];
      const removedIds = [];

      axios.defaults.adapter = vi.fn(async (config) => {
        const method = config.method?.toUpperCase() ?? 'GET';
        const parsed = new URL(axios.getUri(config), 'http://localhost');

        if (parsed.pathname === '/api/albums' && method === 'GET') {
          return adapterResponse(config, { albums: [album] });
        }
        if (parsed.pathname === '/api/albums/alb_batch' && method === 'GET') {
          return adapterResponse(config, { album, photos: [...albumPhotos] });
        }
        if (parsed.pathname === '/api/exports/zip' && method === 'POST') {
          zipPayloads.push(JSON.parse(config.data));
          return adapterResponse(config, new Blob(['PK\x03\x04zip'], { type: 'application/zip' }));
        }
        if (parsed.pathname.startsWith('/api/albums/alb_batch/photos/') && method === 'DELETE') {
          const photoId = parsed.pathname.split('/').pop();
          removedIds.push(photoId);
          albumPhotos = albumPhotos.filter((p) => p.id !== photoId);
          album = { ...album, photoCount: albumPhotos.length };
          return adapterResponse(config, { album, removed: true });
        }
        return adapterResponse(config, {}, 404);
      });

      renderStandaloneAlbums({ selectedAlbumId: 'alb_batch', onSelectAlbum: vi.fn() });

      await waitFor(() => {
        expect(screen.getByText('alpha.jpg')).toBeInTheDocument();
      });

      // Toggle Select mode
      fireEvent.click(screen.getByRole('button', { name: 'Select' }));
      expect(screen.getByText('0 selected')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /alpha\.jpg/i }));
      expect(screen.getByText(/1 selected · 200\.0 KB/)).toBeInTheDocument();

      // Uncheck co-located GPS strip inside batch bar and download selected ZIP
      const batchBar = screen.getByRole('region', { name: 'Album batch selection actions' });
      fireEvent.click(within(batchBar).getByLabelText('Remove location and camera details'));
      fireEvent.click(within(batchBar).getByRole('button', { name: 'Download Selected (.zip)' }));

      await waitFor(() => {
        expect(zipPayloads).toEqual([{ photoIds: ['p1'], stripExif: false }]);
        expect(screen.getByRole('status')).toHaveTextContent('Downloaded "Tokyo-🌸-selected.zip".');
      });
      expect(clickSpy).toHaveBeenCalledTimes(1);

      // Remove Selected uses distinct danger styling separated from positive #C43670 CTA
      const removeSelectedBtn = within(batchBar).getByRole('button', { name: 'Remove Selected' });
      expect(removeSelectedBtn.className).toContain('bg-[#6B1B3D]');
      expect(removeSelectedBtn.className).not.toContain('bg-[#C43670]');
      fireEvent.click(removeSelectedBtn);
      await waitFor(() => {
        expect(removedIds).toEqual(['p1']);
        expect(
          screen.getByText('Removed from the album. The photo is still in your Library.')
        ).toBeInTheDocument();
      });
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('keeps mobile selection actions in a compact disclosure', async () => {
    const previousWidth = window.innerWidth;
    window.innerWidth = 390;
    const album = makeAlbum('alb_mobile', { photoCount: 1 });
    const photo = makePhoto('mobile_photo');

    axios.defaults.adapter = vi.fn(async (config) => {
      const parsed = new URL(axios.getUri(config), 'http://localhost');
      if (parsed.pathname === '/api/albums') {
        return adapterResponse(config, { albums: [album] });
      }
      if (parsed.pathname === '/api/albums/alb_mobile') {
        return adapterResponse(config, { album, photos: [photo] });
      }
      return adapterResponse(config, {}, 404);
    });

    try {
      renderStandaloneAlbums({ selectedAlbumId: 'alb_mobile', onSelectAlbum: vi.fn() });
      await screen.findByText('mobile_photo.jpg');
      expect(screen.getAllByLabelText('Sort photos by')).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: 'Select' }));
      const batchBar = screen.getByRole('region', { name: 'Album batch selection actions' });
      expect(batchBar).toHaveTextContent('0 selected');
      expect(within(batchBar).getByText('Actions')).toBeInTheDocument();
      expect(batchBar.querySelector('details')).not.toHaveAttribute('open');
      fireEvent.click(within(batchBar).getByText('Actions'));
      expect(batchBar.querySelector('details')).toHaveAttribute('open');
      expect(within(batchBar).getByRole('button', { name: 'Download Selected (.zip)' })).toBeDisabled();
      expect(screen.queryByLabelText('Sort photos by')).toBeNull();
    } finally {
      window.innerWidth = previousWidth;
      fireEvent.resize(window);
    }
  });

  it('preserves /albums/:albumId route, returns to /albums when clicking active Albums tab, updates album count, and targets open album on upload', async () => {
    const p1 = makePhoto('p1', { filename: 'existing.jpg' });
    const uploadedPhoto = makePhoto('p_up_1', { filename: 'fresh.jpg' });
    let album = makeAlbum('alb_route_1', { title: 'Palawan Trip', photoCount: 1 });
    let albumPhotos = [p1];
    const attachedCalls = [];

    axios.defaults.adapter = vi.fn(async (config) => {
      const method = config.method?.toUpperCase() ?? 'GET';
      const parsed = new URL(axios.getUri(config), 'http://localhost');

      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_albums_1',
            email: 'u@example.com',
            username: 'u',
            storageUsedBytes: 1000,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-01T00:00:00.000Z',
          },
        });
      }
      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [album] });
      }
      if (parsed.pathname === '/api/albums/alb_route_1' && method === 'GET') {
        return adapterResponse(config, { album, photos: [...albumPhotos] });
      }
      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        return adapterResponse(config, {
          items: [
            {
              photoId: 'p_up_1',
              filename: 'fresh.jpg',
              mimeType: 'image/jpeg',
              sizeBytes: 12,
              objectKey: 'u/p_up_1.jpg',
              uploadUrl: 'https://upload.example.com/cloudinary',
              method: 'POST',
              headers: {},
              fields: { signature: 'sig' },
              expiresAt: '2026-11-20T00:00:00.000Z',
            },
          ],
        });
      }
      if (config.url === 'https://upload.example.com/cloudinary') {
        return adapterResponse(config, { ok: true }, 200);
      }
      if (parsed.pathname === '/api/photos/p_up_1/complete' && method === 'POST') {
        return adapterResponse(config, {
          photo: uploadedPhoto,
          user: {
            id: 'user_albums_1',
            email: 'u@example.com',
            username: 'u',
            storageUsedBytes: 1012,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-01T00:00:00.000Z',
          },
        });
      }
      if (parsed.pathname === '/api/albums/alb_route_1/photos' && method === 'POST') {
        const body = JSON.parse(config.data);
        attachedCalls.push(body);
        albumPhotos = [p1, uploadedPhoto];
        album = { ...album, photoCount: 2 };
        return adapterResponse(config, { album, addedCount: body.photoIds.length });
      }
      return adapterResponse(config, { photos: [p1], total: 1 });
    });

    renderRoutedApp(['/albums/alb_route_1']);

    // Deep-linked /albums/:albumId opens detail directly & album count reflects album photo count
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Palawan Trip' })).toBeInTheDocument();
      expect(screen.getByText('existing.jpg')).toBeInTheDocument();
    });
    expect(screen.getByText('1 photo')).toBeInTheDocument();

    // Open Upload popover via Add Photos -> Upload from Device -> shows explicit "Uploading into \"Palawan Trip\"" banner and attaches completed upload
    fireEvent.click(screen.getByRole('button', { name: 'Add Photos' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Upload from Device' }));
    expect(await screen.findByText('Uploading into "Palawan Trip"')).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Upload photos');
    const file = new File(['jpeg-content'], 'fresh.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(attachedCalls).toEqual([{ photoIds: ['p_up_1'] }]);
      expect(screen.getByText('Added 1 photo to "Palawan Trip".')).toBeInTheDocument();
      expect(screen.getAllByText('fresh.jpg').length).toBeGreaterThanOrEqual(1);
    });

    // Clicking active Albums tab returns to /albums index root and switches index count back to album count
    fireEvent.click(screen.getByRole('tab', { name: 'Albums' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Albums' })).toBeInTheDocument();
      expect(screen.getByText('1 album')).toBeInTheDocument();
    });
  });

  it('hardens AddPhotosModal pagination/empty-library, Select Esc + >25 batch removal + plural Undo, per-card Removing, ZIP cancel, and View Trash', async () => {
    const albumPhotos = Array.from({ length: 27 }, (_, idx) =>
      makePhoto(`ap_${idx + 1}`, {
        filename: `shot_${idx + 1}.jpg`,
        sizeBytes: 102400,
      })
    );
    const page1Library = Array.from({ length: 60 }, (_, idx) =>
      makePhoto(`lib_${idx + 1}`, { filename: `lib_${idx + 1}.jpg`, sizeBytes: 51200 })
    );
    const page2Library = Array.from({ length: 15 }, (_, idx) =>
      makePhoto(`lib_${idx + 61}`, { filename: `lib_${idx + 61}.jpg`, sizeBytes: 51200 })
    );

    let album = makeAlbum('alb_harden', { title: 'Mega Trip', photoCount: 27 });
    let currentPhotos = [...albumPhotos];
    let emptyLibraryMode = false;
    const onUploadToAlbum = vi.fn();
    const onViewTrash = vi.fn();
    let resolvePendingRemove;
    let holdSingleRemove = false;

    axios.defaults.adapter = vi.fn(async (config) => {
      const method = config.method?.toUpperCase() ?? 'GET';
      const parsed = new URL(axios.getUri(config), 'http://localhost');

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [album] });
      }
      if (parsed.pathname === '/api/albums/alb_harden' && method === 'GET') {
        return adapterResponse(config, { album, photos: [...currentPhotos] });
      }
      if (parsed.pathname === '/api/photos' && method === 'GET') {
        if (emptyLibraryMode) {
          return adapterResponse(config, { photos: [], total: 0 });
        }
        const offset = Number(parsed.searchParams.get('offset') ?? 0);
        const photos = offset === 0 ? page1Library : page2Library;
        return adapterResponse(config, { photos, total: 75 });
      }
      if (parsed.pathname === '/api/exports/zip' && method === 'POST') {
        return new Promise((_resolve, reject) => {
          config.signal?.addEventListener('abort', () => {
            const abortErr = new Error('canceled');
            abortErr.name = 'CanceledError';
            abortErr.code = 'ERR_CANCELED';
            reject(abortErr);
          });
        });
      }
      if (parsed.pathname.startsWith('/api/albums/alb_harden/photos/') && method === 'DELETE') {
        const photoId = parsed.pathname.split('/').pop();
        if (holdSingleRemove) {
          holdSingleRemove = false;
          await new Promise((resolve) => {
            resolvePendingRemove = resolve;
          });
        }
        currentPhotos = currentPhotos.filter((p) => p.id !== photoId);
        album = { ...album, photoCount: currentPhotos.length };
        return adapterResponse(config, { album, removed: true });
      }
      if (parsed.pathname === '/api/albums/alb_harden' && method === 'DELETE') {
        return adapterResponse(config, {
          deleted: true,
          id: 'alb_harden',
          mode: 'with_photos_trash',
          trashedPhotosCount: currentPhotos.length || 1,
        });
      }
      return adapterResponse(config, {}, 404);
    });

    const onSelectAlbum = vi.fn();
    const { rerender } = renderStandaloneAlbums({
      selectedAlbumId: 'alb_harden',
      onSelectAlbum,
      onUploadToAlbum,
      onViewTrash,
    });

    await waitFor(() => {
      expect(screen.getByText('shot_1.jpg')).toBeInTheDocument();
    });

    // 1. AddPhotosModal pagination (60 -> Load more -> 75)
    fireEvent.click(screen.getByRole('button', { name: 'Add Photos' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'From Library' }));
    const pickerModal = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(pickerModal).getByText(/Showing 60 of 75/)).toBeInTheDocument();
    });
    fireEvent.click(within(pickerModal).getByRole('button', { name: 'Load more' }));
    await waitFor(() => {
      expect(within(pickerModal).getByText(/Showing 75 of 75/)).toBeInTheDocument();
      expect(within(pickerModal).getByText('lib_75.jpg')).toBeInTheDocument();
    });
    fireEvent.keyDown(window, { key: 'Escape' });

    // 2. Empty-library state separated from all-already-added ("No photos in your Library yet" + "Upload Photos")
    emptyLibraryMode = true;
    fireEvent.click(screen.getByRole('button', { name: 'Add Photos' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'From Library' }));
    const emptyPicker = await screen.findByRole('dialog');
    fireEvent.change(within(emptyPicker).getByLabelText('Search library photos'), {
      target: { value: 'a' },
    });
    fireEvent.change(within(emptyPicker).getByLabelText('Search library photos'), {
      target: { value: '' },
    });
    // Close & verify fresh empty-library modal via standalone render below; close first
    fireEvent.keyDown(window, { key: 'Escape' });

    // 3. Per-card Removing… feedback while single remove is pending
    holdSingleRemove = true;
    fireEvent.click(screen.getByRole('button', { name: 'Photo actions for shot_1.jpg' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from Album' }));
    expect(await screen.findByText('Removing…')).toBeInTheDocument();
    resolvePendingRemove();
    await waitFor(() => {
      expect(screen.queryByText('shot_1.jpg')).not.toBeInTheDocument();
    });

    // 4. ZIP export progress shows count + size and supports Cancel ZIP
    fireEvent.click(screen.getByRole('button', { name: 'Album menu' }));
    expect(screen.getByText(/26 photos · 2\.5 MB/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Download All (.zip)' }));
    expect(await screen.findByText(/Zipping 26 photos \(2\.5 MB\)…/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel ZIP' }));
    await waitFor(() => {
      expect(screen.getByText('ZIP export cancelled.')).toBeInTheDocument();
    });

    // 5. Select mode Esc exit + lifting 25-photo cap for non-ZIP batch removals + plural Undo copy
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    expect(screen.getByRole('region', { name: 'Album batch selection actions' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('region', { name: 'Album batch selection actions' })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    const batchBar = screen.getByRole('region', { name: 'Album batch selection actions' });
    fireEvent.click(within(batchBar).getByRole('button', { name: /Select All \(26\)/ }));
    expect(within(batchBar).getByText(/26 selected/)).toBeInTheDocument();
    // ZIP disabled above 25, but Remove Selected remains enabled for all 26!
    expect(
      within(batchBar).getByRole('button', { name: 'Download Selected (.zip)' })
    ).toBeDisabled();
    const removeBtn = within(batchBar).getByRole('button', { name: 'Remove Selected' });
    expect(removeBtn).toBeEnabled();
    fireEvent.click(removeBtn);

    await waitFor(() => {
      expect(
        screen.getByText('Removed 26 photos from album — originals stay in Library')
      ).toBeInTheDocument();
    });

    // 6. Delete with Trash shows View Trash action on index notice
    currentPhotos = [makePhoto('p_trash_1')];
    album = { ...album, photoCount: 1 };
    const trashClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    rerender(
      <QueryClientProvider client={trashClient}>
        <AlbumsView onUploadToAlbum={onUploadToAlbum} onViewTrash={onViewTrash} />
      </QueryClientProvider>
    );
    fireEvent.click(await screen.findByRole('button', { name: /Mega Trip/i }));
    await screen.findByRole('button', { name: 'Album menu' });
    fireEvent.click(screen.getByRole('button', { name: 'Album menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete Album' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Album & Move Photos to Trash' })
    );
    const viewTrashBtn = await screen.findByRole('button', { name: 'View Trash' });
    fireEvent.click(viewTrashBtn);
    expect(onViewTrash).toHaveBeenCalledTimes(1);
  }, 15_000);

  it('shows separated empty-library state with Upload Photos CTA in AddPhotosModal when total === 0', async () => {
    const album = makeAlbum('alb_empty_lib', { title: 'Empty Lib Album', photoCount: 0 });
    const onUploadToAlbum = vi.fn();

    axios.defaults.adapter = vi.fn(async (config) => {
      const parsed = new URL(axios.getUri(config), 'http://localhost');
      if (parsed.pathname === '/api/albums') {
        return adapterResponse(config, { albums: [album] });
      }
      if (parsed.pathname === '/api/albums/alb_empty_lib') {
        return adapterResponse(config, { album, photos: [] });
      }
      if (parsed.pathname === '/api/photos') {
        return adapterResponse(config, { photos: [], total: 0 });
      }
      return adapterResponse(config, {}, 404);
    });

    renderStandaloneAlbums({
      selectedAlbumId: 'alb_empty_lib',
      onSelectAlbum: vi.fn(),
      onUploadToAlbum,
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Add from Library' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('No photos in your Library yet')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload Photos' }));
    expect(onUploadToAlbum).toHaveBeenCalledTimes(1);
  });

  it('enforces 14px body/control typography, responsive break-words detail heading, tactile press physics, title tooltips, stationery sort select, and zero variant scaffolding', async () => {
    const longTitle = 'SuperLongUnbrokenAlbumTitleForOverflowProtection2026';
    const longFilename = '2026-passport-id-600x600-185kb-compressed-final.jpg';
    const p1 = makePhoto('p_pol_1', { filename: longFilename, sizeBytes: 189440 });
    const p2 = makePhoto('p_pol_2', { filename: 'library-extra-photo-2026.jpg', sizeBytes: 102400 });
    const album = makeAlbum('alb_polish', {
      title: longTitle,
      description: 'Stationery keepsake album description for testing line-clamp tooltip and body size.',
      photoCount: 1,
    });

    axios.defaults.adapter = vi.fn(async (config) => {
      const parsed = new URL(axios.getUri(config), 'http://localhost');
      if (parsed.pathname === '/api/albums') {
        return adapterResponse(config, { albums: [album] });
      }
      if (parsed.pathname === '/api/albums/alb_polish') {
        return adapterResponse(config, { album, photos: [p1] });
      }
      if (parsed.pathname === '/api/photos') {
        return adapterResponse(config, { photos: [p1, p2], total: 2 });
      }
      return adapterResponse(config, {}, 404);
    });

    const { container } = renderStandaloneAlbums();

    const albumTitleHeading = await screen.findByRole('heading', { level: 3, name: longTitle });
    expect(albumTitleHeading).toHaveAttribute('title', longTitle);
    expect(albumTitleHeading.className).toContain('text-base');

    const albumDesc = screen.getByText(/Stationery keepsake album description/);
    expect(albumDesc).toHaveAttribute(
      'title',
      'Stationery keepsake album description for testing line-clamp tooltip and body size.'
    );
    expect(albumDesc.className).toContain('text-sm');

    // No leftover impeccable-variants scaffolding anywhere
    expect(container.innerHTML).not.toContain('data-impeccable-variants');

    // Index card & New Album button apply DESIGN.md §7 tactile press physics
    const albumCardBtn = albumTitleHeading.closest('button');
    expect(albumCardBtn.className).toContain('active:translate-y-[2px]');
    expect(albumCardBtn.className).toContain('active:shadow-none');
    expect(albumCardBtn.className).toContain('motion-reduce:active:translate-y-0');

    const newAlbumBtn = screen.getByRole('button', { name: 'New Album' });
    expect(newAlbumBtn.className).toContain('text-sm');
    expect(newAlbumBtn.className).toContain('active:translate-y-[2px]');
    expect(newAlbumBtn.className).toContain('active:shadow-none');

    // Index sort control is visually aligned with stationery system (appearance-none + sticker shadow + sm:text-sm)
    const indexSortSelect = screen.getByLabelText('Sort albums by');
    expect(indexSortSelect.className).toContain('appearance-none');
    expect(indexSortSelect.className).toContain('shadow-[0_2px_0_#C43670]');
    expect(indexSortSelect.className).toContain('sm:text-sm');

    // Open album detail
    fireEvent.click(albumCardBtn);
    const detailHeading = await screen.findByRole('heading', { level: 2, name: longTitle });
    expect(detailHeading.className).toContain('text-[28px]');
    expect(detailHeading.className).toContain('sm:text-4xl');
    expect(detailHeading.className).toContain('break-words');

    // Detail photo filename uses text-sm and exposes hover title tooltip
    const photoFilenameEl = screen.getByText(longFilename);
    expect(photoFilenameEl).toHaveAttribute('title', longFilename);
    expect(photoFilenameEl.className).toContain('text-sm');

    // Detail sort select shares stationery styling
    const detailSortSelect = screen.getByLabelText('Sort photos by');
    expect(detailSortSelect.className).toContain('appearance-none');
    expect(detailSortSelect.className).toContain('sm:text-sm');

    // AddPhotosModal exposes title tooltip on truncated filenames
    fireEvent.click(screen.getByRole('button', { name: 'Add Photos' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'From Library' }));
    const pickerDialog = await screen.findByRole('dialog');
    const pickerFilename = await within(pickerDialog).findByText('library-extra-photo-2026.jpg');
    expect(pickerFilename).toHaveAttribute('title', 'library-extra-photo-2026.jpg');
    expect(pickerFilename.className).toContain('text-sm');
    fireEvent.keyDown(window, { key: 'Escape' });

    // DeleteAlbumDialog body copy is lifted to text-sm and heading uses break-words
    fireEvent.click(screen.getByRole('button', { name: 'Album menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete Album' }));
    const deleteDialog = await screen.findByRole('alertdialog');
    const deleteHeading = within(deleteDialog).getByRole('heading', { level: 3 });
    expect(deleteHeading.className).toContain('break-words');
    expect(within(deleteDialog).getByText(/This album contains/i).className).toContain('text-sm');
  });

  it('prevents cold deep-link 0 photos flicker and updates HomePage index count while filtering albums', async () => {
    const p1 = makePhoto('p_deep_1', { filename: 'coast.jpg' });
    const p2 = makePhoto('p_deep_2', { filename: 'reef.jpg' });
    const palawan = makeAlbum('alb_deep', {
      title: 'Palawan Coast',
      description: 'El Nido lagoons',
      photoCount: 2,
    });
    const baguio = makeAlbum('alb_baguio', {
      title: 'Baguio Pines',
      description: 'Cool mountain fog',
      photoCount: 1,
    });

    let resolveAlbums;
    let resolveDetail;
    const albumsDeferred = new Promise((resolve) => {
      resolveAlbums = resolve;
    });
    const detailDeferred = new Promise((resolve) => {
      resolveDetail = resolve;
    });

    axios.defaults.adapter = vi.fn(async (config) => {
      const parsed = new URL(axios.getUri(config), 'http://localhost');
      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_albums_1',
            email: 'u@example.com',
            username: 'u',
            storageUsedBytes: 1000,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-01T00:00:00.000Z',
          },
        });
      }
      if (parsed.pathname === '/api/albums') {
        await albumsDeferred;
        return adapterResponse(config, { albums: [palawan, baguio] });
      }
      if (parsed.pathname === '/api/albums/alb_deep') {
        await detailDeferred;
        return adapterResponse(config, { album: palawan, photos: [p1, p2] });
      }
      return adapterResponse(config, { photos: [], total: 0 });
    });

    renderRoutedApp(['/albums/alb_deep']);

    // Cold deep-link must NOT flash "0 photos" while loading
    expect(screen.queryByText('0 photos')).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading album details' })).toBeInTheDocument();

    resolveDetail();
    resolveAlbums();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Palawan Coast' })).toBeInTheDocument();
      expect(screen.getByText('2 photos')).toBeInTheDocument();
    });

    // Return to /albums index and verify index count reflects filtered search counts
    fireEvent.click(screen.getByRole('button', { name: 'Back to Albums' }));
    await waitFor(() => {
      expect(screen.getByText('2 albums')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Search albums' }));
    const searchInput = screen.getByRole('searchbox', { name: 'Search albums' });
    fireEvent.change(searchInput, { target: { value: 'lagoons' } });
    await waitFor(() => {
      expect(screen.getByText('1 of 2 albums')).toBeInTheDocument();
    });

    fireEvent.change(searchInput, { target: { value: 'no-match-xyz' } });
    await waitFor(() => {
      expect(screen.getByText('0 of 2 albums')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => {
      expect(screen.getByText('2 albums')).toBeInTheDocument();
    });
  });

  it('reorders album photos manually via Custom Order, Move Earlier/Later menu buttons, and drag-and-drop', async () => {
    const p1 = makePhoto('p1', { filename: 'first.jpg' });
    const p2 = makePhoto('p2', { filename: 'second.jpg' });
    const p3 = makePhoto('p3', { filename: 'third.jpg' });
    let album = makeAlbum('alb_reorder', {
      title: 'Sequence',
      sortPreference: 'date_taken_desc',
      photoCount: 3,
    });
    let orderedPhotos = [p1, p2, p3];
    const reorderPayloads = [];

    axios.defaults.adapter = vi.fn(async (config) => {
      const method = config.method?.toUpperCase() ?? 'GET';
      const parsed = new URL(axios.getUri(config), 'http://localhost');

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [album] });
      }
      if (parsed.pathname === '/api/albums/alb_reorder' && method === 'GET') {
        return adapterResponse(config, { album, photos: orderedPhotos });
      }
      if (parsed.pathname === '/api/albums/alb_reorder/photos/order' && method === 'PUT') {
        const body = JSON.parse(config.data);
        reorderPayloads.push(body.photoIds);
        const byId = new Map(orderedPhotos.map((item) => [item.id, item]));
        orderedPhotos = body.photoIds.map((id) => byId.get(id)).filter(Boolean);
        album = { ...album, sortPreference: 'custom' };
        return adapterResponse(config, { album, photos: orderedPhotos });
      }
      return adapterResponse(config, {}, 404);
    });

    renderStandaloneAlbums({ selectedAlbumId: 'alb_reorder', onSelectAlbum: vi.fn() });

    await waitFor(() => {
      expect(screen.getByText('first.jpg')).toBeInTheDocument();
    });

    const sortSelect = screen.getByLabelText('Sort photos by');
    expect(within(sortSelect).getByRole('option', { name: 'Custom Order' })).toBeInTheDocument();

    // Reorder via overflow menu: Move first.jpg later -> [p2, p1, p3]
    fireEvent.click(screen.getByRole('button', { name: 'Photo actions for first.jpg' }));
    const moveEarlierDisabled = screen.getByRole('menuitem', { name: 'Move Earlier' });
    expect(moveEarlierDisabled).toBeDisabled();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move Later' }));

    await waitFor(() => {
      expect(reorderPayloads).toEqual([['p2', 'p1', 'p3']]);
      expect(screen.getByText('Saved custom photo order.')).toBeInTheDocument();
      expect(screen.getByLabelText('Sort photos by')).toHaveValue('custom');
    });

    // Reorder via drag-and-drop: drag third.jpg onto second.jpg (index 0) -> [p3, p2, p1]
    const thirdCard = screen.getByText('third.jpg').closest('article');
    const secondCard = screen.getByText('second.jpg').closest('article');
    fireEvent.dragStart(thirdCard, { dataTransfer: { setData: vi.fn(), getData: () => 'p3' } });
    fireEvent.dragOver(secondCard);
    fireEvent.drop(secondCard, { dataTransfer: { getData: () => 'p3' } });

    await waitFor(() => {
      expect(reorderPayloads).toEqual([
        ['p2', 'p1', 'p3'],
        ['p3', 'p2', 'p1'],
      ]);
    });
  });
});
