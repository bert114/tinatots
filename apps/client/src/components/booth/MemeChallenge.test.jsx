import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEME_INTERMISSION_MS, PhotoBoothView } from './PhotoBoothView';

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
      <PhotoBoothView {...props} />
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
  it('switches Classic Booth -> Meme Challenge without restarting camera, loads photo-style Solo/Duo packs + P1|P2 guide, supports batch upload randomization, Chosen Mix, Library, and Albums', async () => {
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
      const onModeChange = vi.fn();
      const { container, unmount } = renderBooth({ albums: [sampleAlbum], onModeChange });

      const classicCaptureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
      await waitFor(() => expect(classicCaptureBtn).not.toBeDisabled());
      expect(getUserMediaMock).toHaveBeenCalledTimes(1);

      // Switch to Meme Challenge -> camera stays warm, camera-dominant sm+ grid + docked mobile reference strip
      fireEvent.click(screen.getByRole('button', { name: 'Meme Challenge' }));
      expect(onModeChange).toHaveBeenCalledWith('meme');
      expect(getUserMediaMock).toHaveBeenCalledTimes(1);
      const splitStage = container.querySelector('[data-meme-split-stage="true"]');
      expect(splitStage).not.toBeNull();
      expect(splitStage.className).toContain('sm:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]');
      expect(splitStage.className.split(/\s+/)).not.toContain('grid-cols-2');
      expect(container.querySelector('[data-mobile-docked-reference="true"]')).not.toBeNull();
      expect(screen.queryByRole('button', { name: /Spin Random/i })).not.toBeInTheDocument();
      expect(screen.getByAltText(/Reference meme: Suspicious Side-Eye/i)).toBeInTheDocument();
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'Built-in · 6'
      );

      // Mobile docked reference strip expands on tap and collapses cleanly via Collapse button
      const refStage = container.querySelector('[data-meme-reference-stage="true"]');
      expect(refStage).toHaveAttribute('data-mobile-pip-expanded', 'false');
      fireEvent.click(screen.getByRole('button', { name: 'Expand reference meme' }));
      expect(refStage).toHaveAttribute('data-mobile-pip-expanded', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Collapse reference meme' }));
      expect(refStage).toHaveAttribute('data-mobile-pip-expanded', 'false');

      // Mobile live controls bar stays single-row zero-overflow grid with cycle timer and hidden mobile filter pill
      const liveBar = container.querySelector('[data-live-controls-bar="true"]');
      expect(liveBar.className).toContain('grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]');
      const activeFilterPill = container.querySelector('[data-active-filter-pill="true"]');
      expect(activeFilterPill.className).toContain('hidden');
      expect(activeFilterPill.className).toContain('sm:inline-flex');
      const mobileTimerBtn = screen.getByRole('button', { name: /Countdown timer: Off\. Tap to cycle/i });
      fireEvent.click(mobileTimerBtn);
      expect(screen.getByRole('button', { name: /Countdown timer: 3s\. Tap to cycle/i })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Off' }));

      // P0 Desktop guard: at >=1024px, Deck never traps desktop in aria-modal;
      // on mobile (<1024px), bottom sheet opens, moves focus inside, traps Tab, restores focus on Escape,
      // and auto-closes cleanly when resized back to desktop (>= 1024px)
      const originalInnerWidth = window.innerWidth;
      const deckTrigger = screen.getByRole('button', { name: 'Deck' });
      const drawer = container.querySelector('#meme-deck-drawer');
      try {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
        fireEvent.click(deckTrigger);
        expect(drawer).toHaveAttribute('data-mobile-sheet-open', 'false');
        expect(drawer).not.toHaveAttribute('aria-modal');

        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
        deckTrigger.focus();
        fireEvent.click(deckTrigger);
        expect(drawer).toHaveAttribute('data-mobile-sheet-open', 'true');
        expect(drawer).toHaveAttribute('role', 'dialog');
        expect(drawer).toHaveAttribute('aria-modal', 'true');
        const doneBtn = screen.getByRole('button', { name: 'Done' });
        expect(document.activeElement).toBe(doneBtn);
        // Shift+Tab from first focusable wraps inside drawer instead of escaping
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(drawer.contains(document.activeElement)).toBe(true);
        expect(document.activeElement).not.toBe(doneBtn);
        // Escape closes drawer and returns focus to Deck trigger
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(drawer).toHaveAttribute('data-mobile-sheet-open', 'false');
        expect(drawer).not.toHaveAttribute('role', 'dialog');
        await waitFor(() => expect(document.activeElement).toBe(deckTrigger));

        // Resizing from mobile -> desktop (>= 1024px) auto-closes the modal sheet so Space capture keeps working
        fireEvent.click(deckTrigger);
        expect(drawer).toHaveAttribute('aria-modal', 'true');
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
        fireEvent(window, new Event('resize'));
        expect(drawer).toHaveAttribute('data-mobile-sheet-open', 'false');
        expect(drawer).not.toHaveAttribute('aria-modal');
      } finally {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
      }

      // Redundant Change Meme button and duplicate sidebar deck count are removed
      expect(screen.queryByRole('button', { name: 'Change meme deck' })).not.toBeInTheDocument();
      expect(container.querySelector('[data-active-deck-count="true"]')).toBeNull();

      // "All" pack pill meets >=44px width touch target and centering
      const allPackPill = screen.getByRole('button', { name: 'All' });
      expect(allPackPill.className).toContain('min-w-11');
      expect(allPackPill.className).toContain('justify-center');

      // Filter Reset link uses accessible Deep Berry Ink (#6B1B3D, 8.74:1 on #FBD9E5) and explicit min-w-11
      fireEvent.click(screen.getByRole('tab', { name: 'Filters' }));
      fireEvent.click(screen.getByRole('button', { name: /Warm/i }));
      fireEvent.change(screen.getByLabelText('Filter Intensity'), { target: { value: '60' } });
      const resetIntensityBtn = screen.getByRole('button', {
        name: 'Reset filter intensity to 100%',
      });
      expect(resetIntensityBtn.className).toContain('text-[#6B1B3D]');
      expect(resetIntensityBtn.className).toContain('min-w-11');
      expect(resetIntensityBtn.className).not.toContain('text-[#C43670]');
      fireEvent.click(screen.getByRole('button', { name: 'Original' }));
      fireEvent.click(screen.getByRole('tab', { name: 'Meme Deck' }));

      // Session setup collapses into compact trigger + popover (Solo · 1 Shot)
      expect(screen.queryByRole('button', { name: 'Duo (2)' })).not.toBeInTheDocument();
      const setupTrigger = screen.getByRole('button', { name: /Session setup:.*Solo · 1 Shot/i });
      fireEvent.click(setupTrigger);
      expect(screen.getByRole('dialog', { name: 'Session Setup' })).toBeInTheDocument();

      // Switch to Duo -> Duo Photo Reactions pack loads + P1|P2 guide toggles cleanly inside popover
      fireEvent.click(screen.getByRole('button', { name: 'Duo (2)' }));
      expect(screen.getByAltText(/Reference meme: Pointing Standoff/i)).toBeInTheDocument();
      expect(container.querySelector('[data-duo-framing-guide="true"]')).not.toBeNull();
      expect(setupTrigger).toHaveTextContent('Duo · 1 Shot');

      const guideToggle = screen.getByRole('button', { name: /Duo P1 \| P2 Guide/i });
      expect(guideToggle.className).toContain('bg-[#F3CC97]');
      fireEvent.click(guideToggle);
      expect(container.querySelector('[data-duo-framing-guide="true"]')).toBeNull();
      fireEvent.click(guideToggle);
      expect(container.querySelector('[data-duo-framing-guide="true"]')).not.toBeNull();

      // Escape closes setup popover and restores focus to setup trigger
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Session Setup' })).not.toBeInTheDocument();
      await waitFor(() => expect(document.activeElement).toBe(setupTrigger));

      // Non-destructive browsing: switching to empty Uploads tab keeps staged meme intact on stage!
      const uploadsTab = screen.getByRole('tab', { name: 'Uploads' });
      fireEvent.click(uploadsTab);
      expect(uploadsTab).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByAltText(/Reference meme: Pointing Standoff/i)).toBeInTheDocument();

      // Upload dropzone flattens nested border-2
      const dropzone = container.querySelector('[data-upload-dropzone="true"]');
      expect(dropzone.className).not.toContain('border-2');
      expect(
        screen.getByRole('button', { name: 'Upload Meme Photos (Multi-Select)' }).className
      ).not.toContain('border-2');

      const fileInput = screen.getByLabelText('Upload custom meme images');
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
        fireEvent.click(screen.getByRole('button', { name: 'Roll random meme' }));
        const img = container.querySelector('[data-meme-reference-stage="true"] img');
        expect(allowedUploadAlts.has(img.getAttribute('alt'))).toBe(true);
      }

      // Clear All uses #6B1B3D contrast, opens alertdialog with aria-describedby focusing Keep Uploads,
      // and Escape dismisses ONLY Clear All (leaving mobile drawer open) and restores focus to Clear All
      const clearAllBtn = screen.getByRole('button', { name: 'Clear All' });
      expect(clearAllBtn.className).toContain('text-[#6B1B3D]');
      expect(clearAllBtn.className).not.toContain('text-[#C43670]');
      try {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
        fireEvent.click(screen.getByRole('button', { name: 'Deck' }));
        expect(container.querySelector('#meme-deck-drawer')).toHaveAttribute(
          'data-mobile-sheet-open',
          'true'
        );
        fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
        const clearAllDialog = screen.getByRole('alertdialog', {
          name: 'Confirm clear all uploads',
        });
        expect(clearAllDialog).toBeInTheDocument();
        expect(clearAllDialog).toHaveAttribute('aria-describedby');
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep Uploads' }));
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
        expect(container.querySelector('#meme-deck-drawer')).toHaveAttribute(
          'data-mobile-sheet-open',
          'true'
        );
        await waitFor(() =>
          expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear All' }))
        );
        fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
        fireEvent.click(screen.getByRole('button', { name: 'Keep Uploads' }));
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
        await waitFor(() =>
          expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear All' }))
        );
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(container.querySelector('#meme-deck-drawer')).toHaveAttribute(
          'data-mobile-sheet-open',
          'false'
        );
      } finally {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
      }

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
      fireEvent.click(screen.getByRole('button', { name: 'Use Pool' }));
      expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
        'My Mix · 2'
      );

      // Load an Album inside the Library tab -> Album: Trip Memes · 2
      fireEvent.click(screen.getByRole('tab', { name: 'Library' }));
      fireEvent.click(screen.getByRole('button', { name: /Albums \(1\)/i }));
      fireEvent.click(screen.getByRole('button', { name: /Trip Memes/i }));
      await waitFor(() => {
        expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
          'Album: Trip Memes · 2'
        );
      });
      expect(screen.getByAltText('Reference meme: funny face 1')).toBeInTheDocument();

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
      renderBooth({ initialMode: 'meme' });
      const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
      await waitFor(() => expect(captureBtn).not.toBeDisabled());

      fireEvent.click(screen.getByRole('tab', { name: 'Uploads' }));
      fireEvent.change(screen.getByLabelText('Upload custom meme images'), {
        target: {
          files: [
            new File(['bytes-1'], 'meme_one.jpg', { type: 'image/jpeg' }),
            new File(['bytes-2'], 'meme_two.png', { type: 'image/png' }),
          ],
        },
      });

      fireEvent.click(screen.getByRole('button', { name: 'Save Set as Album' }));
      expect(screen.getByText(/counts toward your 5 GB storage/i)).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Album Name'), {
        target: { value: 'Friday Meme Deck' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save Album' }));

      await waitFor(() => {
        expect(
          screen.getByText('Saved 2 memes to album "Friday Meme Deck".')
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

    // Active Labels: On toggle uses standardized #F3CC97 (never invisible #FBD9E5 on #FBD9E5 card)
    const labelsToggle = screen.getByRole('button', { name: 'Labels: On' });
    expect(labelsToggle.className).toContain('bg-[#F3CC97]');
    expect(labelsToggle.className).not.toContain('bg-[#FBD9E5]');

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

    fireEvent.click(screen.getByRole('button', { name: 'Save to Library' }));
    await waitFor(() => {
      expect(screen.getByText('Saved to your library.')).toBeInTheDocument();
    });
    expect(presignFilename).toMatch(/^photostudio-meme-solo-1shot-.*\.jpg$/);

    // Post-save: MemeReviewControls sit cleanly inside Frame & Layout sidebar tab,
    // and editing layout after saving arms the Take Another discard guard
    expect(screen.getByRole('tab', { name: 'Frame & Layout' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(container.querySelector('[data-meme-review-controls="true"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Side-by-Side' }));
    expect(screen.getByRole('button', { name: 'Save New Copy' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Take Another' }));
    expect(
      screen.getByText('Discard your unsaved layout, frame, or filter edits?')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep Photo' }));

    // Switching to Filters tab in Meme Review exposes Vintage + Hold to Compare Original
    fireEvent.click(screen.getByRole('tab', { name: 'Filters' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vintage' }));
    expect(screen.getByRole('button', { name: 'Hold to Compare Original' })).toBeInTheDocument();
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

      // Switch to 3-Strip inside setup popover -> timer jumps to 3s, Off disables, Roulette uses #F3CC97
      fireEvent.click(screen.getByRole('button', { name: '3-Strip' }));
      expect(setupTrigger).toHaveTextContent('Duo · 3-Strip · Roulette');
      const rouletteBtn = screen.getByRole('button', { name: 'Meme Roulette' });
      expect(rouletteBtn.className).toContain('bg-[#F3CC97]');
      expect(rouletteBtn.className).not.toContain('bg-[#F283AF]');
      fireEvent.click(screen.getByRole('button', { name: 'Close session setup' }));
      expect(screen.getByRole('button', { name: 'Off' })).toBeDisabled();
      expect(screen.getByRole('button', { name: '3s' })).toHaveAttribute('aria-pressed', 'true');

      // Upload 3 custom meme photos -> Active Deck becomes Uploads · 3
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
      expect(container.querySelector('[data-strip-intermission="true"]')).not.toBeNull();

      // Pressing Escape after Shot #1 opens confirmation and focuses Resume Strip;
      // a second Escape safely dismisses confirmation WITHOUT discarding Shot #1 (stays paused)
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(container.querySelector('[data-strip-cancel-confirm="true"]')).not.toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Resume Strip' }));
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(container.querySelector('[data-strip-cancel-confirm="true"]')).toBeNull();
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
      const retake2Btn = screen.getByRole('button', { name: new RegExp(`Retake #2.*${shot2Alt}`, 'i') });
      expect(retake2Btn.querySelector('img')).not.toBeNull();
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
      fireEvent.click(screen.getByRole('button', { name: 'Close session setup' }));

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
      expect(screen.getByText('No memes in Uploads yet')).toBeInTheDocument();
    });
    expect(container.querySelector('[data-deck-scope-badge="true"]')).toHaveTextContent(
      'Uploads · 0'
    );
    expect(container.querySelector('[data-meme-reference-stage="true"] img')).toBeNull();
  });
});
