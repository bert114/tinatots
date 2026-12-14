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

    fireEvent.click(screen.getByRole('button', { name: 'Upload Photos' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'Upload Photos' }));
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
      expect(screen.getByText('1 photo')).toBeInTheDocument();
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
      expect(screen.getByText('1 photo')).toBeInTheDocument();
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

    // Reject tags over 32 characters and whitespace-only filenames before submitting
    fireEvent.change(screen.getByLabelText('Tags (comma-separated)'), {
      target: { value: 'a'.repeat(33) },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('32 characters or fewer');
    expect(screen.getByRole('button', { name: 'Save Details' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Filename'), { target: { value: '   ' } });
    expect(screen.getByText('Enter a filename before saving.')).toBeInTheDocument();

    // Edit Filename, Caption, Tags and save (untouched capturedAt must NOT be sent)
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

    fireEvent.click(screen.getByRole('button', { name: /Search & Filter/i }));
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
      expect(screen.getByText('1 photo')).toBeInTheDocument();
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

    fireEvent.change(screen.getByLabelText('Album Title'), { target: { value: 'Boracay' } });
    fireEvent.change(screen.getByLabelText('Event Date (optional)'), {
      target: { value: '2026-11-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Album' }));

    await waitFor(() => {
      expect(screen.getByText('Boracay')).toBeInTheDocument();
      expect(screen.getByText('1 album')).toBeInTheDocument();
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
      expect(screen.getByRole('button', { name: 'Album menu' })).toBeInTheDocument();
      expect(screen.getByAltText('beach.jpg')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Album menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit Details' }));
    fireEvent.change(screen.getByLabelText('Album Title'), { target: { value: 'Boracay 2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Album' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Boracay 2026' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Sort photos by'), { target: { value: 'name_asc' } });
    await waitFor(() => {
      expect(screen.getByText('Sorted photos by Name A–Z.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Photo actions for beach.jpg' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from Album' }));
    await waitFor(() => {
      expect(screen.getByText('This album has no photos yet')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Album menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete Album' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Album Only (Keep Photos)' }));

    await waitFor(() => {
      expect(screen.getByText('No albums yet')).toBeInTheDocument();
    });
  });

  it('renders Photo Booth, handles camera permission errors gracefully, pauses camera during review, saves JPEG to vault & album, and hands off 1-click to Studio Editor', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const canvasCtx = {
      filter: '',
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(canvasCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => {
      cb(new Blob(['captured-jpeg-bytes'], { type: type || 'image/jpeg' }));
    });
    const videoWidthSpy = vi
      .spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get')
      .mockReturnValue(1280);
    const videoHeightSpy = vi
      .spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get')
      .mockReturnValue(720);

    const stopTrackSpy = vi.fn();
    const mockBoothTrack = { enabled: true, readyState: 'live', stop: stopTrackSpy };
    const getUserMediaMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Permission denied'))
      .mockResolvedValue({
        getTracks: () => [mockBoothTrack],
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
      {
        id: 'album_booth_2',
        title: 'Summer Friends',
        description: null,
        customDate: null,
        coverPhotoId: null,
        coverThumbnailUrl: null,
        sortPreference: 'date_taken_desc',
        photoCount: 0,
        createdAt: '2026-11-21T04:00:00.000Z',
        updatedAt: '2026-11-21T04:00:00.000Z',
      },
    ];
    let addedAlbumIds = [];
    let presignPayload = null;
    const completedPhotoDto = {
      id: 'photo_booth_1',
      filename: 'photobooth-1.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 19,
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
      viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/booth.jpg',
    };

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
        return adapterResponse(config, { photos: [completedPhotoDto], total: 1 });
      }

      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        presignPayload = JSON.parse(config.data);
        return adapterResponse(
          config,
          {
            items: [
              {
                photoId: 'photo_booth_1',
                filename: presignPayload.files[0].filename,
                mimeType: presignPayload.files[0].mimeType,
                sizeBytes: presignPayload.files[0].sizeBytes,
                objectKey: 'originals/user_maya/photo_booth_1.jpg',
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
          photo: completedPhotoDto,
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 19,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/photos/photo_booth_1/editor' && method === 'GET') {
        return adapterResponse(config, { photo: completedPhotoDto, project: null });
      }

      if (parsed.pathname.startsWith('/api/albums/') && parsed.pathname.endsWith('/photos') && method === 'POST') {
        const albumId = parsed.pathname.split('/')[3];
        addedAlbumIds.push(albumId);
        const album = albumsList.find((item) => item.id === albumId) ?? albumsList[0];
        return adapterResponse(config, { album, addedCount: 1 });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    try {
      renderAuthenticatedApp();

      fireEvent.click(screen.getByRole('tab', { name: 'Photo Booth' }));

      // 0. Guided pre-capture setup appears first with camera still off until setup completes
      expect(screen.getByRole('heading', { name: 'Pick a booth mode' })).toBeInTheDocument();
      expect(screen.queryByText('Camera permission blocked')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Classic Booth/i }));
      fireEvent.click(screen.getByRole('button', { name: 'Choose timer' }));
      expect(screen.getByRole('heading', { name: 'Timer & ready' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Off' }));
      fireEvent.click(screen.getByRole('button', { name: 'Open Camera' }));

      // 1. Permission error fallback shows plain-language unblock instructions + transparent Leave Booth fallback
      await waitFor(() => {
        expect(screen.getByText('Camera permission blocked')).toBeInTheDocument();
        expect(
          screen.getByText(/Open your browser address bar settings.*Safari "aA".*allow camera access/i)
        ).toBeInTheDocument();
        expect(
          screen.getByRole('button', { name: 'Leave Booth & Upload Photo' })
        ).toBeInTheDocument();
      });

      // 2. Retry succeeds
      fireEvent.click(screen.getByRole('button', { name: 'Retry Camera' }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Capture Photo' })).not.toBeDisabled();
      });
      expect(
        screen.getByText('Camera stays on your device. Downloads strip GPS.')
      ).toBeInTheDocument();

      // 3. Apply Vintage preset + 80% intensity via Filters overlay drawer + Mirror toggle + Capture
      fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
      fireEvent.click(screen.getByRole('button', { name: 'Vintage' }));
      fireEvent.change(screen.getByLabelText('Filter Intensity'), { target: { value: '80' } });
      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
      fireEvent.click(screen.getByRole('button', { name: 'Mirror: On' }));
      fireEvent.click(screen.getByRole('button', { name: 'Capture Photo' }));

      await waitFor(() => {
        expect(screen.getByAltText('Photo Booth capture preview')).toBeInTheDocument();
      });

      // Camera stream paused warmly during unsaved review (released immediately on Save)
      expect(mockBoothTrack.enabled).toBe(false);
      expect(stopTrackSpy).not.toHaveBeenCalled();

      // Unsaved tab-switch guard blocks accidental exit and transfers focus to Stay in Photo Booth
      fireEvent.click(screen.getByRole('tab', { name: 'Library' }));
      expect(screen.getByText(/unsaved Photo Booth capture/i)).toBeInTheDocument();
      const stayInBoothBtn = screen.getByRole('button', { name: 'Stay in Photo Booth' });
      expect(document.activeElement).toBe(stayInBoothBtn);
      expect(screen.getByRole('tab', { name: 'Photo Booth' })).toHaveAttribute('aria-selected', 'true');
      fireEvent.click(stayInBoothBtn);
      expect(screen.queryByText(/unsaved Photo Booth capture/i)).not.toBeInTheDocument();
      expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Photo Booth' }));

      // Trigger post-capture Share fallback in jsdom
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
      await waitFor(() => {
        expect(screen.getByText('Downloaded image for sharing')).toBeInTheDocument();
      });

      // 4. Select album and save JPEG to library (primary CTA reflects selected album)
      fireEvent.click(screen.getByText('Album options'));
      fireEvent.change(screen.getByLabelText('Album'), {
        target: { value: 'album_booth_1' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Save to Library · Party Booth/i }));

      await waitFor(() => {
        expect(
          screen.getByText('Saved to your library and added to "Party Booth".')
        ).toBeInTheDocument();
      });
      expect(stopTrackSpy).toHaveBeenCalledTimes(1);
      expect(presignPayload.files[0].mimeType).toBe('image/jpeg');
      expect(presignPayload.files[0].filename).toMatch(/^photostudio-\d{4}-\d{2}-\d{2}-\d{4}\.jpg$/);
      expect(addedAlbumIds).toEqual(['album_booth_1']);

      // Active post-save next steps replace disabled Saved dead end and disabled filter wall
      expect(screen.queryByRole('button', { name: 'Saved' })).not.toBeInTheDocument();
      expect(screen.getByText('In Album')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Take Another' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'View in Library' })).toBeInTheDocument();
      fireEvent.click(screen.getByText('Photo filters', { selector: 'summary' }));
      expect(screen.getByRole('heading', { level: 2, name: 'Saved Filter' })).toBeInTheDocument();

      // Post-save album assignment to a second album works without re-uploading
      fireEvent.change(screen.getByLabelText('Album'), {
        target: { value: 'album_booth_2' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Add to Album' }));
      await waitFor(() => {
        expect(screen.getByText('Added to "Summer Friends".')).toBeInTheDocument();
      });
      expect(addedAlbumIds).toEqual(['album_booth_1', 'album_booth_2']);

      // 1-click Edit in Studio opens StudioEditorModal immediately without re-uploading
      fireEvent.click(screen.getByRole('button', { name: 'Edit in Studio' }));
      await waitFor(() => {
        expect(
          screen.getByRole('dialog', { name: 'Studio Editor: photobooth-1.jpg' })
        ).toBeInTheDocument();
      });
      const closeEditorBtn = await screen.findByRole('button', { name: 'Close Studio Editor' });
      fireEvent.click(closeEditorBtn);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      // View in Library switches cleanly without unsaved prompt
      fireEvent.click(screen.getByRole('button', { name: 'View in Library' }));
      expect(screen.getByRole('tab', { name: 'Library' })).toHaveAttribute('aria-selected', 'true');
    } finally {
      videoWidthSpy.mockRestore();
      videoHeightSpy.mockRestore();
    }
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
      .mockImplementation(() => { });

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

      const stripCheckbox = await screen.findByLabelText('Remove location (GPS) & camera info');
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
      .mockImplementation(() => { });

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
      fireEvent.click(screen.getByRole('button', { name: 'Select' }));
      fireEvent.click(screen.getByRole('button', { name: /one\.jpg/i }));
      fireEvent.click(screen.getByRole('button', { name: /two\.jpg/i }));

      const libStripCheckbox = screen.getByLabelText('Remove location (GPS) & camera info');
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

      // 2. Switch to Albums tab -> open album -> open Album menu -> uncheck Strip GPS/EXIF -> Download All (.zip)
      fireEvent.click(screen.getByRole('tab', { name: 'Albums' }));
      fireEvent.click(await screen.findByRole('button', { name: /Island Trip/i }));

      const albumMenuBtn = await screen.findByRole('button', { name: 'Album menu' });
      fireEvent.click(albumMenuBtn);
      const albumStripCheckbox = await screen.findByLabelText('Remove location (GPS) & camera info');
      expect(albumStripCheckbox).toBeChecked();
      fireEvent.click(albumStripCheckbox);
      expect(albumStripCheckbox).not.toBeChecked();

      fireEvent.click(screen.getByRole('menuitem', { name: 'Download All (.zip)' }));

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

  it('hardens Library errors (role=alert + Retry), Edited badge, Add-to-Album error, per-view filters, 25-photo cap notice, and dropzone drag depth', async () => {
    const libraryPhotos = Array.from({ length: 26 }, (_, idx) => ({
      id: `photo_cap_${idx + 1}`,
      filename: `batch-${idx + 1}.jpg`,
      mimeType: 'image/jpeg',
      sizeBytes: 64_000,
      editedBytes: idx === 0 ? 32_000 : 0,
      width: 1200,
      height: 900,
      capturedAt: null,
      caption: null,
      tags: [],
      isTrashed: false,
      trashedAt: null,
      createdAt: '2026-11-20T04:00:00.000Z',
      updatedAt: '2026-11-20T04:00:00.000Z',
      thumbnailUrl: `https://res.cloudinary.com/demo/image/upload/thumb/batch-${idx + 1}.webp`,
      viewUrl: `https://res.cloudinary.com/demo/image/upload/orig/batch-${idx + 1}.jpg`,
    }));
    const trashedPhotos = [
      {
        id: 'photo_trash_only',
        filename: 'trash-keep.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 12_000,
        editedBytes: 0,
        width: 800,
        height: 600,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: true,
        trashedAt: new Date().toISOString(),
        createdAt: '2026-11-19T04:00:00.000Z',
        updatedAt: '2026-11-19T04:00:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/trash-keep.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/trash-keep.jpg',
      },
    ];

    let failFirstLibraryList = true;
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
            storageUsedBytes: 1_664_000,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        const isTrash = parsed.searchParams.get('trashed') === 'true';
        if (!isTrash && failFirstLibraryList) {
          failFirstLibraryList = false;
          throw new axios.AxiosError('Temporary gallery outage', 'ERR_BAD_RESPONSE', config, null, {
            status: 500,
            statusText: 'Internal Server Error',
            headers: {},
            config,
            data: { error: { code: 'LIST_FAILED', message: 'Temporary gallery outage' } },
          });
        }
        const source = isTrash ? trashedPhotos : libraryPhotos;
        const format = parsed.searchParams.get('format');
        const items = format
          ? source.filter((p) => p.mimeType === `image/${format}`)
          : [...source];
        return adapterResponse(config, { photos: items, total: items.length });
      }

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, {
          albums: [
            {
              id: 'album_err_1',
              title: 'Family Trip',
              description: null,
              customDate: null,
              coverPhotoId: null,
              coverThumbnailUrl: null,
              sortPreference: 'date_taken_desc',
              photoCount: 0,
              createdAt: '2026-11-20T04:00:00.000Z',
              updatedAt: '2026-11-20T04:00:00.000Z',
            },
          ],
        });
      }

      if (parsed.pathname === '/api/albums/album_err_1/photos' && method === 'POST') {
        throw new axios.AxiosError('Album permission denied', 'ERR_BAD_REQUEST', config, null, {
          status: 403,
          statusText: 'Forbidden',
          headers: {},
          config,
          data: { error: { code: 'ALBUM_ADD_FAILED', message: 'Album permission denied' } },
        });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    // 1. PhotoGrid error state renders role="alert" with working Retry button
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong. Please try again.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    // 2. Loaded grid displays Edited badge on photo with editedBytes > 0
    await waitFor(() => {
      expect(screen.getByText('batch-1.jpg')).toBeInTheDocument();
      expect(screen.getByText('Edited')).toBeInTheDocument();
    });

    // 3. Add-to-Album error renders visibly in PhotoLightbox
    fireEvent.click(screen.getByRole('button', { name: /batch-1\.jpg/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Info' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Album permission denied')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));

    // 4. Selection limit (25 max) shows visible notice on 26th click
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    const selectionButtons = screen.getAllByRole('button', { name: /batch-\d+\.jpg/i });
    expect(selectionButtons).toHaveLength(26);
    for (const button of selectionButtons) fireEvent.click(button);
    expect(screen.getByText(/Selection limit reached \(25 photos per ZIP export\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    // 5. Filter state is scoped per view (Library filter does not bleed into Trash)
    fireEvent.click(screen.getByRole('button', { name: /Search & Filter/i }));
    fireEvent.change(screen.getByLabelText('Filter by format'), { target: { value: 'png' } });
    await waitFor(() => {
      expect(screen.getByText('No photos match your filters')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Trash' }));
    await waitFor(() => {
      expect(screen.getByText('trash-keep.jpg')).toBeInTheDocument();
      expect(screen.getByLabelText('Filter by format')).toHaveValue('');
    });

    // 6. UploadDropzone child drag-enter / drag-leave keeps drag state until outer leave
    fireEvent.click(screen.getByRole('tab', { name: 'Library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
    const dropzone = screen
      .getByText('Upload JPEG, PNG, WebP, or HEIC photos')
      .closest('div[class*="border-dashed"]');
    fireEvent.dragEnter(dropzone);
    expect(dropzone.className).toContain('bg-[#F3CC97]');
    fireEvent.dragEnter(dropzone);
    fireEvent.dragLeave(dropzone);
    expect(dropzone.className).toContain('bg-[#F3CC97]');
    fireEvent.dragLeave(dropzone);
    expect(dropzone.className).not.toContain('bg-[#F3CC97]');

    // 7. Escape dismisses the controlled shelf panel
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Upload photos panel' })).not.toBeInTheDocument();
  });

  it('supports empty-state Open Photo Booth CTA and full-viewport drag-and-drop upload overlay', async () => {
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
      if (uri.startsWith('/api/albums')) {
        return adapterResponse(config, { albums: [] });
      }
      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('Your gallery is empty')).toBeInTheDocument();
    });

    // Full-viewport file drag opens the drop overlay, and dropping opens Upload shelf & queues validation
    const droppedInvalid = new File(['bad'], 'notes.txt', { type: 'text/plain' });
    fireEvent.dragEnter(window, { dataTransfer: { types: ['Files'] } });
    expect(screen.getByRole('region', { name: 'Drop photos to upload' })).toBeInTheDocument();

    fireEvent.drop(screen.getByRole('region', { name: 'Drop photos to upload' }), {
      dataTransfer: { types: ['Files'], files: [droppedInvalid] },
    });

    expect(screen.queryByRole('region', { name: 'Drop photos to upload' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Upload photos panel' })).toBeInTheDocument();
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    // Empty-state Open Photo Booth CTA switches directly to Photo Booth
    fireEvent.click(screen.getByRole('button', { name: 'Open Photo Booth' }));
    expect(screen.getByRole('tab', { name: 'Photo Booth' })).toHaveAttribute('aria-selected', 'true');
  });

  it('supports WAI-ARIA tablist arrow keys, Select All (up to 25), batch Add to Album, and batch Move to Trash', async () => {
    const libraryPhotos = [
      {
        id: 'photo_batch_1',
        filename: 'alpha.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 50_000,
        editedBytes: 0,
        width: 1000,
        height: 800,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-20T04:00:00.000Z',
        updatedAt: '2026-11-20T04:00:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/alpha.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/alpha.jpg',
      },
      {
        id: 'photo_batch_2',
        filename: 'beta.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 70_000,
        editedBytes: 0,
        width: 1000,
        height: 800,
        capturedAt: null,
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-11-20T04:01:00.000Z',
        updatedAt: '2026-11-20T04:01:00.000Z',
        thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/beta.webp',
        viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/beta.jpg',
      },
    ];
    const albumRecord = {
      id: 'album_event_1',
      title: 'Graduation',
      description: null,
      customDate: null,
      coverPhotoId: null,
      coverThumbnailUrl: null,
      sortPreference: 'date_taken_desc',
      photoCount: 0,
      createdAt: '2026-11-20T04:00:00.000Z',
      updatedAt: '2026-11-20T04:00:00.000Z',
    };

    const trashedIds = new Set();
    let capturedAlbumAddBody = null;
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
            storageUsedBytes: 120_000,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        const isTrash = parsed.searchParams.get('trashed') === 'true';
        const items = libraryPhotos.filter((p) => (isTrash ? trashedIds.has(p.id) : !trashedIds.has(p.id)));
        return adapterResponse(config, { photos: items, total: items.length });
      }

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [albumRecord] });
      }

      if (parsed.pathname === '/api/albums/album_event_1/photos' && method === 'POST') {
        capturedAlbumAddBody = JSON.parse(config.data);
        albumRecord.photoCount = capturedAlbumAddBody.photoIds.length;
        return adapterResponse(config, {
          album: { ...albumRecord },
          addedCount: capturedAlbumAddBody.photoIds.length,
        });
      }

      if (parsed.pathname.startsWith('/api/photos/') && method === 'DELETE') {
        const photoId = parsed.pathname.split('/').pop();
        trashedIds.add(photoId);
        return adapterResponse(config, {
          deleted: true,
          id: photoId,
          trashedAt: new Date().toISOString(),
        });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('alpha.jpg')).toBeInTheDocument();
      expect(screen.getByText('beta.jpg')).toBeInTheDocument();
    });

    // 1. WAI-ARIA tablist arrow-key navigation + role="tabpanel" (no redundant tabIndex stop)
    const libraryTab = screen.getByRole('tab', { name: 'Library' });
    expect(libraryTab).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'tab-library');
    expect(screen.getByRole('tabpanel')).not.toHaveAttribute('tabindex');

    fireEvent.keyDown(libraryTab, { key: 'ArrowRight' });
    const albumsTab = screen.getByRole('tab', { name: 'Albums' });
    expect(albumsTab).toHaveAttribute('aria-selected', 'true');
    expect(albumsTab).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'tab-albums');

    fireEvent.keyDown(albumsTab, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Library' })).toHaveAttribute('aria-selected', 'true');

    // 2. Select All (up to 25) -> batch Add to Album -> batch Move to Trash
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('button', { name: /Select All \(up to 25\)/i }));
    expect(screen.getByText('2 / 25 selected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add to Album' }));
    await waitFor(() => {
      expect(capturedAlbumAddBody).toEqual({
        photoIds: ['photo_batch_1', 'photo_batch_2'],
      });
      expect(screen.getByText('Added 2 photos to "Graduation".')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash' }));
    await waitFor(() => {
      expect(screen.getByText('Moved 2 photos to Trash.')).toBeInTheDocument();
      expect(screen.getByText('Your gallery is empty')).toBeInTheDocument();
    });
  });

  it('clarifies MIME labels, QuotaBadge escalation, removable filter chips, Upload Retry Failed, and Lightbox Saved + unsaved guard', async () => {
    const libraryPhotos = [
      {
        id: 'photo_clarify_1',
        filename: 'mountain.heic',
        mimeType: 'image/heic',
        sizeBytes: 420_000,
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

    let failFirstUploadBinary = true;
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
            storageUsedBytes: Math.round(DEFAULT_QUOTA_BYTES * 0.96),
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (parsed.pathname === '/api/photos' && method === 'GET') {
        const format = parsed.searchParams.get('format');
        const items = format
          ? libraryPhotos.filter((p) => p.mimeType === `image/${format}`)
          : [...libraryPhotos];
        return adapterResponse(config, { photos: items, total: items.length });
      }

      if (parsed.pathname === '/api/albums' && method === 'GET') {
        return adapterResponse(config, { albums: [] });
      }

      if (parsed.pathname === '/api/photos/photo_clarify_1' && method === 'PATCH') {
        const patch = JSON.parse(config.data);
        libraryPhotos[0] = {
          ...libraryPhotos[0],
          ...patch,
          updatedAt: '2026-11-20T05:30:00.000Z',
        };
        return adapterResponse(config, { photo: libraryPhotos[0] });
      }

      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        return adapterResponse(
          config,
          {
            items: [
              {
                photoId: 'photo_retry_1',
                filename: 'retry-me.jpg',
                mimeType: 'image/jpeg',
                sizeBytes: 1024,
                objectKey: 'originals/user_maya/photo_retry_1.jpg',
                uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
                method: 'POST',
                headers: {},
                fields: { api_key: '123', timestamp: '1', public_id: 'p1', signature: 'sig' },
                expiresAt: '2026-11-20T05:00:00.000Z',
              },
            ],
          },
          201
        );
      }

      if (uri === 'https://api.cloudinary.com/v1_1/demo/image/upload' && method === 'POST') {
        if (failFirstUploadBinary) {
          failFirstUploadBinary = false;
          throw new axios.AxiosError('Temporary upload drop', 'ERR_NETWORK', config);
        }
        return adapterResponse(config, null, 200);
      }

      if (parsed.pathname === '/api/photos/photo_retry_1/complete' && method === 'POST') {
        return adapterResponse(config, {
          photo: {
            ...libraryPhotos[0],
            id: 'photo_retry_1',
            filename: 'retry-me.jpg',
            mimeType: 'image/jpeg',
          },
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: Math.round(DEFAULT_QUOTA_BYTES * 0.96),
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    renderAuthenticatedApp();

    // 1. QuotaBadge escalates at >=95%
    await waitFor(() => {
      expect(screen.getByText('mountain.heic')).toBeInTheDocument();
      expect(screen.getByText('Storage full')).toBeInTheDocument();
    });

    // 2. Bare dateMode change does NOT activate filter chips; format filter shows removable chip
    fireEvent.click(screen.getByRole('button', { name: /Search & Filter/i }));
    fireEvent.change(screen.getByLabelText('Date filter mode'), { target: { value: 'captured' } });
    expect(screen.queryByRole('region', { name: 'Active filters' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by format'), { target: { value: 'jpeg' } });
    const chip = await screen.findByRole('button', { name: 'Remove Format: JPEG filter' });
    fireEvent.click(chip);
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Active filters' })).not.toBeInTheDocument();
      expect(screen.getByText('mountain.heic')).toBeInTheDocument();
    });

    // 3. UploadDropzone Retry Failed recovers after a failed upload
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
    const fileInput = screen.getByLabelText('Upload photos');
    const retryFile = new File([new Uint8Array(1024)], 'retry-me.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [retryFile] } });

    const retryBtn = await screen.findByRole('button', { name: /Retry Failed \(1\)/i });
    fireEvent.click(retryBtn);
    expect(await screen.findByText('Ready')).toBeInTheDocument();

    // 4. Lightbox formats MIME as HEIC, guards unsaved edits, and displays inline Saved confirmation
    fireEvent.click(screen.getByRole('button', { name: /mountain\.heic/i }));
    expect(screen.getByText(/1600 × 1200 px .* HEIC/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Info' }));
    const saveBtn = screen.getByRole('button', { name: 'Save Details' });
    expect(saveBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Caption'), { target: { value: 'Draft caption' } });
    expect(saveBtn).not.toBeDisabled();

    // Unsaved changes guard blocks silent close on Escape/Close
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(screen.getByText(/You have unsaved detail changes/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep Editing' }));
    expect(screen.queryByText(/You have unsaved detail changes/i)).not.toBeInTheDocument();

    // Saving clears dirty state and shows inline Saved badge
    fireEvent.click(saveBtn);
    expect(await screen.findByText('Saved')).toBeInTheDocument();

    // Closing now succeeds without guard prompt
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens Search & Filter and Upload as a connected floating popover with exit animation, interruption recovery, and outside-click dismissal', async () => {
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
      if (uri.startsWith('/api/albums')) {
        return adapterResponse(config, { albums: [] });
      }
      return adapterResponse(config, {}, 404);
    });
    axios.defaults.adapter = adapterSpy;

    const { container } = renderAuthenticatedApp();

    await waitFor(() => {
      expect(screen.getByText('Your gallery is empty')).toBeInTheDocument();
    });

    const filterTrigger = screen.getByRole('button', { name: /Search & Filter/i });
    const uploadTrigger = screen.getByRole('button', { name: 'Upload' });

    // 1. Open Search & Filter as a tethered floating popover overlay
    fireEvent.click(filterTrigger);
    const popover = container.querySelector('#gallery-shelf-panel');
    expect(popover).not.toBeNull();
    expect(popover).toHaveClass('gallery-popover-layer');
    expect(popover).toHaveAttribute('data-state', 'open');
    expect(popover).toHaveAttribute('role', 'region');
    expect(popover.style.getPropertyValue('--popover-anchor-x')).not.toBe('');
    expect(popover.style.getPropertyValue('--popover-top')).not.toBe('');
    expect(popover.querySelector('.gallery-popover-notch')).not.toBeNull();
    expect(filterTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(uploadTrigger).toHaveAttribute('aria-expanded', 'false');

    // 2. Switch directly to Upload inside the same overlay without unmounting
    fireEvent.click(uploadTrigger);
    expect(container.querySelector('#gallery-shelf-panel')).toHaveAttribute('data-state', 'open');
    expect(screen.getByRole('heading', { name: 'Upload Photos' })).toBeInTheDocument();
    expect(filterTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(uploadTrigger).toHaveAttribute('aria-expanded', 'true');

    // 3. Outside pointerdown triggers closing animation and removes region role immediately
    fireEvent.pointerDown(document.body);
    const closingPopover = container.querySelector('#gallery-shelf-panel');
    expect(closingPopover).toHaveAttribute('data-state', 'closing');
    expect(closingPopover).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('region', { name: 'Upload photos panel' })).not.toBeInTheDocument();

    // 4. Interruption: clicking Upload mid-exit cancels unmount and restores open state
    fireEvent.click(uploadTrigger);
    expect(container.querySelector('#gallery-shelf-panel')).toHaveAttribute('data-state', 'open');
    expect(screen.getByRole('region', { name: 'Upload photos panel' })).toBeInTheDocument();

    // 5. Clicking Close plays exit animation and unmounts cleanly after 150ms
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(container.querySelector('#gallery-shelf-panel')).toHaveAttribute('data-state', 'closing');
    await waitFor(() => {
      expect(container.querySelector('#gallery-shelf-panel')).toBeNull();
    });
  });
});
