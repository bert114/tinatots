import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudioEditorModal } from './StudioEditorModal';

const originalAdapter = axios.defaults.adapter;

vi.mock('@clerk/react', () => ({
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: true,
    userId: 'user_editor_1',
    getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
  }),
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

function makePhoto(id, overrides = {}) {
  return {
    id,
    filename: `${id}.jpg`,
    mimeType: 'image/jpeg',
    sizeBytes: 204800,
    editedBytes: 0,
    width: 1200,
    height: 900,
    capturedAt: '2026-12-01T00:00:00.000Z',
    caption: null,
    tags: [],
    isTrashed: false,
    trashedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    thumbnailUrl: `https://cdn.example.com/thumbs/${id}.webp`,
    viewUrl: `https://cdn.example.com/view/${id}.jpg`,
    ...overrides,
  };
}

function renderEditor(photo) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <StudioEditorModal photo={photo} onClose={vi.fn()} onPhotoUpdated={vi.fn()} />
    </QueryClientProvider>
  );
}

describe('StudioEditorModal Multi-Photo Collage Templates (DES-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    axios.defaults.adapter = originalAdapter;
  });

  it('switches collage templates, assigns/clears library slot photos, supports Undo/Redo & Before/After, and persists via PUT /api/photos/:id/editor', async () => {
    const primaryPhoto = makePhoto('p_main', { filename: 'sunset.jpg' });
    const libraryPhoto2 = makePhoto('p_friend', { filename: 'friends.jpg' });
    const libraryPhoto3 = makePhoto('p_latte', { filename: 'latte.jpg' });
    const savedPayloads = [];
    let photosListCalls = 0;

    axios.defaults.adapter = vi.fn(async (config) => {
      const method = config.method?.toUpperCase() ?? 'GET';
      const parsed = new URL(axios.getUri(config), 'http://localhost');

      if (parsed.pathname === '/api/photos/p_main/editor' && method === 'GET') {
        return adapterResponse(config, { photo: primaryPhoto, project: null });
      }
      if (parsed.pathname === '/api/photos' && method === 'GET') {
        photosListCalls += 1;
        return adapterResponse(config, {
          photos: [primaryPhoto, libraryPhoto2, libraryPhoto3],
          total: 3,
        });
      }
      if (parsed.pathname === '/api/photos/p_main/editor' && method === 'PUT') {
        const body = JSON.parse(config.data);
        savedPayloads.push(body);
        return adapterResponse(config, {
          photo: primaryPhoto,
          project: {
            id: 'edit_1',
            photoId: 'p_main',
            adjustments: body.adjustments,
            layers: body.layers,
            updatedAt: '2026-12-16T00:00:00.000Z',
          },
        });
      }
      throw new Error(`Unexpected request: ${method} ${parsed.pathname}`);
    });

    renderEditor(primaryPhoto);

    const canvas = await screen.findByLabelText('Studio Editor canvas');
    expect(canvas.getAttribute('data-collage-template')).toBe('none');
    // Lazy library query stays idle while collageTemplate === 'none'
    expect(photosListCalls).toBe(0);

    // Switch to Layers & Emojis tab -> select 2x2 Grid template
    fireEvent.click(screen.getByRole('button', { name: /Layers & Emojis/i }));
    fireEvent.click(screen.getByRole('button', { name: '2×2 Grid' }));

    expect(canvas.getAttribute('data-collage-template')).toBe('grid_2x2');
    const grid = screen.getByTestId('collage-stage-grid');
    expect(grid.querySelectorAll('[data-collage-slot]')).toHaveLength(4);
    expect(screen.getByText('Slot 2')).toBeInTheDocument();

    // Assign libraryPhoto2 to Slot 2
    const slot2Select = await screen.findByLabelText('Slot 2 photo');
    await waitFor(() => {
      expect(photosListCalls).toBeGreaterThanOrEqual(1);
      expect(within(slot2Select).getByRole('option', { name: 'friends.jpg' })).toBeInTheDocument();
    });
    fireEvent.change(slot2Select, { target: { value: 'p_friend' } });

    expect(await screen.findByRole('img', { name: 'friends.jpg' })).toHaveAttribute(
      'src',
      libraryPhoto2.viewUrl
    );

    // Before / After temporarily shows original single-photo state
    const holdOriginalBtn = screen.getByRole('button', { name: /Before \/ After/i });
    fireEvent.click(holdOriginalBtn);
    expect(canvas.getAttribute('data-collage-template')).toBe('none');
    expect(screen.queryByTestId('collage-stage-grid')).toBeNull();
    fireEvent.click(holdOriginalBtn);
    expect(canvas.getAttribute('data-collage-template')).toBe('grid_2x2');

    // Clear Slot 2 -> Undo restores friends.jpg in Slot 2
    fireEvent.click(screen.getByRole('button', { name: 'Clear Slot 2' }));
    expect(screen.queryByRole('img', { name: 'friends.jpg' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    expect(screen.getByRole('img', { name: 'friends.jpg' })).toBeInTheDocument();

    // Save Project persists collageTemplate + collageSlots
    fireEvent.click(screen.getByRole('button', { name: /Save Project/i }));
    await waitFor(() => {
      expect(savedPayloads).toHaveLength(1);
    });
    expect(savedPayloads[0].adjustments.collageTemplate).toBe('grid_2x2');
    expect(savedPayloads[0].adjustments.collageSlots).toEqual([
      {
        slotIndex: 1,
        photoId: 'p_friend',
        url: libraryPhoto2.viewUrl,
        filename: 'friends.jpg',
      },
    ]);
  });
});
