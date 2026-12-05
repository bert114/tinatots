import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatQuickStartLabel,
  getBoothSetupSteps,
  loadBoothSetupPreferences,
  saveBoothSetupPreferences,
} from '../../lib/booth-setup-storage';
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

function mockWorkingCameraAndCanvas() {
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

  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1280);
  vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(720);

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

function makeLibPhoto(id, filename) {
  return {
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
  };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  globalThis.Image = originalImage;
  globalThis.fetch = originalFetch;
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('booth-setup-storage helpers', () => {
  it('computes dynamic step lists for Classic (2), Meme Solo (6), and Meme Duo (7)', () => {
    expect(getBoothSetupSteps({ mode: 'classic', playersMode: 'solo' })).toEqual([
      'mode',
      'timer',
    ]);
    expect(getBoothSetupSteps({ mode: 'meme', playersMode: 'solo' })).toEqual([
      'mode',
      'players',
      'shots',
      'pick_pics',
      'preview',
      'timer',
    ]);
    expect(getBoothSetupSteps({ mode: 'meme', playersMode: 'duo' })).toEqual([
      'mode',
      'players',
      'duo_guide',
      'shots',
      'pick_pics',
      'preview',
      'timer',
    ]);
  });

  it('persists valid preferences including shotCount/picSource and safely falls back on corrupt storage values', () => {
    localStorage.setItem('photostudio:booth-setup-prefs:v1', '{invalid-json');
    expect(loadBoothSetupPreferences()).toEqual({
      mode: 'classic',
      playersMode: 'solo',
      showDuoGuide: true,
      shotCount: 1,
      picSource: 'builtin',
      countdownSec: 0,
      hasCompletedSetup: false,
    });

    saveBoothSetupPreferences({
      mode: 'meme',
      playersMode: 'duo',
      showDuoGuide: false,
      shotCount: 3,
      picSource: 'library',
      countdownSec: 5,
      hasCompletedSetup: true,
    });

    const loaded = loadBoothSetupPreferences();
    expect(loaded).toEqual({
      mode: 'meme',
      playersMode: 'duo',
      showDuoGuide: false,
      shotCount: 3,
      picSource: 'library',
      countdownSec: 5,
      hasCompletedSetup: true,
    });
    expect(formatQuickStartLabel(loaded)).toBe('Use last setup: Duo 3-Strip (5s)');
  });
});

describe('PhotoBoothView guided pre-capture setup wizard', () => {
  it('keeps the camera off during setup and guides Classic Booth in 2 single-choice steps', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    const { container } = renderBooth();

    expect(container.querySelector('[data-booth-setup-wizard="true"]')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Pick a booth mode' })).toBeInTheDocument();
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 1 of 2'
    );
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Pressing Space during setup never triggers capture
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Step 1 -> pick Classic Booth -> auto-advances to Step 2 (Timer) and focuses heading
    fireEvent.click(container.querySelector('[data-setup-option="mode:classic"]'));
    const timerHeading = screen.getByRole('heading', { name: 'Set a timer' });
    expect(timerHeading).toBeInTheDocument();
    expect(document.activeElement).toBe(timerHeading);
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 2 of 2'
    );
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Step 2 -> pick 3 Seconds -> launches fullscreen live camera with 3s selected and persists prefs
    fireEvent.click(container.querySelector('[data-setup-option="timer:3"]'));

    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).not.toBeNull();
    expect(document.body.style.overflow).toBe('hidden');
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-timer-pill="true"]')).toHaveTextContent('3s');
    expect(loadBoothSetupPreferences()).toEqual({
      mode: 'classic',
      playersMode: 'solo',
      showDuoGuide: true,
      shotCount: 1,
      picSource: 'builtin',
      countdownSec: 3,
      hasCompletedSetup: true,
    });
  });

  it('guides Meme Challenge Solo 1-Shot (6 steps), paginates Step 4 photo grid 5 per page, shows selected preview on Step 5, and supports Back + breadcrumb navigation', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    const onModeChange = vi.fn();
    const { container } = renderBooth({ onModeChange });

    // Step 1: pick Meme Challenge -> Players (Step 2 of 6)
    fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    expect(onModeChange).toHaveBeenCalledWith('meme');
    expect(screen.getByRole('heading', { name: 'How many people?' })).toBeInTheDocument();
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 2 of 6'
    );

    // Back returns to Step 1 with Meme Challenge highlighted
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(container.querySelector('[data-setup-option="mode:meme"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Meme -> Solo -> 1 Shot -> Step 4 renders a 5-per-page photo preview grid
    fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    fireEvent.click(container.querySelector('[data-setup-option="players:solo"]'));
    expect(screen.getByRole('heading', { name: 'How many shots?' })).toBeInTheDocument();
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 3 of 6'
    );

    fireEvent.click(container.querySelector('[data-setup-option="shots:1"]'));
    expect(screen.getByRole('heading', { name: 'Pick a photo to copy' })).toBeInTheDocument();
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 4 of 6'
    );
    expect(container.querySelector('[data-setup-stats-summary="true"]')).toBeNull();
    // Paginates 5 photo preview tiles per page (6 solo_photos -> 5 on Page 1, 1 on Page 2)
    expect(container.querySelectorAll('[data-setup-pic-tile]')).toHaveLength(5);
    expect(container.querySelectorAll('[data-setup-pic-picker="true"] img')).toHaveLength(5);
    expect(container.querySelector('[data-setup-page-indicator="true"]')).toHaveTextContent(
      'Page 1 of 2'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(container.querySelectorAll('[data-setup-pic-tile]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-setup-pic-picker="true"] img')).toHaveLength(1);
    expect(container.querySelector('[data-setup-page-indicator="true"]')).toHaveTextContent(
      'Page 2 of 2'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(container.querySelectorAll('[data-setup-pic-tile]')).toHaveLength(5);
    expect(container.querySelectorAll('[data-setup-pic-picker="true"] img')).toHaveLength(5);

    // Picking a single meme advances to Step 5 (Preview) showing the visual preview
    fireEvent.click(container.querySelector('[data-setup-pic-tile="photo_solo_mind_blown"]'));
    expect(screen.getByRole('heading', { name: 'Preview your pose' })).toBeInTheDocument();
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 5 of 6'
    );
    expect(screen.getByAltText('Shot #1: Mind Blown')).toBeInTheDocument();
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Clicking Next: Timer advances to Step 6 (Timer)
    fireEvent.click(container.querySelector('[data-setup-preview-continue="true"]'));
    expect(screen.getByRole('heading', { name: 'Set a timer' })).toBeInTheDocument();
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 6 of 6'
    );
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Clicking breadcrumb chip jumps back to Players step cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Change Solo' }));
    expect(screen.getByRole('heading', { name: 'How many people?' })).toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-setup-option="players:solo"]'));
    fireEvent.click(container.querySelector('[data-setup-option="shots:1"]'));
    fireEvent.click(container.querySelector('[data-setup-pic-tile="photo_solo_mind_blown"]'));
    fireEvent.click(container.querySelector('[data-setup-preview-continue="true"]'));

    // Pick 5s timer -> enters fullscreen 50/50 split capture with "Mind Blown" staged to copy
    fireEvent.click(container.querySelector('[data-setup-option="timer:5"]'));
    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).not.toBeNull();
    const splitStage = container.querySelector('[data-meme-split-stage="true"]');
    expect(splitStage.className).toContain('grid-rows-2');
    expect(splitStage.className).toContain('md:grid-cols-2');
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    expect(screen.getByAltText(/Reference meme: Mind Blown/i)).toBeInTheDocument();
    expect(container.querySelector('[data-timer-pill="true"]')).toHaveTextContent('5s');
  });

  it('guides Meme Duo 3-Strip from PhotoStudio Library & Albums, locks chosen pics in exact order during live capture, and supports live slot swapping', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();

    const sampleAlbum = {
      id: 'album_poses_1',
      title: 'Bestie Poses',
      description: null,
      customDate: null,
      coverPhotoId: null,
      coverThumbnailUrl: null,
      sortPreference: 'date_taken_desc',
      photoCount: 3,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };

    const libRecent = [
      makeLibPhoto('p_recent_1', 'sunset_peace.jpg'),
      makeLibPhoto('p_recent_2', 'coffee_cheers.jpg'),
    ];
    const albumPhotos = [
      makeLibPhoto('p_alb_1', 'jump_pose.jpg'),
      makeLibPhoto('p_alb_2', 'heart_hands.jpg'),
      makeLibPhoto('p_alb_3', 'sunglasses_cool.jpg'),
    ];

    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const parsed = new URL(uri, 'http://localhost');
      if (parsed.pathname === '/api/photos') {
        return adapterResponse(config, { photos: libRecent, total: libRecent.length });
      }
      if (parsed.pathname === '/api/albums/album_poses_1') {
        return adapterResponse(config, { album: sampleAlbum, photos: albumPhotos });
      }
      return adapterResponse(config, {}, 404);
    });

    const { container } = renderBooth({ albums: [sampleAlbum] });

    // Meme -> Duo -> Show P1 | P2 Guide -> 3-Strip -> inline Library tab (Steps 1..5 of 7)
    fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    fireEvent.click(container.querySelector('[data-setup-option="players:duo"]'));
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 3 of 7'
    );
    fireEvent.click(container.querySelector('[data-setup-option="duo_guide:on"]'));
    fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));

    expect(
      screen.getByRole('heading', { name: 'Pick 3 photos in order' })
    ).toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-setup-source-tab="library"]'));
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Recent Photos load inside the stepper; switch to Albums and pick 3 exact album pics in custom order
    await screen.findByText('sunset peace');
    fireEvent.click(screen.getByRole('button', { name: /Albums \(1\)/i }));
    await screen.findByText('jump pose');

    const continueBtn = container.querySelector('[data-setup-continue-pics="true"]');
    expect(continueBtn).toBeDisabled();

    // Renders the 3 album photo preview tiles in the Step 4 grid (no separate shot-order tray)
    expect(container.querySelector('[data-setup-shot-slots="true"]')).toBeNull();
    const albumImgs = container.querySelectorAll('[data-setup-pic-picker="true"] img');
    expect(albumImgs).toHaveLength(3);
    albumImgs.forEach((img) => {
      expect(img).toHaveAttribute('crossorigin', 'anonymous');
    });
    expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
      'Selected: 0/3'
    );

    // Pick #1 = sunglasses cool, #2 = jump pose, #3 = heart hands -> numbered directly on tiles
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_3"]'));
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_1"]'));
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_2"]'));

    expect(container.querySelector('[data-setup-pic-tile="library_p_alb_3"]')).toHaveAttribute(
      'data-shot-number',
      '1'
    );
    expect(container.querySelector('[data-setup-pic-tile="library_p_alb_1"]')).toHaveAttribute(
      'data-shot-number',
      '2'
    );
    expect(container.querySelector('[data-setup-pic-tile="library_p_alb_2"]')).toHaveAttribute(
      'data-shot-number',
      '3'
    );
    expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
      'Selected: 3/3'
    );
    expect(continueBtn).not.toBeDisabled();

    // Tap selected #2 (jump pose) to unselect -> #3 (heart hands) auto-renumbers to #2;
    // then unselect heart hands and re-pick jump pose (#2) and heart hands (#3) cleanly
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_1"]'));
    expect(continueBtn).toBeDisabled();
    expect(container.querySelector('[data-setup-pic-tile="library_p_alb_2"]')).toHaveAttribute(
      'data-shot-number',
      '2'
    );
    expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
      'Selected: 2/3'
    );
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_2"]'));
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_1"]'));
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_2"]'));
    expect(continueBtn).not.toBeDisabled();

    // Advance to Preview step -> visual previews of the 3 chosen photos appear in order
    fireEvent.click(continueBtn);
    expect(screen.getByRole('heading', { name: 'Preview your poses' })).toBeInTheDocument();
    expect(screen.getByAltText('Shot #1: sunglasses cool')).toBeInTheDocument();
    expect(screen.getByAltText('Shot #2: jump pose')).toBeInTheDocument();
    expect(screen.getByAltText('Shot #3: heart hands')).toBeInTheDocument();

    // Advance to Timer -> Off (Instant) must be disabled for 3-Strip
    fireEvent.click(container.querySelector('[data-setup-preview-continue="true"]'));
    expect(container.querySelector('[data-setup-option="timer:0"]')).toBeDisabled();
    fireEvent.click(container.querySelector('[data-setup-option="timer:3"]'));

    // Live Capture opens with Duo guide + chosen queue strip showing exact order #1, #2, #3
    const startStripBtn = await screen.findByRole('button', { name: 'Start 3-Shot Strip' });
    await waitFor(() => expect(startStripBtn).not.toBeDisabled());
    expect(container.querySelector('[data-duo-framing-guide="true"]')).not.toBeNull();

    const queueStrip = container.querySelector('[data-chosen-queue-strip="true"]');
    expect(queueStrip).not.toBeNull();
    expect(queueStrip.querySelector('[data-queue-slot="1"]')).toHaveTextContent('sunglasses cool');
    expect(queueStrip.querySelector('[data-queue-slot="2"]')).toHaveTextContent('jump pose');
    expect(queueStrip.querySelector('[data-queue-slot="3"]')).toHaveTextContent('heart hands');
    expect(screen.getByAltText(/Reference meme: sunglasses cool/i)).toBeInTheDocument();

    // Tapping slot #2 previews Shot #2 ("jump pose") before capture
    fireEvent.click(queueStrip.querySelector('[data-queue-slot="2"]'));
    expect(screen.getByAltText(/Reference meme: jump pose/i)).toBeInTheDocument();

    // Run the 3-shot strip and verify it captures in exact chosen order (#1 sunglasses cool -> #2 jump pose -> #3 heart hands)
    vi.useFakeTimers();
    fireEvent.click(startStripBtn);
    expect(screen.getByAltText(/Reference meme: sunglasses cool/i)).toBeInTheDocument();

    // Shot #1 countdown (3s) -> intermission -> Shot #2 ("jump pose")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByAltText(/Reference meme: jump pose/i)).toBeInTheDocument();

    // Intermission + Shot #2 countdown (3s) -> Shot #3 ("heart hands")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(MEME_INTERMISSION_MS + 3000);
    });
    expect(screen.getByAltText(/Reference meme: heart hands/i)).toBeInTheDocument();

    // Intermission + Shot #3 countdown (3s) -> Review preview with all 3 shots
    await act(async () => {
      await vi.advanceTimersByTimeAsync(MEME_INTERMISSION_MS + 3000);
    });
    vi.useRealTimers();
    expect(await screen.findByAltText('Meme Challenge capture preview')).toBeInTheDocument();
    // Exiting into Review automatically unmounts fullscreen capture and restores body scrolling
    expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).toBeNull();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('supports Auto-fill Random and Upload from Device inside the stepper without starting the camera', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/upload-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    try {
      const { container } = renderBooth();

      fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
      fireEvent.click(container.querySelector('[data-setup-option="players:solo"]'));
      fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));
      fireEvent.click(container.querySelector('[data-setup-source-tab="uploads"]'));

      const fileInput = screen.getByLabelText('Upload pictures to copy');
      const files = [
        new File(['a'], 'pose_one.jpg', { type: 'image/jpeg' }),
        new File(['b'], 'pose_two.jpg', { type: 'image/jpeg' }),
      ];
      fireEvent.change(fileInput, { target: { files } });

      // Two uploaded photos auto-select as #1 and #2 directly on their tiles while camera stays off
      expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
        'Selected: 2/3'
      );
      expect(container.querySelector('[data-shot-number="1"]')).toHaveTextContent('pose one');
      expect(container.querySelector('[data-shot-number="2"]')).toHaveTextContent('pose two');
      expect(getUserMediaMock).not.toHaveBeenCalled();

      // Fill random fills remaining #3 slot
      fireEvent.click(container.querySelector('[data-setup-autofill-random="true"]'));
      expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
        'Selected: 3/3'
      );
      expect(container.querySelector('[data-setup-continue-pics="true"]')).not.toBeDisabled();
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('supports Skip setup for first-time users and Quick Start with saved preferences for returning users', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();

    const firstRender = renderBooth();
    const skipBtn = firstRender.container.querySelector('[data-setup-quick-start="true"]');
    expect(skipBtn).toHaveTextContent('Skip to Classic');
    fireEvent.click(skipBtn);

    const classicCapture = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(classicCapture).not.toBeDisabled());
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    firstRender.unmount();

    saveBoothSetupPreferences({
      mode: 'meme',
      playersMode: 'duo',
      showDuoGuide: false,
      shotCount: 3,
      picSource: 'builtin',
      countdownSec: 5,
      hasCompletedSetup: true,
    });

    const returningRender = renderBooth();
    const quickStartBtn = returningRender.container.querySelector('[data-setup-quick-start="true"]');
    expect(quickStartBtn).toHaveTextContent('Use last setup: Duo 3-Strip (5s)');
    fireEvent.click(quickStartBtn);

    const memeCapture = await screen.findByRole('button', { name: 'Start 3-Shot Strip' });
    await waitFor(() => expect(memeCapture).not.toBeDisabled());
    expect(returningRender.container.querySelector('[data-meme-setup-trigger="true"]')).toHaveAttribute(
      'aria-label',
      expect.stringContaining('Duo')
    );
    expect(returningRender.container.querySelector('[data-duo-framing-guide="true"]')).toBeNull();
    expect(returningRender.container.querySelector('[data-timer-pill="true"]')).toHaveTextContent(
      '5s'
    );
  });

  it('re-enters setup via Edit Setup, stops the active camera, blocks 0s timer for active multi-shot strips, and supports Return to Camera', async () => {
    const { stopTrackSpy, getUserMediaMock } = mockWorkingCameraAndCanvas();
    const { container } = renderBooth({ initialStage: 'capture', initialMode: 'meme' });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);

    fireEvent.click(container.querySelector('[data-meme-setup-trigger="true"]'));
    fireEvent.click(screen.getByRole('button', { name: '3-Strip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close session setup' }));

    fireEvent.click(container.querySelector('[data-edit-setup-trigger="true"]'));
    expect(stopTrackSpy).toHaveBeenCalled();
    expect(container.querySelector('[data-booth-setup-wizard="true"]')).not.toBeNull();
    expect(container.querySelector('[data-setup-option="mode:meme"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Step through to Preview -> Timer -> Off (Instant) must be disabled for 3-Strip
    fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    fireEvent.click(container.querySelector('[data-setup-option="players:solo"]'));
    fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));
    fireEvent.click(container.querySelector('[data-setup-autofill-random="true"]'));
    fireEvent.click(container.querySelector('[data-setup-continue-pics="true"]'));
    fireEvent.click(container.querySelector('[data-setup-preview-continue="true"]'));
    expect(container.querySelector('[data-setup-option="timer:0"]')).toBeDisabled();
    expect(screen.getByText(/Strips need a timer/i)).toBeInTheDocument();

    fireEvent.click(container.querySelector('[data-setup-resume-camera="true"]'));
    const stripBtn = await screen.findByRole('button', { name: 'Start 3-Shot Strip' });
    await waitFor(() => expect(stripBtn).not.toBeDisabled());
    expect(getUserMediaMock).toHaveBeenCalledTimes(2);
  });
});
