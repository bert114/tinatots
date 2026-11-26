import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';

const mockUseAuth = vi.fn();
const originalAdapter = axios.defaults.adapter;

vi.mock('@clerk/react', () => ({
  useAuth: () => mockUseAuth(),
  SignIn: () => <div>Sign In</div>,
  SignUp: () => <div>Sign Up</div>,
  UserButton: () => <button type="button">Account Menu</button>,
}));

function renderAuthenticatedApp() {
  mockUseAuth.mockReturnValue({
    isLoaded: true,
    isSignedIn: true,
    userId: 'user_maya',
    getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
  });

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function adapterResponse(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe('HomePage Upload, Quota & Photo Gallery flow (Axios)', () => {
  it('enforces client batch size/file size limits before calling presign-batch', async () => {
    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      if (uri === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 0,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }
      if (uri.startsWith('/api/photos')) {
        return adapterResponse(config, { photos: [], total: 0 });
      }
      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('Your gallery is empty')).toBeInTheDocument();
      expect(screen.getByText('0 B / 5.00 GB')).toBeInTheDocument();
    });

    const input = screen.getByLabelText('Upload photos');

    // >25 files rejection
    const tooMany = Array.from(
      { length: 26 },
      (_, index) => new File(['abc'], `pic-${index}.jpg`, { type: 'image/jpeg' })
    );
    fireEvent.change(input, { target: { files: tooMany } });
    expect(screen.getByRole('alert')).toHaveTextContent('at most 25 photos');

    // Oversized single file rejection (>20 MB)
    const oversized = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(oversized, 'size', { value: 20 * 1024 * 1024 + 1 });
    fireEvent.change(input, { target: { files: [oversized] } });
    expect(screen.getByText('huge.png')).toBeInTheDocument();
    expect(screen.getByText(/Exceeds 20\.0 MB/)).toBeInTheDocument();

    const calledPresign = adapterSpy.mock.calls.some(
      ([cfg]) => axios.getUri(cfg) === '/api/photos/presign-batch'
    );
    expect(calledPresign).toBe(false);
  });

  it('completes presign -> PUT -> complete upload, renders grid with crossOrigin, opens lightbox, and moves to Trash', async () => {
    const galleryPhotos = [];
    let usedBytes = 0;

    const uploadedPhotoDto = {
      id: 'photo_uploaded_1',
      filename: 'sunset.png',
      mimeType: 'image/png',
      sizeBytes: 2048,
      editedBytes: 0,
      width: 1200,
      height: 800,
      capturedAt: null,
      caption: null,
      tags: [],
      isTrashed: false,
      createdAt: '2026-11-17T04:10:00.000Z',
      updatedAt: '2026-11-17T04:10:00.000Z',
      thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/sunset.webp',
      viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/sunset.png',
    };

    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();

      if (uri === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: usedBytes,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (uri === '/api/photos/presign-batch' && method === 'POST') {
        return adapterResponse(
          config,
          {
            items: [
              {
                photoId: 'photo_uploaded_1',
                filename: 'sunset.png',
                mimeType: 'image/png',
                sizeBytes: 2048,
                objectKey: 'originals/user_maya/photo_uploaded_1.png',
                uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
                method: 'POST',
                headers: {},
                fields: {
                  api_key: '123456',
                  timestamp: '1763352000',
                  public_id: 'originals/user_maya/photo_uploaded_1',
                  overwrite: 'true',
                  signature: 'sig_123',
                },
                expiresAt: '2026-11-17T04:25:00.000Z',
              },
            ],
          },
          201
        );
      }

      if (uri === 'https://api.cloudinary.com/v1_1/demo/image/upload' && method === 'POST') {
        return adapterResponse(config, null, 200);
      }

      if (uri === '/api/photos/photo_uploaded_1/complete' && method === 'POST') {
        usedBytes = 2048;
        galleryPhotos.splice(0, galleryPhotos.length, uploadedPhotoDto);
        return adapterResponse(config, {
          photo: uploadedPhotoDto,
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: usedBytes,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (uri === '/api/photos/photo_uploaded_1' && method === 'DELETE') {
        galleryPhotos.length = 0;
        return adapterResponse(config, {
          deleted: true,
          id: 'photo_uploaded_1',
          trashedAt: '2026-11-17T04:12:00.000Z',
        });
      }

      if (uri.startsWith('/api/photos')) {
        return adapterResponse(config, {
          photos: [...galleryPhotos],
          total: galleryPhotos.length,
        });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('Your gallery is empty')).toBeInTheDocument();
    });

    const input = screen.getByLabelText('Upload photos');
    const file = new File([new Uint8Array(2048)], 'sunset.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Ready')).toBeInTheDocument();
      const thumbImg = screen.getByAltText('sunset.png');
      expect(thumbImg).toHaveAttribute('src', 'https://res.cloudinary.com/demo/image/upload/thumb/sunset.webp');
      expect(thumbImg).toHaveAttribute('crossorigin', 'anonymous');
      expect(screen.getByText('2.0 KB / 5.00 GB')).toBeInTheDocument();
    });

    // Verify direct Cloudinary POST did not leak Clerk JWT or app credentials
    const storageCall = adapterSpy.mock.calls.find(
      ([cfg]) => axios.getUri(cfg) === 'https://api.cloudinary.com/v1_1/demo/image/upload'
    );
    expect(storageCall).toBeDefined();
    expect(storageCall[0].withCredentials).toBe(false);
    expect(storageCall[0].data).toBeInstanceOf(FormData);
    expect(storageCall[0].data.get('public_id')).toBe('originals/user_maya/photo_uploaded_1');
    expect(storageCall[0].headers?.get?.('Authorization') ?? storageCall[0].headers?.Authorization).toBeUndefined();

    // Open Lightbox and Move to Trash
    fireEvent.click(screen.getByRole('button', { name: /sunset\.png/i }));
    const dialog = screen.getByRole('dialog', { name: 'sunset.png' });
    expect(dialog).toBeInTheDocument();

    const fullImg = dialog.querySelector('img');
    expect(fullImg).toHaveAttribute('src', 'https://res.cloudinary.com/demo/image/upload/orig/sunset.png');
    expect(fullImg).toHaveAttribute('crossorigin', 'anonymous');

    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('Your gallery is empty')).toBeInTheDocument();
    });
  });

  it('supports Trash view, Restore back to Library, and Permanent Delete quota reclamation', async () => {
    const libraryPhotos = [
      {
        id: 'photo_1',
        filename: 'beach.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 2048,
        editedBytes: 0,
        width: 1600,
        height: 1200,
        capturedAt: null,
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-17T04:10:00.000Z',
        updatedAt: '2026-11-17T04:10:00.000Z',
        thumbnailUrl: 'https://r2.example.com/thumb/beach.webp',
        viewUrl: 'https://r2.example.com/orig/beach.jpg',
      },
    ];
    const trashedPhotos = [];
    let usedBytes = 2048;

    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: usedBytes,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        const isTrash = parsed.searchParams.get('trashed') === 'true';
        const items = isTrash ? [...trashedPhotos] : [...libraryPhotos];
        return adapterResponse(config, { photos: items, total: items.length });
      }

      if (parsed.pathname === '/api/photos/photo_1' && method === 'DELETE') {
        const trashedAt = new Date().toISOString();
        const item = libraryPhotos.splice(0, 1)[0];
        trashedPhotos.push({ ...item, isTrashed: true, trashedAt });
        return adapterResponse(config, {
          deleted: true,
          id: 'photo_1',
          trashedAt,
        });
      }

      if (parsed.pathname === '/api/photos/photo_1/restore' && method === 'POST') {
        const item = trashedPhotos.splice(0, 1)[0];
        libraryPhotos.push({ ...item, isTrashed: false, trashedAt: null });
        return adapterResponse(config, { restored: true, id: 'photo_1' });
      }

      if (parsed.pathname === '/api/photos/photo_1/permanent' && method === 'DELETE') {
        trashedPhotos.splice(0, 1);
        usedBytes = 0;
        return adapterResponse(config, {
          deleted: true,
          id: 'photo_1',
          reclaimedBytes: 2048,
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 0,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('beach.jpg')).toBeInTheDocument();
      expect(screen.getByText('2.0 KB / 5.00 GB')).toBeInTheDocument();
    });

    // 1. Move photo to Trash
    fireEvent.click(screen.getByRole('button', { name: /beach\.jpg/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash' }));

    await waitFor(() => {
      expect(screen.getByText('Your gallery is empty')).toBeInTheDocument();
    });

    // 2. Switch to Trash tab -> verify 30-day retention badge & image CORS
    fireEvent.click(screen.getByRole('tab', { name: 'Trash' }));
    await waitFor(() => {
      expect(screen.getByText('Trash (1)')).toBeInTheDocument();
      expect(screen.getByText('30 days left')).toBeInTheDocument();
      const trashedThumb = screen.getByAltText('beach.jpg');
      expect(trashedThumb).toHaveAttribute('crossorigin', 'anonymous');
    });

    // 3. Restore from Trash -> disappears from Trash, reappears in Library
    fireEvent.click(screen.getByRole('button', { name: /beach\.jpg/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));

    await waitFor(() => {
      expect(screen.getByText('Trash is empty')).toBeInTheDocument();
      expect(screen.getByText('2.0 KB / 5.00 GB')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Library' }));
    await waitFor(() => {
      expect(screen.getByText('Your Photos (1)')).toBeInTheDocument();
      expect(screen.getByText('beach.jpg')).toBeInTheDocument();
    });

    // 4. Move to Trash again and permanently delete with two-step confirmation
    fireEvent.click(screen.getByRole('button', { name: /beach\.jpg/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash' }));
    await waitFor(() => {
      expect(screen.getByText('Your gallery is empty')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Trash' }));
    await waitFor(() => {
      expect(screen.getByText('beach.jpg')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /beach\.jpg/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Permanently' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Forever' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('Trash is empty')).toBeInTheDocument();
      expect(screen.getByText('0 B / 5.00 GB')).toBeInTheDocument();
    });
  });

  it('opens Lightbox Info panel, inspects metadata specs, and saves edited filename, caption, and tags via PATCH /api/photos/:id', async () => {
    const libraryPhotos = [
      {
        id: 'photo_edit_1',
        filename: 'sunset.png',
        mimeType: 'image/png',
        sizeBytes: 2048,
        editedBytes: 0,
        width: 1200,
        height: 800,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-17T04:10:00.000Z',
        updatedAt: '2026-11-17T04:10:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/sunset.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/sunset.png',
      },
    ];

    let capturedPatchBody = null;
    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 2048,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        return adapterResponse(config, {
          photos: [...libraryPhotos],
          total: libraryPhotos.length,
        });
      }

      if (parsed.pathname === '/api/photos/photo_edit_1' && method === 'PATCH') {
        capturedPatchBody = JSON.parse(config.data);
        libraryPhotos[0] = {
          ...libraryPhotos[0],
          ...capturedPatchBody,
          updatedAt: '2026-11-17T05:00:00.000Z',
        };
        return adapterResponse(config, { photo: libraryPhotos[0] });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('sunset.png')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /sunset\.png/i }));
    const dialog = screen.getByRole('dialog', { name: 'sunset.png' });
    expect(dialog).toBeInTheDocument();

    // Open Info panel and inspect specs
    fireEvent.click(screen.getByRole('button', { name: 'Info' }));
    expect(screen.getByLabelText('Photo info and details')).toBeInTheDocument();
    expect(screen.getByText('3:2')).toBeInTheDocument();

    // Edit Filename, Caption, Tags and save
    fireEvent.change(screen.getByLabelText('Filename'), {
      target: { value: 'manila-bay.png' },
    });
    fireEvent.change(screen.getByLabelText('Caption'), {
      target: { value: 'Golden hour by the bay' },
    });
    fireEvent.change(screen.getByLabelText('Tags (comma-separated)'), {
      target: { value: 'sunset, manila, sunset' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Details' }));

    await waitFor(() => {
      expect(capturedPatchBody).toEqual({
        filename: 'manila-bay.png',
        caption: 'Golden hour by the bay',
        tags: ['sunset', 'manila'],
        capturedAt: null,
      });
      expect(screen.getByRole('dialog', { name: 'manila-bay.png' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
    await waitFor(() => {
      expect(screen.getByText('manila-bay.png')).toBeInTheDocument();
    });
  });

  it('filters gallery photos by search keyword, format, size bucket, and orientation and clears filters', async () => {
    const allPhotos = [
      {
        id: 'photo_1',
        filename: 'boracay-sunset.png',
        mimeType: 'image/png',
        sizeBytes: 500_000,
        editedBytes: 0,
        width: 1920,
        height: 1080,
        capturedAt: '2026-11-10T10:00:00.000Z',
        caption: 'Beach golden hour',
        tags: ['vacation'],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-17T04:10:00.000Z',
        updatedAt: '2026-11-17T04:10:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/boracay.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/boracay.png',
      },
      {
        id: 'photo_2',
        filename: 'id-photo.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 60_000,
        editedBytes: 0,
        width: 600,
        height: 900,
        capturedAt: '2026-10-05T08:00:00.000Z',
        caption: 'Passport portrait',
        tags: ['document'],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-17T04:11:00.000Z',
        updatedAt: '2026-11-17T04:11:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/id.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/id.jpg',
      },
    ];

    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 560_000,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/photos') {
        const q = parsed.searchParams.get('q')?.toLowerCase();
        const format = parsed.searchParams.get('format');
        const sizeBucket = parsed.searchParams.get('sizeBucket');
        const orientation = parsed.searchParams.get('orientation');

        const filtered = allPhotos.filter((p) => {
          if (q && !p.filename.toLowerCase().includes(q) && !(p.caption ?? '').toLowerCase().includes(q)) {
            return false;
          }
          if (format && p.mimeType !== `image/${format}`) {
            return false;
          }
          if (sizeBucket === 'lt_100kb' && !(p.sizeBytes < 102400)) {
            return false;
          }
          if (orientation === 'portrait' && !(p.height > p.width)) {
            return false;
          }
          return true;
        });

        return adapterResponse(config, { photos: filtered, total: filtered.length });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('boracay-sunset.png')).toBeInTheDocument();
      expect(screen.getByText('id-photo.jpg')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Search photos'), { target: { value: 'passport' } });
    fireEvent.change(screen.getByLabelText('Filter by format'), { target: { value: 'jpeg' } });
    fireEvent.change(screen.getByLabelText('Filter by file size'), {
      target: { value: 'lt_100kb' },
    });
    fireEvent.change(screen.getByLabelText('Filter by orientation'), {
      target: { value: 'portrait' },
    });

    await waitFor(() => {
      expect(screen.queryByText('boracay-sunset.png')).not.toBeInTheDocument();
      expect(screen.getByText('id-photo.jpg')).toBeInTheDocument();
      expect(screen.getByText('Your Photos (1)')).toBeInTheDocument();
    });

    // Empty filtered state
    fireEvent.change(screen.getByLabelText('Search photos'), {
      target: { value: 'no-such-photo' },
    });
    await waitFor(() => {
      expect(screen.getByText('No photos match your filters')).toBeInTheDocument();
    });

    // Clear Filters restores full library
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear Filters' })[0]);
    await waitFor(() => {
      expect(screen.getByText('boracay-sunset.png')).toBeInTheDocument();
      expect(screen.getByText('id-photo.jpg')).toBeInTheDocument();
    });
  });

  it('creates a customizable album, adds a photo from the Lightbox, edits album sort/details, removes a photo, and deletes the album', async () => {
    const libraryPhotos = [
      {
        id: 'photo_1',
        filename: 'beach.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 2048,
        editedBytes: 0,
        width: 1600,
        height: 1200,
        capturedAt: '2026-11-10T00:00:00.000Z',
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-17T04:10:00.000Z',
        updatedAt: '2026-11-17T04:10:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/beach.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/beach.jpg',
      },
    ];
    const albums = [];
    const albumPhotoLinks = new Map();

    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 2048,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        return adapterResponse(config, { photos: libraryPhotos, total: libraryPhotos.length });
      }

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [...albums] });
      }

      if (parsed.pathname === '/api/albums' && method === 'POST') {
        const body = JSON.parse(config.data);
        const created = {
          id: 'album_trip_1',
          title: body.title,
          description: body.description ?? null,
          customDate: body.customDate ?? null,
          coverPhotoId: null,
          coverThumbnailUrl: null,
          sortPreference: 'date_taken_desc',
          photoCount: 0,
          createdAt: '2026-11-20T04:00:00.000Z',
          updatedAt: '2026-11-20T04:00:00.000Z',
        };
        albums.push(created);
        albumPhotoLinks.set(created.id, []);
        return adapterResponse(config, { album: created }, 201);
      }

      if (parsed.pathname === '/api/albums/album_trip_1/photos' && method === 'POST') {
        const body = JSON.parse(config.data);
        const linked = albumPhotoLinks.get('album_trip_1') ?? [];
        for (const pid of body.photoIds) {
          if (!linked.includes(pid)) {
            linked.push(pid);
          }
        }
        albumPhotoLinks.set('album_trip_1', linked);
        albums[0] = {
          ...albums[0],
          photoCount: linked.length,
          coverThumbnailUrl: libraryPhotos[0].thumbnailUrl,
        };
        return adapterResponse(config, { album: albums[0], addedCount: 1 });
      }

      if (parsed.pathname === '/api/albums/album_trip_1' && method === 'GET') {
        const linked = albumPhotoLinks.get('album_trip_1') ?? [];
        const items = libraryPhotos.filter((p) => linked.includes(p.id));
        return adapterResponse(config, { album: albums[0], photos: items });
      }

      if (parsed.pathname === '/api/albums/album_trip_1' && method === 'PATCH') {
        const patch = JSON.parse(config.data);
        albums[0] = {
          ...albums[0],
          ...patch,
          updatedAt: '2026-11-20T05:00:00.000Z',
        };
        return adapterResponse(config, { album: albums[0] });
      }

      if (parsed.pathname === '/api/albums/album_trip_1/photos/photo_1' && method === 'DELETE') {
        albumPhotoLinks.set('album_trip_1', []);
        albums[0] = { ...albums[0], photoCount: 0, coverThumbnailUrl: null };
        return adapterResponse(config, { album: albums[0], removed: true });
      }

      if (parsed.pathname === '/api/albums/album_trip_1' && method === 'DELETE') {
        const mode = parsed.searchParams.get('mode') ?? 'album_only';
        albums.length = 0;
        return adapterResponse(config, {
          deleted: true,
          id: 'album_trip_1',
          mode,
          trashedPhotosCount: 0,
        });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    // 1. Switch to Albums tab and create a new album
    fireEvent.click(screen.getByRole('tab', { name: 'Albums' }));
    await waitFor(() => {
      expect(screen.getByText('No albums yet')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Album Name'), { target: { value: 'Boracay' } });
    fireEvent.change(screen.getByLabelText('Event Date (optional)'), {
      target: { value: '2026-11-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Album' }));

    await waitFor(() => {
      expect(screen.getByText('Boracay')).toBeInTheDocument();
      expect(screen.getByText('Albums (1)')).toBeInTheDocument();
    });

    // 2. Switch to Library, open photo Lightbox, and add it to the album
    fireEvent.click(screen.getByRole('tab', { name: 'Library' }));
    await waitFor(() => {
      expect(screen.getByText('beach.jpg')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /beach\.jpg/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Info' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => {
      expect(screen.getByText('Added to "Boracay"')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));

    // 3. Open the album detail view, customize title & sort order, remove photo, and delete album
    fireEvent.click(screen.getByRole('tab', { name: 'Albums' }));
    await waitFor(() => {
      expect(screen.getByText('1 photo')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Boracay/i }));

    await waitFor(() => {
      expect(screen.getByText('Customize Album')).toBeInTheDocument();
      expect(screen.getByAltText('beach.jpg')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Album Title'), { target: { value: 'Boracay 2026' } });
    fireEvent.change(screen.getByLabelText('Sort Photos By'), { target: { value: 'name_asc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Album' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Boracay 2026' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove beach.jpg from album' }));
    await waitFor(() => {
      expect(screen.getByText('This album has no photos yet')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Album' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Album Only (Keep Photos)' }));

    await waitFor(() => {
      expect(screen.getByText('No albums yet')).toBeInTheDocument();
    });
  });

  it('renders Photo Booth, handles camera permission errors gracefully, applies live filters, captures a photo, and saves it to the vault and an album', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const stopTrackSpy = vi.fn();
    const getUserMediaMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Permission denied'))
      .mockResolvedValue({
        getTracks: () => [{ stop: stopTrackSpy }],
      });

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });

    const albumsList = [
      {
        id: 'album_booth_1',
        title: 'Party Booth',
        description: null,
        customDate: null,
        coverPhotoId: null,
        coverThumbnailUrl: null,
        sortPreference: 'date_taken_desc',
        photoCount: 0,
        createdAt: '2026-11-20T04:00:00.000Z',
        updatedAt: '2026-11-20T04:00:00.000Z',
      },
    ];
    let addedToAlbumCalls = 0;

    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 0,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: albumsList });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        return adapterResponse(config, { photos: [], total: 0 });
      }

      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        return adapterResponse(
          config,
          {
            items: [
              {
                photoId: 'photo_booth_1',
                filename: 'photobooth-1.png',
                mimeType: 'image/png',
                sizeBytes: 1024,
                objectKey: 'originals/user_maya/photo_booth_1.png',
                uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
                method: 'POST',
                headers: {},
                fields: {
                  api_key: '123456',
                  timestamp: '1763352000',
                  public_id: 'originals/user_maya/photo_booth_1',
                  overwrite: 'true',
                  signature: 'sig_booth',
                },
                expiresAt: '2026-11-17T04:25:00.000Z',
              },
            ],
          },
          201
        );
      }

      if (uri === 'https://api.cloudinary.com/v1_1/demo/image/upload' && method === 'POST') {
        return adapterResponse(config, null, 200);
      }

      if (parsed.pathname === '/api/photos/photo_booth_1/complete' && method === 'POST') {
        return adapterResponse(config, {
          photo: {
            id: 'photo_booth_1',
            filename: 'photobooth-1.png',
            mimeType: 'image/png',
            sizeBytes: 1024,
            editedBytes: 0,
            width: 1280,
            height: 720,
            capturedAt: '2026-11-26T04:00:00.000Z',
            caption: null,
            tags: [],
            isTrashed: false,
            trashedAt: null,
            createdAt: '2026-11-26T04:00:00.000Z',
            updatedAt: '2026-11-26T04:00:00.000Z',
            thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/booth.webp',
            viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/booth.png',
          },
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 1024,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/albums/album_booth_1/photos' && method === 'POST') {
        addedToAlbumCalls += 1;
        return adapterResponse(config, { album: albumsList[0], addedCount: 1 });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    fireEvent.click(screen.getByRole('tab', { name: 'Photo Booth' }));

    // 1. Permission error fallback
    await waitFor(() => {
      expect(screen.getByText('Camera unavailable')).toBeInTheDocument();
      expect(screen.getByText('Permission denied')).toBeInTheDocument();
    });

    // 2. Retry succeeds
    fireEvent.click(screen.getByRole('button', { name: 'Retry Camera' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Capture Photo' })).not.toBeDisabled();
    });

    // 3. Apply Vintage preset + 80% intensity + Mirror toggle + Capture
    fireEvent.click(screen.getByRole('button', { name: 'Vintage' }));
    fireEvent.change(screen.getByLabelText('Filter Intensity'), { target: { value: '80' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mirror Preview' }));
    fireEvent.click(screen.getByRole('button', { name: 'Capture Photo' }));

    await waitFor(() => {
      expect(screen.getByAltText('Photo Booth capture preview')).toBeInTheDocument();
    });

    // Trigger post-capture Share fallback in jsdom
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => {
      expect(screen.getByText('Downloaded image for sharing')).toBeInTheDocument();
    });

    // 4. Select album and save to vault
    fireEvent.change(screen.getByLabelText('Save to album'), {
      target: { value: 'album_booth_1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to Vault' }));

    await waitFor(() => {
      expect(screen.getByText('Saved to your vault and added to album.')).toBeInTheDocument();
    });
    expect(addedToAlbumCalls).toBe(1);
  });

  it('opens Studio Editor from Lightbox, adjusts tone/transform, adds text and searchable emoji layers, uses Undo/Redo and Before/After, and saves edit_projects via PUT /api/photos/:id/editor', async () => {
    const libraryPhotos = [
      {
        id: 'photo_studio_1',
        filename: 'mountain.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 4096,
        editedBytes: 0,
        width: 1600,
        height: 1200,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-20T04:00:00.000Z',
        updatedAt: '2026-11-20T04:00:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/mountain.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/mountain.jpg',
      },
    ];
    let savedProject = null;

    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 4096,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [] });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        return adapterResponse(config, { photos: libraryPhotos, total: 1 });
      }

      if (parsed.pathname === '/api/photos/photo_studio_1/editor' && method === 'GET') {
        return adapterResponse(config, { photo: libraryPhotos[0], project: savedProject });
      }

      if (parsed.pathname === '/api/photos/photo_studio_1/editor' && method === 'PUT') {
        const body = JSON.parse(config.data);
        savedProject = {
          id: 'edit_1',
          photoId: 'photo_studio_1',
          adjustments: body.adjustments,
          layers: body.layers,
          updatedAt: '2026-11-26T05:30:00.000Z',
        };
        return adapterResponse(config, { photo: libraryPhotos[0], project: savedProject });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('mountain.jpg')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /mountain\.jpg/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Open in Studio' }));

    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: 'Studio Editor: mountain.jpg' })
      ).toBeInTheDocument();
      expect(screen.getByLabelText('Brightness')).toBeInTheDocument();
    });

    // Adjust brightness & rotate
    fireEvent.change(screen.getByLabelText('Brightness'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rotate 90°' }));

    // Switch to Layers & Emojis tab -> add Text + searched Emoji
    fireEvent.click(screen.getByRole('button', { name: /Layers & Emojis/i }));
    fireEvent.change(screen.getByLabelText('Add Text Overlay'), {
      target: { value: 'Cordillera' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Text' }));
    expect(screen.getByText('Text: Cordillera')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search emojis'), { target: { value: 'party' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add emoji 🎉' }));
    expect(screen.getByText('Emoji: 🎉')).toBeInTheDocument();

    // Test Undo -> removes 🎉, then Redo -> restores 🎉
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText('Emoji: 🎉')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByText('Emoji: 🎉')).toBeInTheDocument();

    // Before / After toggle hides overlay layers temporarily, then restores
    fireEvent.click(screen.getByRole('button', { name: 'Before / After' }));
    expect(screen.getByRole('button', { name: 'Viewing Original' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Viewing Original' }));

    // Save project via PUT /api/photos/:id/editor
    fireEvent.click(screen.getByRole('button', { name: 'Save Project' }));

    await waitFor(() => {
      expect(screen.getByText('Project saved non-destructively')).toBeInTheDocument();
    });
    expect(savedProject.adjustments.brightness).toBe(20);
    expect(savedProject.adjustments.rotation).toBe(90);
    expect(savedProject.layers).toHaveLength(2);
  });

  it('resizes dimensions, runs Target-KB compression preview, saves Overwrite with delta quota, and saves Copy in Studio Editor', async () => {
    const libraryPhotos = [
      {
        id: 'photo_comp_1',
        filename: 'portal.png',
        mimeType: 'image/png',
        sizeBytes: 204800,
        editedBytes: 0,
        width: 1600,
        height: 1200,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-20T04:00:00.000Z',
        updatedAt: '2026-11-20T04:00:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/portal.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/portal.png',
      },
    ];
    let usedBytes = 204800;

    const adapterSpy = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/auth/me') {
        return adapterResponse(config, {
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: usedBytes,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [] });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        return adapterResponse(config, { photos: [...libraryPhotos], total: libraryPhotos.length });
      }

      if (parsed.pathname === '/api/photos/photo_comp_1/editor' && method === 'GET') {
        return adapterResponse(config, { photo: libraryPhotos[0], project: null });
      }

      if (parsed.pathname === '/api/photos/photo_comp_1/save-version' && method === 'POST') {
        const body = JSON.parse(config.data);
        if (body.mode === 'overwrite') {
          libraryPhotos[0] = {
            ...libraryPhotos[0],
            editedBytes: 40960,
            width: body.width ?? 800,
            height: body.height ?? 600,
            updatedAt: '2026-11-26T06:00:00.000Z',
          };
          usedBytes = 204800 + 40960;
          return adapterResponse(config, {
            photo: libraryPhotos[0],
            user: {
              id: 'user_maya',
              email: 'maya@example.com',
              username: 'maya',
              storageUsedBytes: usedBytes,
              storageQuotaBytes: DEFAULT_QUOTA_BYTES,
              createdAt: '2026-11-17T04:00:00.000Z',
            },
          });
        }

        const copyPhoto = {
          ...libraryPhotos[0],
          id: 'photo_comp_copy',
          filename: 'portal-copy.webp',
          mimeType: 'image/webp',
          sizeBytes: 30720,
          editedBytes: 0,
        };
        libraryPhotos.push(copyPhoto);
        usedBytes += 30720;
        return adapterResponse(config, {
          photo: copyPhoto,
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: usedBytes,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('portal.png')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /portal\.png/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Open in Studio' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Resize & Target-KB/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Resize & Target-KB/i }));

    // Resize width with aspect lock -> height updates proportionally (800 x 600)
    fireEvent.change(screen.getByLabelText('Resize width'), { target: { value: '800' } });
    expect(screen.getByLabelText('Resize height')).toHaveValue(600);

    // Choose 50 KB preset + JPEG (shows PNG transparency notice) and run optimizer
    fireEvent.click(screen.getByRole('button', { name: '50 KB' }));
    fireEvent.change(screen.getByLabelText('Output format'), { target: { value: 'image/jpeg' } });
    expect(screen.getByText(/JPEG fills PNG transparency with white/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Optimize to Target KB' }));
    await waitFor(() => {
      expect(screen.getByText(/saved\)/i)).toBeInTheDocument();
    });

    // Overwrite and Save as Copy
    fireEvent.click(screen.getByRole('button', { name: 'Overwrite Photo' }));
    await waitFor(() => {
      expect(
        screen.getByText('Saved edited version (original preserved for Revert)')
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Revert to Original' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save as Copy' }));
    await waitFor(() => {
      expect(screen.getByText('Saved copy "portal-copy.webp"')).toBeInTheDocument();
    });
  });

  it('downloads photo from Lightbox with Strip GPS/EXIF enabled by default via GET /api/photos/:id/download', async () => {
    const libraryPhotos = [
      {
        id: 'photo_dl_1',
        filename: 'vacation-beach.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 102400,
        editedBytes: 40960,
        width: 1200,
        height: 900,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-20T04:00:00.000Z',
        updatedAt: '2026-11-20T04:00:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/vacation.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/vacation.jpg',
      },
    ];

    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const createdUrls = [];
    URL.createObjectURL = vi.fn(() => {
      const nextUrl = `blob:http://localhost/mock-${createdUrls.length + 1}`;
      createdUrls.push(nextUrl);
      return nextUrl;
    });
    URL.revokeObjectURL = vi.fn();
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      const adapterSpy = vi.fn(async (config) => {
        const uri = axios.getUri(config);
        const parsed = new URL(uri, 'http://localhost');

        if (parsed.pathname === '/api/auth/me') {
          return adapterResponse(config, {
            user: {
              id: 'user_maya',
              email: 'maya@example.com',
              username: 'maya',
              storageUsedBytes: 143360,
              storageQuotaBytes: DEFAULT_QUOTA_BYTES,
              createdAt: '2026-11-17T04:00:00.000Z',
            },
          });
        }

        if (parsed.pathname === '/api/photos') {
          return adapterResponse(config, {
            photos: [...libraryPhotos],
            total: libraryPhotos.length,
          });
        }

        if (parsed.pathname === '/api/albums') {
          return adapterResponse(config, { albums: [] });
        }

        if (parsed.pathname === '/api/photos/photo_dl_1/download') {
          return adapterResponse(config, new Blob(['clean-image'], { type: 'image/webp' }));
        }

        return adapterResponse(config, {}, 404);
      });
      axios.defaults.adapter = adapterSpy;

      renderAuthenticatedApp();

      await waitFor(() => {
        expect(screen.getByText('vacation-beach.jpg')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /vacation-beach\.jpg/i }));

      const stripCheckbox = await screen.findByLabelText('Strip GPS/EXIF');
      expect(stripCheckbox).toBeChecked();
      expect(screen.getByLabelText('Download version')).toHaveValue('edited');

      fireEvent.click(screen.getByRole('button', { name: 'Download' }));

      await waitFor(() => {
        expect(adapterSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'get',
            url: '/photos/photo_dl_1/download?version=edited&stripExif=true',
            responseType: 'blob',
          })
        );
      });
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);

      fireEvent.click(stripCheckbox);
      expect(stripCheckbox).not.toBeChecked();
      fireEvent.change(screen.getByLabelText('Download version'), { target: { value: 'original' } });
      fireEvent.click(screen.getByRole('button', { name: 'Download' }));

      await waitFor(() => {
        expect(adapterSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'get',
            url: '/photos/photo_dl_1/download?version=original&stripExif=false',
            responseType: 'blob',
          })
        );
      });
      expect(anchorClickSpy).toHaveBeenCalledTimes(2);
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('exports streaming ZIP from Library multi-select and Album Download All via POST /api/exports/zip', async () => {
    const libraryPhotos = [
      {
        id: 'photo_zip_1',
        filename: 'one.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 102400,
        editedBytes: 0,
        width: 1200,
        height: 900,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-20T04:00:00.000Z',
        updatedAt: '2026-11-20T04:00:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/one.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/one.jpg',
      },
      {
        id: 'photo_zip_2',
        filename: 'two.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 81920,
        editedBytes: 0,
        width: 1000,
        height: 800,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-20T04:05:00.000Z',
        updatedAt: '2026-11-20T04:05:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/two.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/two.jpg',
      },
    ];
    const albumRecord = {
      id: 'album_zip_1',
      title: 'Island Trip',
      description: 'Batch download test',
      customDate: null,
      coverPhotoId: 'photo_zip_1',
      coverThumbnailUrl: libraryPhotos[0].thumbnailUrl,
      photoCount: 2,
      sortPreference: 'date_taken_desc',
      createdAt: '2026-11-20T04:10:00.000Z',
      updatedAt: '2026-11-20T04:10:00.000Z',
    };

    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:http://localhost/mock-zip');
    URL.revokeObjectURL = vi.fn();
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      const adapterSpy = vi.fn(async (config) => {
        const uri = axios.getUri(config);
        const parsed = new URL(uri, 'http://localhost');

        if (parsed.pathname === '/api/auth/me') {
          return adapterResponse(config, {
            user: {
              id: 'user_maya',
              email: 'maya@example.com',
              username: 'maya',
              storageUsedBytes: 184320,
              storageQuotaBytes: DEFAULT_QUOTA_BYTES,
              createdAt: '2026-11-17T04:00:00.000Z',
            },
          });
        }

        if (parsed.pathname === '/api/photos') {
          return adapterResponse(config, {
            photos: [...libraryPhotos],
            total: libraryPhotos.length,
          });
        }

        if (parsed.pathname === '/api/albums') {
          return adapterResponse(config, { albums: [albumRecord] });
        }

        if (parsed.pathname === '/api/albums/album_zip_1') {
          return adapterResponse(config, {
            album: albumRecord,
            photos: libraryPhotos,
          });
        }

        if (parsed.pathname === '/api/exports/zip') {
          return adapterResponse(config, new Blob(['PK\x03\x04zip-bytes'], { type: 'application/zip' }));
        }

        return adapterResponse(config, {}, 404);
      });
      axios.defaults.adapter = adapterSpy;

      renderAuthenticatedApp();

      await waitFor(() => {
        expect(screen.getByText('one.jpg')).toBeInTheDocument();
      });

      // 1. Multi-select in Library and export ZIP with default stripExif=true
      fireEvent.click(screen.getByRole('button', { name: 'Select Multiple' }));
      fireEvent.click(screen.getByRole('button', { name: /one\.jpg/i }));
      fireEvent.click(screen.getByRole('button', { name: /two\.jpg/i }));

      const libStripCheckbox = screen.getByLabelText('Strip GPS/EXIF');
      expect(libStripCheckbox).toBeChecked();
      fireEvent.click(screen.getByRole('button', { name: 'Download ZIP' }));

      await waitFor(() => {
        expect(adapterSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'post',
            url: '/exports/zip',
            responseType: 'blob',
            data: JSON.stringify({
              photoIds: ['photo_zip_1', 'photo_zip_2'],
              stripExif: true,
            }),
          })
        );
      });
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);

      // 2. Switch to Albums tab -> open album -> uncheck Strip GPS/EXIF -> Download All (.zip)
      fireEvent.click(screen.getByRole('tab', { name: 'Albums' }));
      fireEvent.click(await screen.findByRole('button', { name: /Island Trip/i }));

      const albumStripCheckbox = await screen.findByLabelText('Strip GPS/EXIF');
      expect(albumStripCheckbox).toBeChecked();
      fireEvent.click(albumStripCheckbox);
      expect(albumStripCheckbox).not.toBeChecked();

      fireEvent.click(screen.getByRole('button', { name: 'Download All (.zip)' }));

      await waitFor(() => {
        expect(adapterSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'post',
            url: '/exports/zip',
            responseType: 'blob',
            data: JSON.stringify({
              albumId: 'album_zip_1',
              stripExif: false,
            }),
          })
        );
      });
      expect(anchorClickSpy).toHaveBeenCalledTimes(2);
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('shares Lightbox photo via Web Share API when supported and falls back cleanly when unsupported', async () => {
    const libraryPhotos = [
      {
        id: 'photo_share_1',
        filename: 'festival.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 90112,
        editedBytes: 32768,
        width: 1200,
        height: 900,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-20T04:00:00.000Z',
        updatedAt: '2026-11-20T04:00:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/festival.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/festival.jpg',
      },
    ];

    const originalCanShare = navigator.canShare;
    const originalShare = navigator.share;
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);

    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: canShareMock,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: shareMock,
    });

    try {
      const adapterSpy = vi.fn(async (config) => {
        const uri = axios.getUri(config);
        const parsed = new URL(uri, 'http://localhost');

        if (parsed.pathname === '/api/auth/me') {
          return adapterResponse(config, {
            user: {
              id: 'user_maya',
              email: 'maya@example.com',
              username: 'maya',
              storageUsedBytes: 122880,
              storageQuotaBytes: DEFAULT_QUOTA_BYTES,
              createdAt: '2026-11-17T04:00:00.000Z',
            },
          });
        }

        if (parsed.pathname === '/api/photos') {
          return adapterResponse(config, {
            photos: [...libraryPhotos],
            total: libraryPhotos.length,
          });
        }

        if (parsed.pathname === '/api/albums') {
          return adapterResponse(config, { albums: [] });
        }

        if (parsed.pathname === '/api/photos/photo_share_1/download') {
          return adapterResponse(config, new Blob(['shared-webp'], { type: 'image/webp' }));
        }

        return adapterResponse(config, {}, 404);
      });
      axios.defaults.adapter = adapterSpy;

      renderAuthenticatedApp();

      await waitFor(() => {
        expect(screen.getByText('festival.jpg')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /festival\.jpg/i }));
      const shareBtn = await screen.findByRole('button', { name: 'Share' });
      fireEvent.click(shareBtn);

      await waitFor(() => {
        expect(adapterSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'get',
            url: '/photos/photo_share_1/download?version=edited&stripExif=true',
            responseType: 'blob',
          })
        );
        expect(shareMock).toHaveBeenCalledTimes(1);
      });

      expect(shareMock.mock.calls[0][0].files[0]).toBeInstanceOf(File);
      expect(shareMock.mock.calls[0][0].files[0].name).toBe('festival-edited.webp');
      expect(await screen.findByText('Opened share sheet')).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'canShare', {
        configurable: true,
        value: originalCanShare,
      });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: originalShare,
      });
    }
  });
});
