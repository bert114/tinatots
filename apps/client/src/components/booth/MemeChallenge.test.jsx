import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MEME_INTERMISSION_MS,
  PhotoBoothView,
  ROULETTE_SPIN_DELAYS_MS,
  ROULETTE_SPIN_TOTAL_MS,
} from './PhotoBoothView';

const originalAdapter = axios.defaults.adapter;
const originalImage = globalThis.Image;
const originalFetch = globalThis.fetch;

vi.mock('@clerk/react', () => ({
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: true,
    userId: 'user_maya',
    getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
  }),
}));

function adapterResponse(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

function renderBooth(props = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PhotoBoothView initialStage="capture" {...props} />
    </QueryClientProvider>
  );
}

function mockCameraCanvasAndImages({ width = 1280, height = 720 } = {}) {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

  const stopTrackSpy = vi.fn();
  const mockTrack = { enabled: true, readyState: 'live', stop: stopTrackSpy };
  const getUserMediaMock = vi.fn().mockResolvedValue({
    getTracks: () => [mockTrack],
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: getUserMediaMock },
  });

  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(width);
  vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(height);

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    filter: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn(() => ({ width: 80 })),
    drawImage: vi.fn(),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => {
    cb(new Blob(['valid-meme-jpeg-bytes'], { type: type || 'image/jpeg' }));
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
    'data:image/jpeg;base64,capturedshotthumb'
  );

  class InstantImage {
    constructor() {
      this.naturalWidth = 640;
      this.naturalHeight = 640;
      this.crossOrigin = '';
    }
    set src(val) {
      this._src = val;
      queueMicrotask(() => this.onload?.());
    }
    get src() {
      return this._src;
    }
  }
  globalThis.Image = InstantImage;
  globalThis.fetch = vi.fn().mockRejectedValue(new Error('use bundled system fallback'));

  return { stopTrackSpy, getUserMediaMock, mockTrack };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  globalThis.Image = originalImage;
  globalThis.fetch = originalFetch;
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('Photo Booth Meme Challenge', () => {
  it('renders fullscreen 50/50 split Meme Challenge, loads photo-style Solo/Duo packs + P1|P2 guide, supports Deck & Filters overlay drawers, batch upload randomization, Chosen Mix, Library, and Albums', async () => {
    const { getUserMediaMock } = mockCameraCanvasAndImages();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/meme-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    // Use reduced motion so roulette spin resolves deterministically without extra animation timers
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });

    const sampleAlbum = {
      id: 'album_memes_1',
      title: 'Trip Memes',
      description: null,
      customDate: null,
      coverPhotoId: null,
      coverThumbnailUrl: null,
      sortPreference: 'date_taken_desc',
      photoCount: 2,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };

    const makeLibPhoto = (id, filename) => ({
      id,
      filename,
      mimeType: 'image/jpeg',
      sizeBytes: 1200,
      editedBytes: 0,
      width: 800,
      height: 600,
      capturedAt: null,
      caption: null,
      tags: [],
      isTrashed: false,
      trashedAt: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      thumbnailUrl: `https://res.cloudinary.com/demo/image/upload/thumb/${filename}.webp`,
      viewUrl: `https://res.cloudinary.com/demo/image/upload/orig/${filename}`,
    });

    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const parsed = new URL(uri, 'http://localhost');
      if (parsed.pathname === '/api/photos') {
        return adapterResponse(config, {
          photos: [makeLibPhoto('photo_lib_1', 'beach_jump.jpg')],
          total: 1,
        });
      }
      if (parsed.pathname === '/api/albums/album_memes_1') {
        return adapterResponse(config, {
          album: sampleAlbum,
          photos: [
            makeLibPhoto('photo_alb_1', 'funny_face_1.jpg'),
            makeLibPhoto('photo_alb_2', 'funny_face_2.jpg'),
          ],
        });
      }
      return adapterResponse(config, {}, 404);
    });

    try {
      const onExitBooth = vi.fn();
      const { container, unmount } = renderBooth({
        initialMode: 'meme',
        albums: [sampleAlbum],
        onExitBooth,
      });

      const memeCaptureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
      await waitFor(() => expect(memeCaptureBtn).not.toBeDisabled());
      expect(getUserMediaMock).toHaveBeenCalledTimes(1);

      // Fullscreen 50/50 split: top/bottom on mobile (<md), side-by-side on desktop (md+)
      expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).not.toBeNull();
      const splitStage = container.querySelector('[data-meme-split-stage="true"]');
      expect(splitStage).not.toBeNull();
      expect(splitStage.className).toContain('grid-rows-2');
      expect(splitStage.className).toContain('md:grid-cols-2');
      expect(splitStage.className).toContain('md:grid-rows-1');
      const refImg = screen.getByAltText(/Reference meme: Tearful Thumbs Up/i);
      expect(refImg).toHaveAttribute('src', '/memes/solo-cat-tearful-thumbs-up.png');
      expect(refImg.className).toContain('object-contain');
      expect(screen.getByLabelText('Live camera preview').className).toContain('object-cover');
      // Solo poseTip hint surfaces cleanly on MemeReferenceStage
      expect(container.querySelector('[data-pose-tip="true"]')).not.toBeNull();
      // Active pool badge lives cleanly inside the Choose Pose drawer instead of cluttering the live canvas
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toBeNull();

      // Unified Timer popover/sheet opens outside cameraPane with focus trap + top-half mobile dock
      const timerTrigger = container.querySelector('[data-timer-pill="true"]');
      fireEvent.click(timerTrigger);
      const timerDialog = container.querySelector('#booth-timer-popover');
      expect(timerDialog).toHaveAttribute('role', 'dialog');
      expect(timerDialog).toHaveAttribute('aria-modal', 'true');
      expect(timerDialog.className).toContain('top-0');
      fireEvent.click(screen.getByRole('button', { name: '3s' }));
      expect(timerTrigger).toHaveTextContent('3s');
      fireEvent.click(timerTrigger);
      fireEvent.click(screen.getByRole('button', { name: 'Off' }));
      expect(timerTrigger).toHaveTextContent('Timer');

      // Pose pill opens the Meme Deck overlay drawer with canonical tab order, aria-modal, Tab trap, and Escape restore
      const poseTrigger = container.querySelector('[data-pose-picker-trigger="true"]');
      poseTrigger.focus();
      fireEvent.click(poseTrigger);
      const drawer = container.querySelector('#meme-deck-drawer');
      expect(drawer).toHaveAttribute('role', 'dialog');
      expect(drawer).toHaveAttribute('aria-modal', 'true');
      const deckTabs = Array.from(drawer.querySelectorAll('[role="tab"]'));
      expect(deckTabs.map((t) => t.getAttribute('data-tab-id'))).toEqual([
        'builtin',
        'library',
        'uploads',
        'custom',
      ]);
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'Built-in · 7'
      );
      const doneBtn = screen.getByRole('button', { name: 'Done' });
      expect(document.activeElement).toBe(doneBtn);
      fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
      expect(drawer.contains(document.activeElement)).toBe(true);
      expect(document.activeElement).not.toBe(doneBtn);

      const collection = screen.getByRole('combobox', { name: 'Collection' });
      expect(collection).toHaveDisplayValue('Cat Reactions');
      fireEvent.change(collection, { target: { value: 'main_lab' } });
      expect(container.querySelector('[data-deck-scope-badge]')).toHaveTextContent('Built-in · 40');
      fireEvent.click(screen.getByRole('button', { name: 'Okay Lang Ako' }));
      expect(screen.getByAltText('Reference meme: Okay Lang Ako')).toBeInTheDocument();
      fireEvent.change(collection, { target: { value: 'solo_photos' } });

      // Escape closes Meme Deck drawer and restores focus to Pose pill trigger
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(container.querySelector('#meme-deck-drawer')).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(poseTrigger));

      // Filters pill opens top-half Filters overlay drawer on mobile Meme Split -> Reset link uses Deep Berry Ink (#6B1B3D)
      fireEvent.click(container.querySelector('[data-filters-drawer-trigger="true"]'));
      const filtersDrawer = container.querySelector('#booth-filters-drawer');
      expect(filtersDrawer).toHaveAttribute('aria-modal', 'true');
      expect(filtersDrawer.className).toContain('top-0');
      expect(filtersDrawer.className).toContain('max-h-[50dvh]');
      fireEvent.click(screen.getByRole('button', { name: /Warm/i }));
      fireEvent.change(screen.getByLabelText('Filter Intensity'), { target: { value: '60' } });
      const resetIntensityBtn = screen.getByRole('button', {
        name: 'Reset filter intensity to 100%',
      });
      expect(resetIntensityBtn.className).toContain('text-[#6B1B3D]');
      expect(resetIntensityBtn.className).toContain('min-w-11');
      expect(resetIntensityBtn.className).not.toContain('text-[#C43670]');
      fireEvent.click(screen.getByRole('button', { name: 'Original' }));
      fireEvent.click(screen.getByRole('button', { name: /Done/i }));
      expect(container.querySelector('#booth-filters-drawer')).toBeNull();

      // Session options collapse into a single compact icon trigger + popover (Solo · 1 Shot)
      expect(screen.queryByRole('button', { name: 'Duo (2)' })).not.toBeInTheDocument();
      const setupTrigger = screen.getByRole('button', { name: /Session setup:.*Solo · 1 Shot/i });
      fireEvent.click(setupTrigger);
      expect(screen.getByRole('dialog', { name: 'Session Options' })).toBeInTheDocument();

      // Switch to Duo -> Duo Cat Reactions pack loads + Duo P1/P2 role cues & framing guide
      fireEvent.click(screen.getByRole('button', { name: 'Duo (2)' }));
      expect(screen.getByAltText(/Reference meme: The Side-Eye/i)).toBeInTheDocument();
      expect(container.querySelector('[data-pose-tip="true"]')).toHaveTextContent(/P1.*P2/i);
      expect(container.querySelector('[data-duo-framing-guide="true"]')).not.toBeNull();
      expect(setupTrigger).toHaveAttribute('aria-label', expect.stringContaining('Duo · 1 Shot'));

      const guideToggle = screen.getByRole('button', { name: /Duo P1 \| P2 Guide/i });
      expect(guideToggle.className).toContain('bg-[#F3CC97]');
      fireEvent.click(guideToggle);
      expect(container.querySelector('[data-duo-framing-guide="true"]')).toBeNull();
      fireEvent.click(guideToggle);
      expect(container.querySelector('[data-duo-framing-guide="true"]')).not.toBeNull();

      // Escape closes setup popover and restores focus to setup trigger
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Session Options' })).not.toBeInTheDocument();
      await waitFor(() => expect(document.activeElement).toBe(setupTrigger));

      // Open Meme Deck drawer to test Uploads, My Mix, Library, and Albums
      fireEvent.click(poseTrigger);

      // Non-destructive browsing: switching to empty Uploads tab keeps staged meme intact on stage!
      const uploadsTab = screen.getByRole('tab', { name: 'Uploads' });
      fireEvent.click(uploadsTab);
      expect(uploadsTab).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByAltText(/Reference meme: The Side-Eye/i)).toBeInTheDocument();

      // Upload dropzone flattens nested border-2
      const dropzone = container.querySelector('[data-upload-dropzone="true"]');
      expect(dropzone.className).not.toContain('border-2');
      expect(
        screen.getByRole('button', { name: 'Upload photos' }).className
      ).not.toContain('border-2');

      const fileInput = screen.getByLabelText('Upload custom meme images');
      // Invalid upload shows a dismissible uploadErrors alert
      fireEvent.change(fileInput, {
        target: { files: [new File(['bad'], 'readme.txt', { type: 'text/plain' })] },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss upload errors' }));
      const uploadedFiles = [
        new File(['a'], 'cat_stare.png', { type: 'image/png' }),
        new File(['b'], 'dog_shock.jpg', { type: 'image/jpeg' }),
        new File(['c'], 'bird_smug.webp', { type: 'image/webp' }),
      ];
      fireEvent.change(fileInput, { target: { files: uploadedFiles } });

      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'Uploads · 3'
      );
      expect(screen.getByAltText('Reference meme: cat stare')).toBeInTheDocument();
      // Uploads unified onto MemeTile cards with labeled Add to Mix buttons and corner delete
      const uploadsGrid = container.querySelector('[data-uploads-tile-grid="true"]');
      expect(uploadsGrid).not.toBeNull();
      expect(uploadsGrid.querySelectorAll('[data-meme-tile="true"]').length).toBe(3);

      // Rolling Random strictly chooses from the 3 uploaded photos (never built-in presets!)
      const allowedUploadAlts = new Set([
        'Reference meme: cat stare',
        'Reference meme: dog shock',
        'Reference meme: bird smug',
      ]);
      for (let i = 0; i < 4; i += 1) {
        fireEvent.click(screen.getByRole('button', { name: 'Shuffle pose' }));
        const img = container.querySelector('[data-meme-reference-stage="true"] img');
        expect(allowedUploadAlts.has(img.getAttribute('alt'))).toBe(true);
      }

      // Clear All uses #6B1B3D contrast, opens alertdialog with aria-describedby focusing Keep Uploads,
      // and Escape dismisses ONLY Clear All (leaving Meme Deck drawer open) and restores focus to Clear All
      const clearAllBtn = screen.getByRole('button', { name: 'Clear All' });
      expect(clearAllBtn.className).toContain('text-[#6B1B3D]');
      expect(clearAllBtn.className).not.toContain('text-[#C43670]');
      fireEvent.click(clearAllBtn);
      const clearAllDialog = screen.getByRole('alertdialog', {
        name: 'Clear all uploads?',
      });
      expect(clearAllDialog).toBeInTheDocument();
      expect(clearAllDialog).toHaveAttribute('aria-describedby');
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep them' }));
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(container.querySelector('#meme-deck-drawer')).not.toBeNull();
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear All' }))
      );
      fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
      fireEvent.click(screen.getByRole('button', { name: 'Keep them' }));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear All' }))
      );

      // Single-tile delete supports 1-tap Undo before permanent removal
      fireEvent.click(screen.getByRole('button', { name: 'Remove cat stare' }));
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'Uploads · 2'
      );
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'Uploads · 3'
      );
      fireEvent.click(screen.getByRole('button', { name: 'Remove cat stare' }));
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'Uploads · 2'
      );

      // Add an Upload + a Library photo into My Mix without wiping stage,
      // then open My Mix 4th tab and click Use Pool -> switches active deck to My Mix · 2
      fireEvent.click(screen.getByRole('button', { name: 'Add dog shock to My Mix' }));
      fireEvent.click(screen.getByRole('tab', { name: 'Library' }));
      const addLibBtn = await screen.findByRole('button', {
        name: 'Add beach jump to My Mix',
      });
      fireEvent.click(addLibBtn);
      const myMixTab = screen.getByRole('tab', { name: /^My Mix/i });
      fireEvent.click(myMixTab);
      expect(myMixTab).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Built-in' })).toHaveAttribute('aria-selected', 'false');
      const mixPanel = container.querySelector('[data-my-mix-panel="true"]');
      expect(mixPanel).not.toBeNull();
      expect(mixPanel.closest('[role="tabpanel"]')).toHaveAttribute('aria-labelledby', myMixTab.id);
      const clearMixBtn = screen.getByRole('button', { name: 'Clear My Mix' });
      expect(clearMixBtn.className).toContain('text-[#6B1B3D]');
      expect(clearMixBtn.className).not.toContain('text-[#C43670]');
      fireEvent.click(screen.getByRole('button', { name: 'Use this set' }));
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'My Mix · 2'
      );

      // Browsing an Album inside the Library tab is non-destructive until clicking "Use this set"
      fireEvent.click(screen.getByRole('tab', { name: 'Library' }));
      fireEvent.click(screen.getByRole('button', { name: /Albums \(1\)/i }));
      fireEvent.change(screen.getByLabelText('Album'), { target: { value: 'album_memes_1' } });
      await screen.findByText('funny face 1');
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'My Mix · 2'
      );
      fireEvent.click(screen.getByRole('button', { name: 'Use this set' }));
      await waitFor(() => {
        expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
          'Album: Trip Memes · 2'
        );
      });
      expect(screen.getByAltText('Reference meme: funny face 1')).toBeInTheDocument();

      // Close drawer and verify direct Exit button calls onExitBooth
      fireEvent.click(screen.getByRole('button', { name: /Done/i }));
      const exitBtn = container.querySelector('[data-exit-booth-trigger="true"]');
      expect(exitBtn).toHaveTextContent('Exit');
      fireEvent.click(exitBtn);
      expect(onExitBooth).toHaveBeenCalledTimes(1);

      unmount();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/meme-1');
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  }, 15_000);

  it('saves uploaded custom meme set to a PhotoStudio Album via Save Set as Album', async () => {
    mockCameraCanvasAndImages();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/save-album-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    let createdAlbumPayload = null;
    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        const body = JSON.parse(config.data);
        return adapterResponse(
          config,
          {
            items: body.files.map((file, idx) => ({
              photoId: `photo_up_${idx + 1}`,
              filename: file.filename,
              mimeType: file.mimeType,
              sizeBytes: file.sizeBytes,
              objectKey: `originals/user_maya/photo_up_${idx + 1}.jpg`,
              uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
              method: 'POST',
              headers: {},
              fields: { api_key: '123', timestamp: '1', public_id: `p${idx}`, signature: 'sig' },
              expiresAt: '2026-12-02T05:00:00.000Z',
            })),
          },
          201
        );
      }
      if (uri === 'https://api.cloudinary.com/v1_1/demo/image/upload' && method === 'POST') {
        return adapterResponse(config, null, 200);
      }
      if (/^\/api\/photos\/photo_up_\d+\/complete$/.test(parsed.pathname) && method === 'POST') {
        const id = parsed.pathname.split('/')[3];
        return adapterResponse(config, {
          photo: {
            id,
            filename: `${id}.jpg`,
            mimeType: 'image/jpeg',
            sizeBytes: 12,
            editedBytes: 0,
            width: 640,
            height: 640,
            capturedAt: '2026-12-02T03:00:00.000Z',
            caption: null,
            tags: [],
            isTrashed: false,
            trashedAt: null,
            createdAt: '2026-12-02T03:00:00.000Z',
            updatedAt: '2026-12-02T03:00:00.000Z',
            thumbnailUrl: `https://res.cloudinary.com/demo/image/upload/thumb/${id}.webp`,
            viewUrl: `https://res.cloudinary.com/demo/image/upload/orig/${id}.jpg`,
          },
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 24,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }
      if (parsed.pathname === '/api/albums' && method === 'POST') {
        createdAlbumPayload = JSON.parse(config.data);
        return adapterResponse(
          config,
          {
            album: {
              id: 'album_saved_memes',
              title: createdAlbumPayload.title,
              description: null,
              customDate: null,
              coverPhotoId: createdAlbumPayload.photoIds[0],
              coverThumbnailUrl: null,
              sortPreference: 'date_taken_desc',
              photoCount: createdAlbumPayload.photoIds.length,
              createdAt: '2026-12-02T03:00:00.000Z',
              updatedAt: '2026-12-02T03:00:00.000Z',
            },
          },
          201
        );
      }
      return adapterResponse(config, {}, 404);
    });

    try {
      const { container } = renderBooth({ initialMode: 'meme' });
      const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
      await waitFor(() => expect(captureBtn).not.toBeDisabled());

      fireEvent.click(container.querySelector('[data-pose-picker-trigger="true"]'));
      fireEvent.click(screen.getByRole('tab', { name: 'Uploads' }));
      fireEvent.change(screen.getByLabelText('Upload custom meme images'), {
        target: {
          files: [
            new File(['bytes-1'], 'meme_one.jpg', { type: 'image/jpeg' }),
            new File(['bytes-2'], 'meme_two.png', { type: 'image/png' }),
          ],
        },
      });

      fireEvent.click(screen.getByRole('button', { name: 'Save set as album' }));
      expect(screen.getByText(/counts toward your 5 GB storage/i)).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Album Name'), {
        target: { value: 'Friday Meme Deck' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save Album' }));

      await waitFor(() => {
        expect(
          screen.getByText('Saved 2 photos to album "Friday Meme Deck".')
        ).toBeInTheDocument();
      });
      expect(createdAlbumPayload).toEqual({
        title: 'Friday Meme Deck',
        photoIds: ['photo_up_1', 'photo_up_2'],
      });
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('captures a Single Shot Meme Challenge, switches Side-by-Side <-> Vertical Strip + frame themes non-destructively, downloads, and saves to Library', async () => {
    mockCameraCanvasAndImages();
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    const savedDto = {
      id: 'photo_meme_saved_1',
      filename: 'photostudio-meme-solo-1shot-2026-12-02-1130.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 21,
      editedBytes: 0,
      width: 1080,
      height: 1920,
      capturedAt: '2026-12-02T03:30:00.000Z',
      caption: null,
      tags: [],
      isTrashed: false,
      trashedAt: null,
      createdAt: '2026-12-02T03:30:00.000Z',
      updatedAt: '2026-12-02T03:30:00.000Z',
      thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/meme1.webp',
      viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/meme1.jpg',
    };

    let presignFilename = '';
    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        const body = JSON.parse(config.data);
        presignFilename = body.files[0].filename;
        return adapterResponse(
          config,
          {
            items: [
              {
                photoId: savedDto.id,
                filename: presignFilename,
                mimeType: 'image/jpeg',
                sizeBytes: body.files[0].sizeBytes,
                objectKey: `originals/user_maya/${savedDto.id}.jpg`,
                uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
                method: 'POST',
                headers: {},
                fields: { api_key: '123', timestamp: '1', public_id: 'm1', signature: 'sig' },
                expiresAt: '2026-12-02T04:00:00.000Z',
              },
            ],
          },
          201
        );
      }
      if (uri === 'https://api.cloudinary.com/v1_1/demo/image/upload' && method === 'POST') {
        return adapterResponse(config, null, 200);
      }
      if (parsed.pathname === `/api/photos/${savedDto.id}/complete` && method === 'POST') {
        return adapterResponse(config, {
          photo: savedDto,
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 21,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }
      return adapterResponse(config, {}, 404);
    });

    const { container } = renderBooth({ initialMode: 'meme' });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    fireEvent.click(captureBtn);

    const preview = await screen.findByAltText('Meme Challenge capture preview');
    expect(preview).toBeInTheDocument();
    expect(container.querySelector('[data-capture-specs="true"]')).toHaveTextContent('1280 × 840');

    // Customization panel starts collapsed; clicking Frame & Layout reveals Badges & Captions
    expect(screen.getByRole('tab', { name: 'Frame & Layout' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByRole('switch', { name: 'Badges & Captions' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Frame & Layout' }));

    // Active Badges & Captions switch exposes role="switch", aria-checked="true", and Raspberry Rose active track
    const labelsToggle = screen.getByRole('switch', { name: 'Badges & Captions' });
    expect(labelsToggle).toHaveAttribute('aria-checked', 'true');
    expect(labelsToggle.innerHTML).toContain('bg-[#C43670]');
    // Unfiltered Review hides the "Original" pill so the composite stays unobstructed
    expect(container.querySelector('[data-active-filter-pill="true"]')).toBeNull();

    // Inline New Album form flattens nested border-2 and uses #F3CC97 active trigger
    const newAlbumBtn = screen.getByRole('button', { name: 'New Album' });
    fireEvent.click(newAlbumBtn);
    expect(newAlbumBtn.className).toContain('bg-[#F3CC97]');
    const newAlbumForm = screen.getByRole('region', { name: 'Create new album' });
    expect(newAlbumForm.className).not.toContain('border-2');
    fireEvent.click(screen.getByRole('button', { name: 'Close new album form' }));

    fireEvent.click(screen.getByRole('button', { name: 'Vertical Strip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Midnight Film' }));

    await waitFor(() => {
      expect(container.querySelector('[data-capture-specs="true"]')).toHaveTextContent('1080 × 1920');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Downloaded photostudio-meme-solo-1shot-/i)).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: 'Save to Library' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save to Library' }));
    await waitFor(() => {
      expect(screen.getByText('Saved to your library.')).toBeInTheDocument();
    });
    expect(presignFilename).toMatch(/^photostudio-meme-solo-1shot-.*\.jpg$/);

    // Post-save: MemeReviewControls sit cleanly inside Frame & Layout sidebar tab,
    // and editing layout after saving arms the Take Another discard guard
    fireEvent.click(screen.getByRole('tab', { name: 'Frame & Layout' }));
    expect(screen.getByRole('tab', { name: 'Frame & Layout' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(container.querySelector('[data-meme-review-controls="true"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Side-by-Side' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'Save New Copy' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Take Another' }));
    expect(
      screen.getByText('Discard your unsaved edits?')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep Photo' }));

    // Switching to Filters tab in Meme Review exposes Vintage + Hold to compare
    fireEvent.click(screen.getByRole('tab', { name: 'Filters' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vintage' }));
    expect(screen.getByRole('button', { name: 'Hold to compare' })).toBeInTheDocument();
  });

  it('runs a 3-Shot Meme Roulette strip strictly from uploaded photos, keeps Duo guide during countdown, supports Pause & partial cancel guard, and allows retaking shot #2', async () => {
    vi.useFakeTimers();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/strip-up-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    try {
      mockCameraCanvasAndImages();
      const { container } = renderBooth({ initialMode: 'meme' });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      // Open compact session setup popover -> Duo guide stays visible during countdown
      const setupTrigger = screen.getByRole('button', { name: /Session setup:.*Solo · 1 Shot/i });
      fireEvent.click(setupTrigger);
      fireEvent.click(screen.getByRole('button', { name: 'Duo (2)' }));
      expect(container.querySelector('[data-duo-framing-guide="true"]')).not.toBeNull();

      // Switch to 3-Strip inside hoisted setup popover -> timer jumps to 3s, Off disables, Shuffle each shot uses #F3CC97
      const setupDialog = container.querySelector('#meme-session-setup-popover');
      expect(setupDialog).toHaveAttribute('aria-modal', 'true');
      expect(setupDialog.className).toContain('top-0');
      expect(setupDialog.className).toContain('max-h-[50dvh]');
      fireEvent.click(screen.getByRole('button', { name: '3-Strip' }));
      expect(setupTrigger).toHaveAttribute(
        'aria-label',
        expect.stringContaining('Duo · 3-Strip · Shuffle each shot')
      );
      const shuffleEachShotBtn = screen.getByRole('button', { name: 'Shuffle each shot' });
      expect(shuffleEachShotBtn.className).toContain('bg-[#F3CC97]');
      expect(shuffleEachShotBtn.className).not.toContain('bg-[#F283AF]');
      fireEvent.click(screen.getByRole('button', { name: 'Done, close session options' }));
      fireEvent.click(container.querySelector('[data-timer-pill="true"]'));
      expect(screen.getByRole('button', { name: 'Off' })).toBeDisabled();
      expect(screen.getByRole('button', { name: '3s' })).toHaveAttribute('aria-pressed', 'true');
      fireEvent.keyDown(window, { key: 'Escape' });

      // Upload 3 custom meme photos via Meme Deck drawer -> shows Editing Shot #1 of 3 banner
      fireEvent.click(container.querySelector('[data-pose-picker-trigger="true"]'));
      expect(container.querySelector('[data-editing-slot-banner="true"]')).toHaveTextContent(
        'Editing Shot #1 of 3'
      );
      fireEvent.click(screen.getByRole('tab', { name: 'Uploads' }));
      fireEvent.change(screen.getByLabelText('Upload custom meme images'), {
        target: {
          files: [
            new File(['1'], 'custom_one.jpg', { type: 'image/jpeg' }),
            new File(['2'], 'custom_two.jpg', { type: 'image/jpeg' }),
            new File(['3'], 'custom_three.jpg', { type: 'image/jpeg' }),
          ],
        },
      });
      fireEvent.click(screen.getByRole('button', { name: /Done/i }));
      const expectedTitles = new Set(['custom one', 'custom two', 'custom three']);

      // Start strip -> Duo guide stays mounted during countdown; HUD lives in controls deck (outside overflow-hidden viewfinder)
      fireEvent.click(screen.getByRole('button', { name: 'Start 3-Shot Strip' }));
      expect(container.querySelector('[data-duo-framing-guide="true"]')).not.toBeNull();
      const controlsDeck = container.querySelector('[data-booth-controls-deck="true"]');
      const countdownHud = container.querySelector('[data-countdown-hud="true"]');
      expect(controlsDeck.contains(countdownHud)).toBe(true);
      expect(screen.getByLabelText('Live camera preview').parentElement.contains(countdownHud)).toBe(false);
      expect(container.querySelector('[data-active-filter-pill="true"]')).toBeNull();
      expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('button', { name: /Cancel/i })).not.toBeInTheDocument();

      // Run all 3 shots -> assert every shot comes strictly from the 3 uploaded photos,
      // and verify mid-strip Escape prompts confirmation rather than silently wiping Shot #1
      fireEvent.click(screen.getByRole('button', { name: 'Start 3-Shot Strip' }));
      const seenAlts = new Set();

      const shot1Alt = container
        .querySelector('[data-meme-reference-stage="true"] img')
        ?.getAttribute('alt')
        ?.replace(/^Reference meme:\s*/, '');
      expect(expectedTitles.has(shot1Alt)).toBe(true);
      seenAlts.add(shot1Alt);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      // Single authoritative strip status banner (no redundant intermission overlay on reference pane)
      expect(container.querySelector('[data-strip-intermission="true"]')).toBeNull();
      expect(container.querySelector('[data-stage-status-pill="true"]')).toBeNull();
      expect(container.querySelector('[data-countdown-hud="true"]')).toHaveTextContent(
        /Got shot 1/i
      );

      // Pressing Escape after Shot #1 opens confirmation and focuses Resume Strip;
      // a second Escape safely dismisses confirmation WITHOUT discarding Shot #1 (stays paused)
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.getByRole('alertdialog', { name: /Discard 1 captured shot/i })).toBeInTheDocument();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Resume Strip' }));
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      const continueBtn = screen.getByRole('button', { name: 'Continue Strip' });
      expect(continueBtn).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(document.activeElement).toBe(continueBtn);
      fireEvent.click(continueBtn);

      const shot2Alt = container
        .querySelector('[data-meme-reference-stage="true"] img')
        ?.getAttribute('alt')
        ?.replace(/^Reference meme:\s*/, '');
      expect(expectedTitles.has(shot2Alt)).toBe(true);
      seenAlts.add(shot2Alt);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(MEME_INTERMISSION_MS);
      });
      const shot3Alt = container
        .querySelector('[data-meme-reference-stage="true"] img')
        ?.getAttribute('alt')
        ?.replace(/^Reference meme:\s*/, '');
      expect(expectedTitles.has(shot3Alt)).toBe(true);
      seenAlts.add(shot3Alt);
      expect(seenAlts.size).toBe(3);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });

      expect(screen.getByAltText('Meme Challenge capture preview')).toBeInTheDocument();
      // Multi-shot review keeps Retake All in primary row, separates Retake a shot panel from Frame & Layout/Filters, and opens Zoom with Z
      expect(screen.getByRole('button', { name: 'Retake All' })).toBeInTheDocument();
      const shotsPanel = container.querySelector('[data-review-shots-panel="true"]');
      expect(shotsPanel).not.toBeNull();
      // Switching to Filters tab keeps Retake a shot #2 visible and accessible
      fireEvent.click(screen.getByRole('tab', { name: 'Filters' }));
      const retake2Btn = screen.getByRole('button', { name: new RegExp(`Retake #2.*${shot2Alt}`, 'i') });
      expect(retake2Btn).toBeInTheDocument();
      expect(retake2Btn.querySelector('img').className).toContain('object-contain');
      fireEvent.click(retake2Btn);
      expect(container.querySelector('[data-retaking-shot-badge="true"]')).toHaveTextContent(
        'Retaking Shot #2'
      );

      fireEvent.click(screen.getByRole('button', { name: 'Capture Retake Shot #2' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(screen.getByAltText('Meme Challenge capture preview')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('preserves captured shots in paused state if loading a meme image fails mid-strip', async () => {
    vi.useFakeTimers();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/fail-strip-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    try {
      mockCameraCanvasAndImages();
      let imageLoadCount = 0;
      class FailSecondMemeImage {
        constructor() {
          this.naturalWidth = 640;
          this.naturalHeight = 640;
          this.crossOrigin = '';
        }
        set src(val) {
          this._src = val;
          imageLoadCount += 1;
          if (imageLoadCount === 2) {
            queueMicrotask(() => this.onerror?.(new Error('network error')));
          } else {
            queueMicrotask(() => this.onload?.());
          }
        }
        get src() {
          return this._src;
        }
      }
      globalThis.Image = FailSecondMemeImage;

      renderBooth({ initialMode: 'meme' });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      const setupTrigger = screen.getByRole('button', { name: /Session setup:.*Solo · 1 Shot/i });
      fireEvent.click(setupTrigger);
      fireEvent.click(screen.getByRole('button', { name: '3-Strip' }));
      fireEvent.click(screen.getByRole('button', { name: 'Done, close session options' }));

      fireEvent.click(screen.getByRole('button', { name: 'Start 3-Shot Strip' }));
      // Shot #1 succeeds -> intermission
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      // Advance intermission -> Shot #2 countdown -> capture triggers FailSecondMemeImage (#2 fails)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(MEME_INTERMISSION_MS + 3000);
      });

      // Strip must pause and preserve Shot #1 instead of silently discarding captured frames
      expect(screen.getByRole('button', { name: 'Continue Strip' })).toBeInTheDocument();
      const keepShotBtn = screen.getByRole('button', { name: 'Keep 1 Shot' });
      expect(keepShotBtn).toBeInTheDocument();

      // Keeping Shot #1 enters Review with the captured shot intact
      fireEvent.click(keepShotBtn);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.getByAltText('Meme Challenge capture preview')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('reconciles persisted empty Uploads scope cleanly on hydration without phantom Built-in meme', async () => {
    mockCameraCanvasAndImages();
    localStorage.setItem(
      'photostudio:meme-deck-prefs:v1',
      JSON.stringify({ deckScope: 'uploads' })
    );

    const { container } = renderBooth({ initialMode: 'meme' });

    await waitFor(() => {
      expect(screen.getByText('No photos in Uploads yet')).toBeInTheDocument();
    });
    expect(container.querySelector('[data-meme-reference-stage="true"] img')).toBeNull();
    fireEvent.click(container.querySelector('[data-pose-picker-trigger="true"]'));
    expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
      'Uploads · 0'
    );
  });

  it('supports M/F/T/P/R capture keyboard shortcuts, Clear My Mix Undo, and Duo MEME/US caption copy', async () => {
    mockCameraCanvasAndImages();
    const { container } = renderBooth({ initialMode: 'meme' });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    // M toggles Mirror
    const mirrorBtn = screen.getByRole('button', { name: 'Mirror: On' });
    fireEvent.keyDown(window, { key: 'm' });
    expect(screen.getByRole('button', { name: 'Mirror: Off' })).toBe(mirrorBtn);

    // T toggles Timer popover and Escape closes it
    fireEvent.keyDown(window, { key: 't' });
    expect(container.querySelector('#booth-timer-popover')).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(container.querySelector('#booth-timer-popover')).toBeNull();
    });

    // F opens Filters drawer and Escape closes it
    fireEvent.keyDown(window, { key: 'f' });
    expect(container.querySelector('#booth-filters-drawer')).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(container.querySelector('#booth-filters-drawer')).toBeNull();
    });

    // P opens Choose Pose drawer; add to My Mix -> Clear My Mix -> Undo restores it
    fireEvent.keyDown(window, { key: 'p' });
    expect(container.querySelector('#meme-deck-drawer')).not.toBeNull();
    const heartBtns = screen.getAllByRole('button', { name: /Add .* to My Mix/i });
    fireEvent.click(heartBtns[0]);
    fireEvent.click(screen.getByRole('tab', { name: /My Mix \(1\)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear My Mix' }));
    expect(screen.getByText(/Cleared 1 favorite from My Mix/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('tab', { name: /My Mix \(1\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Done/i }));

    // Switch to Duo, capture 1 shot, and verify Badges & Captions helper says MEME/US (not MEME/ME)
    fireEvent.click(container.querySelector('[data-meme-setup-trigger="true"]'));
    fireEvent.click(screen.getByRole('button', { name: 'Duo (2)' }));
    fireEvent.click(screen.getByRole('button', { name: /Done/i }));
    fireEvent.click(captureBtn);
    await screen.findByAltText('Meme Challenge capture preview');
    fireEvent.click(screen.getByRole('tab', { name: 'Frame & Layout' }));
    expect(
      screen.getByText(/Shows MEME\/US tags and pose captions on your photo\./i)
    ).toBeInTheDocument();
  });

  it('hydrates upload_* and album library_* draft poses across reload and immediate Use last setup', async () => {
    mockCameraCanvasAndImages();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const originalIndexedDb = globalThis.indexedDB;
    URL.createObjectURL = vi.fn(() => 'blob:http://localhost/restored-upload');
    URL.revokeObjectURL = vi.fn();

    let resolveIdbRecords;
    const idbRecordsPromise = new Promise((resolve) => {
      resolveIdbRecords = resolve;
    });
    globalThis.indexedDB = {
      open: vi.fn(() => {
        const openReq = { result: null, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
        queueMicrotask(() => {
          openReq.result = {
            objectStoreNames: { contains: () => true },
            close: vi.fn(),
            transaction: () => ({
              objectStore: () => ({
                getAll: () => {
                  const getReq = { result: [], error: null, onsuccess: null, onerror: null };
                  void idbRecordsPromise.then((records) => {
                    getReq.result = records;
                    getReq.onsuccess?.();
                  });
                  return getReq;
                },
              }),
            }),
          };
          openReq.onsuccess?.();
        });
        return openReq;
      }),
    };

    let resolveAlbumFetch;
    const albumFetchPromise = new Promise((resolve) => {
      resolveAlbumFetch = resolve;
    });

    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const parsed = new URL(uri, 'http://localhost');
      if (parsed.pathname === '/api/photos') {
        return adapterResponse(config, { photos: [], total: 0 });
      }
      if (parsed.pathname === '/api/albums/alb_saved_1') {
        const data = await albumFetchPromise;
        return adapterResponse(config, data);
      }
      throw new Error(`Unexpected request: ${parsed.pathname}`);
    });

    localStorage.setItem(
      'photostudio:booth-setup-prefs:v1',
      JSON.stringify({
        mode: 'meme',
        playersMode: 'solo',
        showDuoGuide: true,
        shotCount: 3,
        picSource: 'uploads',
        countdownSec: 3,
        hasCompletedSetup: true,
      })
    );
    localStorage.setItem(
      'photostudio:booth-session-draft:v1',
      JSON.stringify({
        queuedMemeIds: ['upload_saved_1', 'library_p_album_old'],
        presetId: 'original',
        intensity: 100,
        frameTheme: 'blush_stationery',
        layout: 'side_by_side',
        showCaptions: true,
        selectedAlbumId: 'alb_saved_1',
      })
    );

    try {
      const { container } = renderBooth({ initialMode: 'classic', initialStage: 'setup' });

      // Click "Use last setup" immediately BEFORE IndexedDB upload & album queries finish
      fireEvent.click(
        screen.getByRole('button', { name: /Use last setup: Solo 3-Strip \(3s\)/i })
      );

      // Should NOT flash an empty deck notice while upload_* & album library_* are hydrating
      expect(screen.queryByText('No photos in Uploads yet')).not.toBeInTheDocument();

      // Draft queue in localStorage must NOT have been wiped to [] while hydrating
      const inFlightDraft = JSON.parse(
        localStorage.getItem('photostudio:booth-session-draft:v1') || '{}'
      );
      expect(inFlightDraft.queuedMemeIds).toEqual(['upload_saved_1', 'library_p_album_old']);

      await act(async () => {
        resolveIdbRecords([
          {
            id: 'upload_saved_1',
            title: 'Reaction Cat',
            caption: 'Your uploaded meme',
            blob: new Blob(['img'], { type: 'image/jpeg' }),
            mimeType: 'image/jpeg',
            createdAt: 1700000000000,
          },
        ]);
        resolveAlbumFetch({
          album: {
            id: 'alb_saved_1',
            title: 'Throwback Pack',
            description: null,
            customDate: null,
            coverPhotoId: null,
            coverThumbnailUrl: null,
            sortPreference: 'date_taken_desc',
            photoCount: 1,
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:00.000Z',
          },
          photos: [
            {
              id: 'p_album_old',
              filename: 'Throwback_Pose.jpg',
              mimeType: 'image/jpeg',
              sizeBytes: 1200,
              editedBytes: 0,
              width: 800,
              height: 600,
              capturedAt: null,
              caption: null,
              tags: [],
              isTrashed: false,
              trashedAt: null,
              createdAt: '2026-12-01T10:00:00.000Z',
              updatedAt: '2026-12-01T10:00:00.000Z',
              thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/throwback.webp',
              viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/throwback.jpg',
            },
          ],
        });
      });

      await waitFor(() => {
        expect(container.querySelector('[data-pose-picker-trigger="true"]')).toHaveTextContent(
          'Reaction Cat'
        );
      });
      // Slot #2 should hold the album-only library photo
      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /Shot #2: Throwback Pose/i })
        ).toBeInTheDocument();
      });
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
      globalThis.indexedDB = originalIndexedDb;
    }
  });

  it('shows loading instead of false empty My Mix while upload_* favorites hydrate from IndexedDB', async () => {
    mockCameraCanvasAndImages();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const originalIndexedDb = globalThis.indexedDB;
    URL.createObjectURL = vi.fn(() => 'blob:http://localhost/fav-upload');
    URL.revokeObjectURL = vi.fn();

    let resolveIdbRecords;
    const idbRecordsPromise = new Promise((resolve) => {
      resolveIdbRecords = resolve;
    });
    globalThis.indexedDB = {
      open: vi.fn(() => {
        const openReq = { result: null, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
        queueMicrotask(() => {
          openReq.result = {
            objectStoreNames: { contains: () => true },
            close: vi.fn(),
            transaction: () => ({
              objectStore: () => ({
                getAll: () => {
                  const getReq = { result: [], error: null, onsuccess: null, onerror: null };
                  void idbRecordsPromise.then((records) => {
                    getReq.result = records;
                    getReq.onsuccess?.();
                  });
                  return getReq;
                },
              }),
            }),
          };
          openReq.onsuccess?.();
        });
        return openReq;
      }),
    };

    localStorage.setItem(
      'photostudio:meme-deck-prefs:v1',
      JSON.stringify({ deckScope: 'custom', chosenMemeIds: ['upload_fav_1'] })
    );

    try {
      const { container } = renderBooth({ initialMode: 'meme', initialStage: 'capture' });
      expect(screen.queryByText('No photos in My Mix yet')).not.toBeInTheDocument();

      await act(async () => {
        resolveIdbRecords([
          {
            id: 'upload_fav_1',
            title: 'Fav Upload Pose',
            caption: 'Your uploaded meme',
            blob: new Blob(['img'], { type: 'image/jpeg' }),
            mimeType: 'image/jpeg',
            createdAt: 1700000000000,
          },
        ]);
      });

      await waitFor(() => {
        expect(container.querySelector('[data-pose-picker-trigger="true"]')).toHaveTextContent(
          'Fav Upload Pose'
        );
      });
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
      globalThis.indexedDB = originalIndexedDb;
    }
  });

  it('clears stale In Album badge, consolidates Save Copy into Save New Copy, avoids attaching pre-edit photo on New Album, and resets savedAlbumIds after saving a new copy', async () => {
    mockCameraCanvasAndImages();
    const albumA = {
      id: 'alb_a',
      title: 'Grad Night',
      description: null,
      customDate: null,
      coverPhotoId: null,
      coverThumbnailUrl: null,
      sortPreference: 'date_taken_desc',
      photoCount: 0,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const albumAdds = [];
    let saveSeq = 0;

    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        const body = JSON.parse(config.data);
        const photoId = `photo_v${++saveSeq}`;
        return adapterResponse(
          config,
          {
            items: [
              {
                photoId,
                filename: body.files[0].filename,
                mimeType: 'image/jpeg',
                sizeBytes: body.files[0].sizeBytes,
                objectKey: `originals/user_maya/${photoId}.jpg`,
                uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
                method: 'POST',
                headers: {},
                fields: { api_key: '123', timestamp: '1', public_id: photoId, signature: 'sig' },
                expiresAt: '2026-12-02T04:00:00.000Z',
              },
            ],
          },
          201
        );
      }
      if (uri === 'https://api.cloudinary.com/v1_1/demo/image/upload' && method === 'POST') {
        return adapterResponse(config, null, 200);
      }
      const completeMatch = parsed.pathname.match(/^\/api\/photos\/([^/]+)\/complete$/);
      if (completeMatch && method === 'POST') {
        const photoId = completeMatch[1];
        return adapterResponse(config, {
          photo: {
            id: photoId,
            filename: `${photoId}.jpg`,
            mimeType: 'image/jpeg',
            sizeBytes: 21,
            editedBytes: 0,
            width: 1080,
            height: 1920,
            capturedAt: '2026-12-02T03:30:00.000Z',
            caption: null,
            tags: [],
            isTrashed: false,
            trashedAt: null,
            createdAt: '2026-12-02T03:30:00.000Z',
            updatedAt: '2026-12-02T03:30:00.000Z',
            thumbnailUrl: `https://res.cloudinary.com/demo/image/upload/thumb/${photoId}.webp`,
            viewUrl: `https://res.cloudinary.com/demo/image/upload/orig/${photoId}.jpg`,
          },
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 21 * saveSeq,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }
      const addMatch = parsed.pathname.match(/^\/api\/albums\/([^/]+)\/photos$/);
      if (addMatch && method === 'POST') {
        const body = JSON.parse(config.data);
        albumAdds.push({ albumId: addMatch[1], photoIds: body.photoIds });
        return adapterResponse(config, {
          album: { ...albumA, id: addMatch[1], photoCount: body.photoIds.length },
          addedCount: body.photoIds.length,
        });
      }
      if (parsed.pathname === '/api/albums' && method === 'POST') {
        const body = JSON.parse(config.data);
        return adapterResponse(
          config,
          {
            album: {
              id: 'alb_new',
              title: body.title,
              description: null,
              customDate: null,
              coverPhotoId: null,
              coverThumbnailUrl: null,
              sortPreference: 'date_taken_desc',
              photoCount: 0,
              createdAt: '2026-12-02T03:35:00.000Z',
              updatedAt: '2026-12-02T03:35:00.000Z',
            },
          },
          201
        );
      }
      return adapterResponse(config, {}, 404);
    });

    const onUnsavedCaptureChange = vi.fn();
    renderBooth({
      initialMode: 'meme',
      initialStage: 'capture',
      albums: [albumA],
      onUnsavedCaptureChange,
      onViewInLibrary: vi.fn(),
    });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    fireEvent.click(captureBtn);
    await screen.findByAltText('Meme Challenge capture preview');

    // Select Album A and save v1
    fireEvent.change(screen.getByLabelText('Album'), { target: { value: 'alb_a' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to Library/i }));
    await waitFor(() => expect(screen.getByText('In Album')).toBeInTheDocument());
    expect(albumAdds).toEqual([{ albumId: 'alb_a', photoIds: ['photo_v1'] }]);

    // Tweak frame theme after saving -> hasUnsavedMemeEditsAfterSave becomes true
    fireEvent.click(screen.getByRole('tab', { name: 'Frame & Layout' }));
    fireEvent.click(screen.getByRole('button', { name: /Classic Cream/i }));
    await waitFor(() => {
      expect(screen.queryByText('In Album')).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Save Copy to Album' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: /Save New Copy · Grad Night/i })).toBeInTheDocument();
    expect(onUnsavedCaptureChange).toHaveBeenLastCalledWith(true);

    // Inline New Album while dirty must NOT silently attach stale photo_v1
    fireEvent.click(screen.getByRole('button', { name: 'New Album' }));
    fireEvent.change(screen.getByLabelText('Album Title'), { target: { value: 'Edited Strip' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Album' }));
    await waitFor(() => {
      expect(
        screen.getByText(
          'Created "Edited Strip". Tap Save New Copy to add your edited photo.'
        )
      ).toBeInTheDocument();
    });
    expect(albumAdds).toEqual([{ albumId: 'alb_a', photoIds: ['photo_v1'] }]);

    // Save v2 to Library Only -> savedAlbumIds must reset so Album A is NOT falsely marked In Album
    fireEvent.change(screen.getByLabelText('Album'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Save New Copy/i }));
    await waitFor(() => {
      expect(screen.getByText('Saved to your library.')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Album'), { target: { value: 'alb_a' } });
    expect(screen.queryByText('In Album')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to Album' })).toBeInTheDocument();
  });

  it('clears stale album previews on switch, renders empty-album and zero-match search states, and clears select on blank option', async () => {
    mockCameraCanvasAndImages();
    const makeAlbum = (id, title, photoCount) => ({
      id,
      title,
      description: null,
      customDate: null,
      coverPhotoId: null,
      coverThumbnailUrl: null,
      sortPreference: 'date_taken_desc',
      photoCount,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    });
    const albums = [
      makeAlbum('alb_full', 'Big Party', 7),
      makeAlbum('alb_empty', 'Empty Folder', 0),
      makeAlbum('alb_3', 'Trip 3', 0),
      makeAlbum('alb_4', 'Trip 4', 0),
      makeAlbum('alb_5', 'Trip 5', 0),
    ];
    const fullPhotos = Array.from({ length: 7 }, (_, i) => ({
      id: `p_party_${i + 1}`,
      filename: `Party_Shot_${i + 1}.jpg`,
      mimeType: 'image/jpeg',
      sizeBytes: 1000,
      editedBytes: 0,
      width: 800,
      height: 600,
      capturedAt: null,
      caption: null,
      tags: [],
      isTrashed: false,
      trashedAt: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      thumbnailUrl: `https://res.cloudinary.com/demo/image/upload/thumb/p${i + 1}.webp`,
      viewUrl: `https://res.cloudinary.com/demo/image/upload/orig/p${i + 1}.jpg`,
    }));

    let resolveEmptyAlbum;
    const emptyAlbumPromise = new Promise((resolve) => {
      resolveEmptyAlbum = resolve;
    });

    axios.defaults.adapter = vi.fn(async (config) => {
      const parsed = new URL(axios.getUri(config), 'http://localhost');
      if (parsed.pathname === '/api/photos') {
        return adapterResponse(config, { photos: [], total: 0 });
      }
      if (parsed.pathname === '/api/albums/alb_full') {
        return adapterResponse(config, { album: albums[0], photos: fullPhotos });
      }
      if (parsed.pathname === '/api/albums/alb_empty') {
        await emptyAlbumPromise;
        return adapterResponse(config, { album: albums[1], photos: [] });
      }
      return adapterResponse(config, {}, 404);
    });

    const { container } = renderBooth({ initialMode: 'meme', initialStage: 'capture', albums });
    fireEvent.click(container.querySelector('[data-pose-picker-trigger="true"]'));
    fireEvent.click(screen.getByRole('tab', { name: /Library/i }));
    fireEvent.click(screen.getByRole('button', { name: /Albums/i }));

    expect(screen.getByText('Choose an album above to browse its photos.')).toBeInTheDocument();

    const albumSelect = screen.getByLabelText('Album');
    fireEvent.change(albumSelect, { target: { value: 'alb_full' } });
    await waitFor(() => {
      expect(screen.getByText('Previewing 7 photos')).toBeInTheDocument();
    });

    // Zero-match search inside album shows recovery action
    const searchInput = screen.getByRole('searchbox');
    fireEvent.change(searchInput, { target: { value: 'zzznomatch' } });
    expect(screen.getByText(/No photos match/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('Party Shot 1')).toBeInTheDocument();

    // Switching to another album clears stale "Previewing 7 photos" immediately while loading
    fireEvent.change(albumSelect, { target: { value: 'alb_empty' } });
    expect(screen.queryByText('Previewing 7 photos')).not.toBeInTheDocument();
    expect(screen.getByText('Loading album photos…')).toBeInTheDocument();

    await act(async () => {
      resolveEmptyAlbum();
    });
    await waitFor(() => {
      expect(screen.getByText('This album is empty')).toBeInTheDocument();
    });

    // Choosing blank "Select an album…" option clears selection instead of snapping back
    fireEvent.change(albumSelect, { target: { value: '' } });
    expect(albumSelect).toHaveValue('');
    expect(screen.getByText('Choose an album above to browse its photos.')).toBeInTheDocument();
  });

  it('pins upload delete Undo toast outside drawer scroll body and pauses its 15s timer on focus/hover', async () => {
    mockCameraCanvasAndImages();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:http://localhost/undo-me');
    URL.revokeObjectURL = vi.fn();
    vi.useFakeTimers();

    try {
      const { container } = renderBooth({ initialMode: 'meme', initialStage: 'capture' });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      fireEvent.click(container.querySelector('[data-pose-picker-trigger="true"]'));
      fireEvent.click(screen.getByRole('tab', { name: 'Uploads' }));
      fireEvent.change(screen.getByLabelText('Upload custom meme images'), {
        target: { files: [new File(['abc'], 'keep_me.jpg', { type: 'image/jpeg' })] },
      });
      expect(screen.getAllByText('keep me').length).toBeGreaterThan(0);

      fireEvent.click(screen.getByRole('button', { name: /Remove keep me/i }));
      const pinnedRegion = container.querySelector('[data-drawer-pinned-notice="true"]');
      const scrollBody = container.querySelector('[data-drawer-scroll-body="true"]');
      expect(pinnedRegion).not.toBeNull();
      expect(scrollBody.contains(pinnedRegion)).toBe(false);

      const undoBtn = screen.getByRole('button', { name: 'Undo' });
      expect(pinnedRegion.contains(undoBtn)).toBe(true);

      // Still present past the old 6s cutoff
      await act(async () => {
        await vi.advanceTimersByTimeAsync(7000);
      });
      expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();

      // Focusing Undo pauses the 15s timer indefinitely while hovered/focused
      fireEvent.focus(undoBtn);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20000);
      });
      expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();

      // Clicking Undo restores the uploaded item cleanly
      fireEvent.click(undoBtn);
      expect(screen.getAllByText('keep me').length).toBeGreaterThan(0);
      expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:http://localhost/undo-me');
    } finally {
      vi.useRealTimers();
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('preserves persisted style draft in localStorage across reload mount until Use last setup restores it', async () => {
    mockCameraCanvasAndImages();
    localStorage.setItem(
      'photostudio:booth-setup-prefs:v1',
      JSON.stringify({
        mode: 'meme',
        playersMode: 'solo',
        showDuoGuide: true,
        shotCount: 1,
        picSource: 'builtin',
        countdownSec: 0,
        hasCompletedSetup: true,
      })
    );
    const savedDraft = {
      queuedMemeIds: ['solo_cat_tearful_thumbs_up'],
      presetId: 'vintage',
      intensity: 65,
      frameTheme: 'midnight_film',
      layout: 'vertical_strip',
      showCaptions: false,
      selectedAlbumId: 'alb_keep',
    };
    localStorage.setItem('photostudio:booth-session-draft:v1', JSON.stringify(savedDraft));

    const { container } = renderBooth({ initialMode: 'classic', initialStage: 'setup' });

    // Even after reload hydration runs in setup, saved style fields must NOT be clobbered to defaults
    await waitFor(() => {
      const current = JSON.parse(localStorage.getItem('photostudio:booth-session-draft:v1') || '{}');
      expect(current).toMatchObject({
        presetId: 'vintage',
        intensity: 65,
        frameTheme: 'midnight_film',
        layout: 'vertical_strip',
        showCaptions: false,
        selectedAlbumId: 'alb_keep',
      });
    });

    // Clicking "Use last setup" restores the filter preset & intensity into live capture and review style
    fireEvent.click(screen.getByRole('button', { name: /Use last setup: Solo 1 Shot \(Off\)/i }));
    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      'Vintage · 65%'
    );

    fireEvent.click(captureBtn);
    await screen.findByAltText('Meme Challenge capture preview');
    fireEvent.click(screen.getByRole('tab', { name: 'Frame & Layout' }));
    expect(screen.getByRole('button', { name: /Midnight Film/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: /Vertical Strip/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('switch', { name: /Badges & Captions/i })).toHaveAttribute(
      'aria-checked',
      'false'
    );
  });

  it('uses compact mobile Review preview, hides Compare when unavailable, keeps Save + Retake upfront, and organizes Album, Frame & Layout, and Filters into expandable mobile sections while preserving desktop tabs', async () => {
    mockCameraCanvasAndImages();
    const { container } = renderBooth({
      initialMode: 'meme',
      initialStage: 'capture',
      albums: [
        {
          id: 'alb_rev_1',
          title: 'Grad Night',
          description: null,
          customDate: null,
          coverPhotoId: null,
          coverThumbnailUrl: null,
          sortPreference: 'date_taken_desc',
          photoCount: 2,
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    fireEvent.click(captureBtn);

    const previewImg = await screen.findByAltText('Meme Challenge capture preview');
    const previewFrame = container.querySelector('[data-review-preview-frame="true"]');

    // 1. Unified viewport-locked Stationery Folio + full-height desktop preview + internal right-rail scroll
    const reviewLayout = container.querySelector('[data-review-layout="true"]');
    const previewStickyCol = container.querySelector('[data-review-preview-sticky="true"]');
    const sidebar = container.querySelector('[data-review-sidebar="true"]');
    const stageMetaRow = container.querySelector('[data-review-stage-meta="true"]');
    const zoomTrigger = container.querySelector('[data-review-zoom-trigger="true"]');
    expect(reviewLayout.className).toContain('rounded-[24px]');
    expect(reviewLayout.className).toContain('border-2');
    expect(reviewLayout.className).toContain('border-[#C43670]');
    expect(reviewLayout.className).toContain('shadow-[0_4px_0_#C43670]');
    expect(reviewLayout.className).toContain('lg:overflow-hidden');
    expect(reviewLayout.className.split(/\s+/)).not.toContain('overflow-hidden');
    expect(sidebar.className).toContain('lg:overflow-y-auto');
    expect(sidebar.className).toContain('lg:h-full');
    expect(sidebar.className).toContain('lg:min-h-0');
    expect(sidebar).not.toContainElement(previewStickyCol);
    expect(previewFrame.className).toContain('max-h-[34dvh]');
    expect(previewFrame.className).toContain('lg:flex-1');
    expect(previewFrame.className).toContain('lg:max-h-none');
    expect(previewFrame.className).toContain('bg-transparent');
    expect(previewFrame.className).not.toContain('bg-[#1E1E20]');
    expect(previewFrame.contains(zoomTrigger)).toBe(false);
    expect(stageMetaRow.contains(zoomTrigger)).toBe(true);
    expect(previewImg.className).toContain('max-h-[31dvh]');
    expect(previewImg.className).toContain('[@media(max-width:1023px)_and_(max-height:640px)]:max-h-[25dvh]');
    expect(previewImg.className).toContain('lg:max-h-full');
    expect(previewImg.className).toContain('h-auto');
    expect(previewImg.className).toContain('w-auto');
    expect(previewImg.className).toContain('object-contain');
    // Friendly completion heading replaces raw specs as main heading and quiets Inspector tabs
    expect(screen.getByRole('heading', { name: 'Your Meme Photo Is Ready!' })).toBeInTheDocument();
    expect(previewStickyCol.contains(container.querySelector('[data-capture-specs="true"]'))).toBe(true);
    const customizeTab = screen.getByRole('tab', { name: 'Frame & Layout' });
    const filtersTab = screen.getByRole('tab', { name: 'Filters' });
    expect(customizeTab).toHaveAttribute('aria-selected', 'false');
    expect(filtersTab).toHaveAttribute('aria-selected', 'false');
    expect(container.querySelector('[data-review-panel-collapse]')).toHaveAttribute(
      'data-review-panel-collapse',
      'closed'
    );
    expect(customizeTab.className).not.toContain('bg-[#F3CC97]');

    // Open desktop Frame & Layout -> takes over right sidebar, change Layout/Frame/Filter -> Cancel reverts & returns
    const controlsDeck = container.querySelector('[data-booth-controls-deck="true"]');
    expect(controlsDeck.className).not.toContain('lg:hidden');
    fireEvent.click(customizeTab);
    expect(customizeTab).toHaveAttribute('aria-selected', 'true');
    expect(controlsDeck.className).toContain('lg:hidden');
    expect(screen.getByRole('button', { name: 'Side-by-Side' }).className).not.toContain('bg-[#F3CC97]');
    fireEvent.click(screen.getByRole('button', { name: 'Vertical Strip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Midnight Film' }));
    fireEvent.click(filtersTab);
    fireEvent.click(screen.getByRole('button', { name: 'Vintage' }));
    expect(container.querySelector('[data-capture-specs="true"]')).toHaveTextContent('Vintage');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(controlsDeck.className).not.toContain('lg:hidden');
    expect(customizeTab).toHaveAttribute('aria-selected', 'false');
    expect(filtersTab).toHaveAttribute('aria-selected', 'false');
    expect(container.querySelector('[data-review-panel-collapse]')).toHaveAttribute(
      'data-review-panel-collapse',
      'closed'
    );
    await waitFor(() => {
      expect(container.querySelector('[data-capture-specs="true"]')).toHaveTextContent('Original');
    });
    // Done keeps changes and closes panel
    fireEvent.click(customizeTab);
    expect(screen.getByRole('button', { name: 'Side-by-Side' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Classic Cream' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(container.querySelector('[data-review-panel-collapse]')).toHaveAttribute(
      'data-review-panel-collapse',
      'closed'
    );
    expect(container.querySelector('[data-mobile-review-disclosure="customize"]')).toHaveTextContent(
      'Classic Cream'
    );

    // 2. Compare bar hidden when filter is Original (comparison unavailable)
    expect(container.querySelector('[data-review-compare-bar="true"]')).toBeNull();

    // Save and Retake remain available outside the scrolling tools.
    const primaryCard = container.querySelector('[data-review-primary-card="true"]');
    const recessedInspector = container.querySelector('[data-review-recessed-panel="true"]');
    expect(primaryCard.className).toContain('shadow-[0_3px_0_rgba(196,54,112,0.16)]');
    expect(recessedInspector.className).toContain('shadow-[inset_0_3px_0_rgba(155,86,114,0.16)]');
    const primaryRow = screen.getByRole('group', { name: 'Review actions' });
    expect(sidebar).not.toContainElement(primaryRow);
    expect(primaryRow.contains(screen.getByRole('button', { name: 'Save to Library' }))).toBe(true);
    expect(primaryRow.contains(screen.getByRole('button', { name: 'Retake' }))).toBe(true);

    // 4. Mobile expandable disclosures start collapsed and operate as a single-open accordion
    const albumToggle = container.querySelector('[data-mobile-review-disclosure="album"]');
    const customizeToggle = container.querySelector('[data-mobile-review-disclosure="customize"]');
    const filtersToggle = container.querySelector('[data-mobile-review-disclosure="filters"]');
    expect(albumToggle).toHaveAttribute('aria-expanded', 'false');
    expect(customizeToggle).toHaveAttribute('aria-expanded', 'false');
    expect(filtersToggle).toHaveAttribute('aria-expanded', 'false');
    expect(albumToggle).toHaveTextContent('Library Only');
    expect(filtersToggle).toHaveTextContent('Original');

    // Expand Album, pick Grad Night -> header pill updates and Save CTA reflects album
    fireEvent.click(albumToggle);
    expect(albumToggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.change(screen.getByLabelText('Album'), { target: { value: 'alb_rev_1' } });
    expect(albumToggle).toHaveTextContent('Grad Night');
    expect(screen.getByRole('button', { name: /Save to Library · Grad Night/i })).toBeInTheDocument();

    // Expanding Frame & Layout closes Album; expanding Filters closes Frame & Layout
    fireEvent.click(customizeToggle);
    expect(customizeToggle).toHaveAttribute('aria-expanded', 'true');
    expect(albumToggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(filtersToggle);
    expect(filtersToggle).toHaveAttribute('aria-expanded', 'true');
    expect(customizeToggle).toHaveAttribute('aria-expanded', 'false');

    // Applying Vintage reveals Compare bar with enabled Hold to compare and updates Filters summary pill
    fireEvent.click(screen.getByRole('button', { name: 'Vintage' }));
    const compareBar = container.querySelector('[data-review-compare-bar="true"]');
    expect(compareBar).not.toBeNull();
    expect(compareBar.querySelector('[data-compare-original="true"]')).not.toBeDisabled();
    expect(filtersToggle).toHaveTextContent(/Vintage · 100%/i);

    // Desktop tablist remains preserved alongside mobile disclosures
    expect(screen.getByRole('tablist', { name: 'Meme review inspector' })).toBeInTheDocument();
  });

  it('simplifies Meme Capture toolbar, groups Options and Help under More with consistent styling, expands filter name width, and offsets Duo P1/P2 badges below toolbar', async () => {
    mockCameraCanvasAndImages();
    const { container } = renderBooth({ initialMode: 'meme', initialStage: 'capture' });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    const actionTray = container.querySelector('[data-camera-action-tray="true"]');
    expect(actionTray).not.toBeNull();

    // Standalone icon-only Help is removed from the top camera tray
    expect(actionTray.querySelector('[data-booth-help-trigger="true"]')).toBeNull();

    // Timer, Mirror, Filters, Flip, and uniformly styled More trigger sit in the tray without heavy sticker shadows
    const moreBtn = actionTray.querySelector('[data-meme-setup-trigger="true"]');
    expect(moreBtn).not.toBeNull();
    expect(moreBtn).toHaveTextContent('More');
    expect(moreBtn.className).toContain('rounded-xl');
    expect(moreBtn.className).not.toContain('shadow-[0_2px_0_#C43670]');
    expect(moreBtn.className).not.toContain('border-2');

    // Active filter name avoids cramped 54px truncation
    const filtersTrigger = actionTray.querySelector('[data-filters-drawer-trigger="true"]');
    const filterLabelSpan = filtersTrigger.querySelector('span');
    expect(filterLabelSpan.className).not.toContain('max-w-[54px]');
    expect(filterLabelSpan.className).toContain('max-w-[104px]');

    // Opening More reveals Session Options including Duo toggle and labeled Booth Guide & Shortcuts
    fireEvent.click(moreBtn);
    expect(screen.getByRole('heading', { name: 'Session Options' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Duo (2)' }));

    // Duo P1/P2 badges offset dynamically below --camera-top-controls-inset (never hardcoded top-16)
    const p1Badge = container.querySelector('[data-duo-badge="p1"]');
    const p2Badge = container.querySelector('[data-duo-badge="p2"]');
    expect(p1Badge.className).toContain('--camera-top-controls-inset');
    expect(p2Badge.className).toContain('--camera-top-controls-inset');
    expect(p1Badge.className).not.toContain('top-16');

    // Clicking Booth Guide & Shortcuts opens Photo Booth Guide with Capture shortcuts + kbd keycaps and restores focus to More on close
    fireEvent.click(screen.getByRole('button', { name: /Help: booth guide/i }));
    const helpDialog = screen.getByRole('dialog', { name: 'Photo Booth Guide' });
    expect(helpDialog).toHaveAttribute('data-booth-help-stage', 'capture');
    expect(helpDialog).toHaveAttribute('data-booth-help-mode', 'meme');
    const shortcutsBlock = helpDialog.querySelector('[data-capture-shortcuts="true"]');
    expect(shortcutsBlock).not.toBeNull();
    expect(shortcutsBlock.className).toContain('[@media(hover:hover)_and_(pointer:fine)]:block');
    expect(shortcutsBlock).toHaveTextContent(/Shuffle pose/i);
    expect(shortcutsBlock).toHaveTextContent(/Choose pose/i);
    expect(shortcutsBlock.querySelectorAll('kbd').length).toBeGreaterThanOrEqual(6);
    fireEvent.click(screen.getByRole('button', { name: 'Done, close guide' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Photo Booth Guide' })).not.toBeInTheDocument();
    });
    expect(document.activeElement).toBe(moreBtn);
  });

  it('aligns Capture pose picker controls with Setup (Previous/Next pagination, My Mix hint, tile metadata) and omits Capture shortcuts in Review Help', async () => {
    mockCameraCanvasAndImages();
    const { container } = renderBooth({ initialMode: 'meme', initialStage: 'capture' });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    // Open Choose Pose drawer -> shares Pose source tablist, visible My Mix heart hint, tile badges + metadata, and Previous/Next pagination
    fireEvent.click(container.querySelector('[data-pose-picker-trigger="true"]'));
    expect(screen.getByRole('tablist', { name: 'Pose source' })).toBeInTheDocument();
    const myMixHint = container.querySelector('[data-picker-tab-help="true"]');
    expect(myMixHint).toHaveTextContent(/Tap the heart on any pose to save it to My Mix/i);

    const pagination = container.querySelector('[data-picker-pagination="true"]');
    expect(pagination).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Previous page' })).toHaveTextContent('Previous');
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveTextContent('Next');

    // Selected and unselected tiles share unified badges and metadata subtitles
    expect(container.querySelector('[data-pose-selected-badge="true"]')).not.toBeNull();
    expect(container.querySelector('[data-pose-unselected-badge="true"]')).not.toBeNull();
    expect(container.querySelector('[data-pose-tile="true"]')).toHaveTextContent(/Cat Reactions/i);

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    // Capture -> Review Help omits Capture shortcuts and renders Review shortcuts
    fireEvent.click(captureBtn);
    await screen.findByAltText('Meme Challenge capture preview');
    fireEvent.click(container.querySelector('[data-booth-help-trigger="true"]'));
    const reviewHelp = screen.getByRole('dialog', { name: 'Photo Booth Guide' });
    expect(reviewHelp).toHaveAttribute('data-booth-help-stage', 'review');
    expect(reviewHelp).toHaveAttribute('data-booth-help-mode', 'meme');
    expect(reviewHelp.querySelector('[data-capture-shortcuts="true"]')).toBeNull();
    const reviewShortcuts = reviewHelp.querySelector('[data-review-shortcuts="true"]');
    expect(reviewShortcuts).not.toBeNull();
    expect(reviewShortcuts).toHaveTextContent(/Zoom/i);
    expect(reviewShortcuts).toHaveTextContent(/Save/i);
    expect(reviewShortcuts).toHaveTextContent(/Download/i);
  });

  it('uses captured photo thumbnails in separated Retake a shot panel and supports Z/S/D/1-3 Review shortcuts', async () => {
    vi.useFakeTimers();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/review-polish-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    try {
      mockCameraCanvasAndImages();
      let savedRequests = 0;
      const savedDto = {
        id: 'photo_saved_rev',
        filename: 'photostudio-meme-solo-3strip-2026-12-15-0000.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 2048,
        editedBytes: 0,
        width: 1080,
        height: 1786,
        capturedAt: '2026-12-15T00:00:00.000Z',
        caption: null,
        tags: [],
        isTrashed: false,
        trashedAt: null,
        createdAt: '2026-12-15T00:00:00.000Z',
        updatedAt: '2026-12-15T00:00:00.000Z',
        thumbnailUrl: 'https://cdn.example.com/rev-thumb.webp',
        viewUrl: 'https://cdn.example.com/rev.jpg',
      };
      axios.defaults.adapter = vi.fn(async (config) => {
        const uri = axios.getUri(config);
        const method = config.method?.toUpperCase() || 'GET';
        const parsed = new URL(uri, 'http://localhost');
        if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
          const body = JSON.parse(config.data);
          return adapterResponse(
            config,
            {
              items: [
                {
                  photoId: savedDto.id,
                  filename: body.files[0].filename,
                  mimeType: 'image/jpeg',
                  sizeBytes: body.files[0].sizeBytes,
                  objectKey: `originals/user_maya/${savedDto.id}.jpg`,
                  uploadUrl: 'https://upload.example.com/rev',
                  method: 'POST',
                  headers: {},
                  fields: { api_key: '123', timestamp: '1', public_id: 'rev1', signature: 'sig' },
                  expiresAt: '2026-12-15T01:00:00.000Z',
                },
              ],
            },
            201
          );
        }
        if (uri === 'https://upload.example.com/rev' && method === 'POST') {
          return adapterResponse(config, null, 200);
        }
        if (parsed.pathname === `/api/photos/${savedDto.id}/complete` && method === 'POST') {
          savedRequests += 1;
          return adapterResponse(config, {
            photo: savedDto,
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
        if (parsed.pathname === '/api/photos') {
          return adapterResponse(config, { photos: [] });
        }
        return adapterResponse(config, {}, 404);
      });

      const { container } = renderBooth({ initialMode: 'meme', initialStage: 'capture' });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      const captureBtn = screen.getByRole('button', { name: 'Capture Meme Shot' });
      expect(captureBtn).not.toBeDisabled();

      // Switch to 3-Strip via More -> Session Options
      fireEvent.click(container.querySelector('[data-meme-setup-trigger="true"]'));
      fireEvent.click(screen.getByRole('button', { name: '3-Strip' }));
      fireEvent.click(screen.getByRole('button', { name: 'Done, close session options' }));

      // Run 3-Shot strip capture (advance countdown + intermission cleanly under fake timers)
      fireEvent.click(screen.getByRole('button', { name: 'Start 3-Shot Strip' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(MEME_INTERMISSION_MS + 3000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(MEME_INTERMISSION_MS + 3000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      expect(screen.getByAltText('Meme Challenge capture preview')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Your Meme Strip Is Ready!' })).toBeInTheDocument();

      // Captured shot thumbnails appear in Retake a shot (never replaced by meme actor thumbnails)
      const retake1Btn = container.querySelector('[data-retake-shot-btn="1"]');
      expect(retake1Btn).toHaveAttribute('data-shot-thumb-kind', 'captured');
      expect(retake1Btn.querySelector('img')).toHaveAttribute(
        'src',
        'data:image/jpeg;base64,capturedshotthumb'
      );

      // Mobile Retake a shot disclosure expands & collapses cleanly
      const shotsToggle = container.querySelector('[data-mobile-review-disclosure="shots"]');
      expect(shotsToggle).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(shotsToggle);
      expect(shotsToggle).toHaveAttribute('aria-expanded', 'true');

      // Z opens Zoom; Escape closes Zoom
      fireEvent.keyDown(window, { key: 'z' });
      expect(screen.getByRole('dialog', { name: 'Full-Size Preview' })).toBeInTheDocument();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Full-Size Preview' })).not.toBeInTheDocument();

      // Typing z inside New Album Title input does NOT trigger Zoom shortcut
      fireEvent.click(screen.getByRole('button', { name: 'New Album' }));
      const titleInput = screen.getByLabelText('Album Title');
      fireEvent.keyDown(titleInput, { key: 'z' });
      expect(screen.queryByRole('dialog', { name: 'Full-Size Preview' })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Close new album form' }));

      // D downloads; notice sits inside right sidebar (adjacent to actions)
      fireEvent.keyDown(window, { key: 'd' });
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      const sidebar = container.querySelector('[data-review-sidebar="true"]');
      expect(sidebar.contains(container.querySelector('[data-booth-notice="true"]'))).toBe(true);

      // S saves to Library and updates completion heading
      fireEvent.keyDown(window, { key: 's' });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(savedRequests).toBe(1);
      expect(screen.getByRole('heading', { name: 'Saved to Your Library!' })).toBeInTheDocument();

      // Numeric key "2" enters single-shot retake for Shot #2
      fireEvent.keyDown(window, { key: '2' });
      expect(container.querySelector('[data-retaking-shot-badge="true"]')).toHaveTextContent(
        'Retaking Shot #2'
      );
    } finally {
      vi.useRealTimers();
      anchorClickSpy.mockRestore();
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('animates Shuffle as a 2-second decelerating card-deck mix in both single-shot and pinned multi-shot queues and cancels cleanly mid-mix', async () => {
    // Non-linear convex deceleration schedule totaling exactly 2000ms
    const firstBeatMs = ROULETTE_SPIN_DELAYS_MS[0];
    expect(ROULETTE_SPIN_TOTAL_MS).toBe(2000);
    expect(ROULETTE_SPIN_DELAYS_MS.length).toBeGreaterThanOrEqual(10);
    expect(ROULETTE_SPIN_DELAYS_MS[ROULETTE_SPIN_DELAYS_MS.length - 1]).toBeGreaterThan(
      firstBeatMs
    );
    for (let i = 1; i < ROULETTE_SPIN_DELAYS_MS.length; i += 1) {
      expect(ROULETTE_SPIN_DELAYS_MS[i]).toBeGreaterThanOrEqual(ROULETTE_SPIN_DELAYS_MS[i - 1]);
    }

    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    mockCameraCanvasAndImages();
    vi.useFakeTimers();

    try {
      const { container } = renderBooth({ initialMode: 'meme' });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      // Single-shot Shuffle: layered mixing cards, distinct image cycle, zero linear animate-spin
      const shuffleBtn = screen.getAllByRole('button', { name: 'Shuffle pose' })[0];
      const initialAlt = container
        .querySelector('[data-meme-reference-stage="true"] img')
        ?.getAttribute('alt');

      fireEvent.click(shuffleBtn);

      expect(container.querySelector('[data-roulette-spinning="true"]')).toHaveTextContent(
        'Shuffling…'
      );
      expect(container.querySelector('[data-meme-shuffle-stage="mixing"]')).not.toBeNull();
      expect(container.querySelector('[data-shuffle-card="active"]')).not.toBeNull();
      expect(container.querySelector('[data-shuffle-card="outgoing"]')).not.toBeNull();
      expect(container.querySelector('[data-shuffle-card="underlay"]')).not.toBeNull();
      // First <img> in DOM stays the primary accessible reference image
      expect(container.querySelector('[data-meme-reference-stage="true"] img')).toBe(
        container.querySelector('[data-shuffle-card="active"]')
      );
      expect(shuffleBtn.querySelector('svg')?.className?.baseVal || '').not.toContain(
        'animate-spin'
      );
      expect(shuffleBtn.querySelector('svg')?.getAttribute('class') || '').toContain(
        'meme-shuffle-icon-active'
      );

      const seenAlts = new Set();
      const recordActiveAlt = () => {
        const alt = container
          .querySelector('[data-meme-reference-stage="true"] img')
          ?.getAttribute('alt');
        if (alt) {
          seenAlts.add(alt);
        }
      };

      recordActiveAlt();
      // Compare consecutive cards before checking that the mix lasts the full two seconds.
      for (const delta of [firstBeatMs, 1999 - firstBeatMs]) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(delta);
        });
        expect(container.querySelector('[data-roulette-spinning="true"]')).not.toBeNull();
        expect(container.querySelector('[data-meme-shuffle-stage="mixing"]')).not.toBeNull();
        recordActiveAlt();
      }
      expect(seenAlts.size).toBeGreaterThanOrEqual(2);

      // At exactly 2000ms, mixing ends and enters settle phase
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(container.querySelector('[data-roulette-spinning="true"]')).toBeNull();
      expect(container.querySelector('[data-meme-shuffle-stage="settled"]')).not.toBeNull();
      expect(screen.getAllByRole('button', { name: 'Shuffle pose' })[0]).not.toBeDisabled();
      const settledAlt = container
        .querySelector('[data-meme-reference-stage="true"] img')
        ?.getAttribute('alt');
      expect(settledAlt).not.toBe(initialAlt);

      // Settle pop finishes cleanly back to idle
      await act(async () => {
        await vi.advanceTimersByTimeAsync(280);
      });
      expect(container.querySelector('[data-meme-shuffle-stage="idle"]')).not.toBeNull();

      // Switch to a pinned 3-Shot queue via Setup Wizard and verify Shuffle animates the active slot
      fireEvent.click(screen.getByRole('button', { name: 'Edit Setup' }));
      fireEvent.click(screen.getByRole('button', { name: 'Return to Shots' }));
      fireEvent.click(screen.getByRole('button', { name: '3-Strip' }));
      fireEvent.click(screen.getByRole('button', { name: 'Choose poses' }));
      fireEvent.click(screen.getByRole('button', { name: /Shuffle(?: \d+)? & Continue/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Open Camera' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      const queueStrip = container.querySelector('[data-chosen-queue-strip="true"]');
      expect(queueStrip).not.toBeNull();
      const slot2Btn = queueStrip.querySelector('[data-queue-slot="2"]');
      fireEvent.click(slot2Btn);
      const slot2BeforeAlt = container
        .querySelector('[data-meme-reference-stage="true"] img')
        ?.getAttribute('alt');

      fireEvent.click(screen.getByRole('button', { name: 'Shuffle pose' }));
      expect(container.querySelector('[data-meme-shuffle-stage="mixing"]')).not.toBeNull();
      expect(slot2Btn.className).toContain('ring-2');

      const slot2SeenAlts = new Set();
      slot2SeenAlts.add(
        container.querySelector('[data-meme-reference-stage="true"] img')?.getAttribute('alt')
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(firstBeatMs);
      });
      slot2SeenAlts.add(
        container.querySelector('[data-meme-reference-stage="true"] img')?.getAttribute('alt')
      );
      expect(slot2SeenAlts.size).toBeGreaterThanOrEqual(2);

      // Finish 2000ms mix on slot #2 and verify queue slot commits the new distinct pose
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000 - firstBeatMs);
      });
      expect(container.querySelector('[data-roulette-spinning="true"]')).toBeNull();
      const slot2AfterAlt = container
        .querySelector('[data-meme-reference-stage="true"] img')
        ?.getAttribute('alt');
      expect(slot2AfterAlt).not.toBe(slot2BeforeAlt);
      expect(queueStrip.querySelector('[data-queue-slot="2"]')?.getAttribute('aria-label')).toContain(
        slot2AfterAlt.replace(/^Reference meme:\s*/, '')
      );

      // Switching queue slot mid-shuffle cancels timers cleanly without stuck Shuffling state
      fireEvent.click(screen.getByRole('button', { name: 'Shuffle pose' }));
      expect(container.querySelector('[data-roulette-spinning="true"]')).not.toBeNull();
      fireEvent.click(queueStrip.querySelector('[data-queue-slot="1"]'));
      expect(container.querySelector('[data-roulette-spinning="true"]')).toBeNull();
      expect(container.querySelector('[data-meme-shuffle-stage="idle"]')).not.toBeNull();
    } finally {
      vi.useRealTimers();
      window.matchMedia = originalMatchMedia;
    }
  });
});
