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
});
