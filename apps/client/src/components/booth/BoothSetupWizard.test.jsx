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
  it('uses three Classic steps and five Meme steps for Solo and Duo', () => {
    expect(getBoothSetupSteps({ mode: 'classic' })).toEqual(['mode', 'props', 'timer']);
    expect(getBoothSetupSteps({ mode: 'meme', playersMode: 'solo' })).toEqual([
      'mode',
      'players',
      'shots',
      'poses',
      'timer',
    ]);
    expect(getBoothSetupSteps({ mode: 'meme', playersMode: 'duo' })).toEqual([
      'mode',
      'players',
      'shots',
      'poses',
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

function advanceSetup(...steps) {
  for (const step of steps) {
    fireEvent.click(screen.getByRole('button', { name: 'Choose ' + step }));
    expect(document.querySelector('[data-setup-step]')).toHaveAttribute('data-setup-step', step);
  }
}

describe('PhotoBoothView guided pre-capture setup wizard', () => {
  it('guides Classic from mode to props to timer without starting the camera', async () => {
    const { stopTrackSpy, getUserMediaMock } = mockWorkingCameraAndCanvas();
    const { container } = renderBooth();

    expect(container.querySelector('[data-booth-setup-wizard="true"]')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Photo Booth' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pick a booth mode' })).toBeInTheDocument();
    const modeOptionsGroup = screen.getByRole('group', { name: 'Booth mode options' });
    expect(modeOptionsGroup.className).toContain('grid-cols-1');
    expect(modeOptionsGroup.className).toContain('md:grid-cols-2');
    const classicPreview = container.querySelector('[data-mode-preview="classic"]');
    const memePreview = container.querySelector('[data-mode-preview="meme"]');
    expect(classicPreview).not.toBeNull();
    expect(classicPreview.querySelectorAll('img')).toHaveLength(2);
    for (const image of classicPreview.querySelectorAll('img')) {
      expect(image.getAttribute('src')).toMatch(/^\/memes\/solo-cat-/);
    }
    expect(memePreview).not.toBeNull();
    expect(memePreview.querySelector('[aria-label="3-shot photo strip preview"]')).not.toBeNull();
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 1 of 3'
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33');
    expect(screen.getByRole('list', { name: 'Camera setup steps' })).toHaveTextContent(/Mode.*Props.*Timer/);
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Mode');
    expect(screen.queryByRole('group', { name: 'Classic Booth props' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Countdown timer options' })).toBeNull();
    expect(container.querySelector('[data-setup-quick-start]')).toHaveTextContent('Open camera now');
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Pressing Space during setup never triggers capture
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Tapping Classic Booth stays on the same page
    fireEvent.click(container.querySelector('[data-setup-option="mode:classic"]'));
    expect(container.querySelector('[data-setup-option="mode:classic"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.click(container.querySelector('[data-setup-next]'));
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Props');
    expect(screen.getByRole('heading', { name: 'Choose a prop' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'No prop' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Sunglasses' }));
    expect(screen.getByRole('button', { name: 'Sunglasses' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Cowboy Hat' }));
    expect(screen.getByRole('button', { name: 'Sunglasses' })).toHaveAttribute('aria-pressed', 'false');
    expect(getUserMediaMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Set timer' }));
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Timer');
    expect(screen.getByRole('heading', { name: 'Set your countdown' })).toHaveFocus();
    expect(container.querySelector('[data-setup-summary]')).toHaveTextContent('Cowboy Hat');
    // All 4 timer options (Off, 3s, 5s, 10s) are inline and selectable without opening the camera
    for (const sec of [0, 3, 5, 10]) {
      expect(container.querySelector(`[data-setup-option="timer:${sec}"]`)).not.toBeNull();
    }
    fireEvent.click(container.querySelector('[data-setup-option="timer:3"]'));
    expect(container.querySelector('[data-setup-option="timer:3"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(getUserMediaMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Return to Props' }));
    expect(screen.getByRole('button', { name: 'Cowboy Hat' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Set timer' }));
    expect(container.querySelector('[data-setup-option="timer:3"]')).toHaveAttribute('aria-pressed', 'true');
    // Explicit Open Camera launches fullscreen capture with the selected timer and saves preferences
    fireEvent.click(container.querySelector('[data-setup-open-camera="true"]'));
    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).not.toBeNull();
    expect(document.body.style.overflow).toBe('hidden');
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent('Cowboy Hat');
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

    // Re-entering Setup from Classic capture returns to the timer summary with 3s selected
    fireEvent.click(container.querySelector('[data-edit-setup-trigger="true"]'));
    expect(stopTrackSpy).toHaveBeenCalled();
    expect(container.querySelector('[data-booth-setup-wizard="true"]')).toHaveAttribute(
      'data-setup-step',
      'timer'
    );
    expect(container.querySelector('[data-setup-option="timer:3"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(container.querySelector('[data-setup-resume-camera="true"]')).not.toBeNull();
  });

  it('keeps one decision visible at a time and returns to the selected shot count', () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    const { container } = renderBooth({ initialMode: 'meme' });
    const progress = screen.getByRole('list', { name: 'Camera setup steps' });
    expect(progress).toHaveTextContent(/Mode.*Players.*Shots.*Poses.*Timer/);
    expect(progress.querySelectorAll('button')).toHaveLength(0);

    advanceSetup('players');
    fireEvent.click(screen.getByRole('button', { name: 'Duo' }));
    advanceSetup('shots');
    fireEvent.click(screen.getByRole('button', { name: '4-Strip' }));
    advanceSetup('poses');
    expect(progress.querySelector('[aria-current="step"]')).toHaveTextContent('Poses');
    expect(screen.queryByRole('group', { name: 'Shot count options' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Pick 4 poses in order' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: '4-Strip' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Return to Players' }));
    expect(screen.getByRole('button', { name: 'Duo' })).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-setup-open-camera]')).toBeNull();
    expect(getUserMediaMock).not.toHaveBeenCalled();
  });

  it('guides Meme Solo 1-Shot in five steps with unified tablist keyboard nav, 6-up pagination, My Mix heart toggle, and editable summary', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    const onModeChange = vi.fn();
    const { container } = renderBooth({ onModeChange });

    // Mode stays selected until the user advances.
    fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    expect(onModeChange).toHaveBeenCalledWith('meme');
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
    'Step 1 of 5'
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20');
    expect(container.querySelector('[data-setup-option="players:solo"]')).toBeNull();
    advanceSetup('players');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(screen.queryByRole('group', { name: 'Shot count options' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Classic Booth props' })).toBeNull();
    expect(container.querySelector('[data-setup-option="players:solo"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    advanceSetup('shots');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
    expect(screen.queryByRole('tablist', { name: 'Pose source' })).toBeNull();
    advanceSetup('poses');
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
    'Step 4 of 5'
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '80');
    expect(container.querySelector('[data-setup-quick-start="true"]')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Pick a pose to copy' })).toBeInTheDocument();

    // Canonical tab order: Built-in | Library | Uploads | My Mix + complete ARIA tablist wiring
    const tablist = screen.getByRole('tablist', { name: 'Pose source' });
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    expect(tabs.map((t) => t.getAttribute('data-tab-id'))).toEqual([
      'builtin',
      'library',
      'uploads',
      'custom',
    ]);
    const tabpanel = screen.getByRole('tabpanel');
    expect(tabs[0]).toHaveAttribute('aria-controls', tabpanel.id);
    expect(tabpanel).toHaveAttribute('aria-labelledby', tabs[0].id);

    // Roving focus via ArrowRight, ArrowLeft, End, Home
    tabs[0].focus();
    fireEvent.keyDown(tablist, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tablist, { key: 'End' });
    expect(document.activeElement).toBe(tabs[3]);
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true');
    // Empty My Mix provides a 1-click Browse Built-in poses CTA
    fireEvent.click(screen.getByRole('button', { name: 'Browse Built-in poses' }));
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    // Heart a pose directly in Setup so My Mix is populatable during Setup
    const heartBtn = container.querySelector('[data-setup-mix-toggle="solo_cat_mind_blown"]');
    expect(heartBtn).not.toBeNull();
    fireEvent.click(heartBtn);
    expect(heartBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(tabs[3]);
    expect(container.querySelector('[data-setup-pic-tile="solo_cat_mind_blown"]')).not.toBeNull();
    fireEvent.keyDown(tablist, { key: 'Home' });
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    expect(screen.getByRole('combobox', { name: 'Collection' })).toHaveDisplayValue('Cat Reactions');
    expect(container.querySelectorAll('[data-setup-pic-tile]')).toHaveLength(6);
    expect(container.querySelector('[data-setup-page-indicator="true"]')).toHaveTextContent(
      'Page 1 of 2'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(container.querySelectorAll('[data-setup-pic-tile]')).toHaveLength(1);
    expect(container.querySelector('[data-setup-page-indicator="true"]')).toHaveTextContent(
      'Page 2 of 2'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));

    // Selecting a tile uses object-contain and selects in place (no auto-advance)
    const tileImg = container.querySelector('[data-setup-pic-tile="solo_cat_mind_blown"] img');
    expect(tileImg.className).toContain('object-contain');
    // Primary Continue button is always visible: shows Auto-pick & Continue when 0 picked, switches to Continue once picked
    const continueBtn = container.querySelector('[data-setup-continue-pics="true"]');
    expect(continueBtn).not.toBeDisabled();
    expect(continueBtn).toHaveTextContent('Shuffle & Continue');
    fireEvent.click(container.querySelector('[data-setup-pic-tile="solo_cat_mind_blown"]'));
    expect(continueBtn).not.toBeDisabled();
    expect(continueBtn).toHaveTextContent('Continue');
    expect(container.querySelector('[data-tray-slot="1"]')).toHaveTextContent('Mind Blown');

    // Advance to Step 5 (Timer & ready) with editable summary
    fireEvent.click(continueBtn);
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 5 of 5'
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByAltText('Shot #1: Mind Blown')).toBeInTheDocument();
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Selecting 5s + explicit Open Camera enters fullscreen 50/50 split capture
    fireEvent.click(container.querySelector('[data-setup-option="timer:5"]'));
    expect(getUserMediaMock).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('[data-setup-open-camera="true"]'));
    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).not.toBeNull();
    expect(screen.getByAltText(/Reference meme: Mind Blown/i)).toBeInTheDocument();
    expect(container.querySelector('[data-timer-pill="true"]')).toHaveTextContent('5s');
  });

  it('restores Main Lab and its selected reaction when switching from Solo to Duo after reload', async () => {
    mockWorkingCameraAndCanvas();
    const first = renderBooth({ initialMode: 'meme' });
    advanceSetup('players', 'shots', 'poses');
    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: 'main_lab' } });
    expect(screen.getByText('Page 1 of 7')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search poses in this tab'), {
      target: { value: 'online naman' },
    });
    expect(first.container.querySelectorAll('[data-setup-pic-tile]')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Seen Again' }));
    first.unmount();

    const { container } = renderBooth({ initialMode: 'meme' });
    advanceSetup('players');
    fireEvent.click(container.querySelector('[data-setup-option="players:duo"]'));
    advanceSetup('shots', 'poses');
    expect(screen.getByLabelText('Collection')).toHaveDisplayValue('Main Lab');
    expect(container.querySelector('[data-tray-slot="1"]')).toHaveTextContent('Seen Again');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(container.querySelector('[data-setup-open-camera="true"]'));
    expect(await screen.findByAltText('Reference meme: Seen Again')).toBeInTheDocument();
    expect(container.querySelector('[data-pose-tip]')).toHaveTextContent('Both players: Lower your chin');
  });

  it('opens all four Duo cats when a saved setup references a retired collection', async () => {
    localStorage.setItem(
      'photostudio:booth-session-draft:v1',
      JSON.stringify({ playersMode: 'duo', selectedPackId: 'duo_chaos', picSource: 'builtin' })
    );
    const { container } = renderBooth({ initialMode: 'meme' });
    advanceSetup('players', 'shots', 'poses');
    const tiles = container.querySelectorAll('[data-setup-pic-tile] img');
    expect(tiles).toHaveLength(4);
    for (const tile of tiles) {
      expect(tile.getAttribute('src')).toMatch(/^\/memes\/duo-cat-/);
    }
  });

  it('guides Meme Duo 3-Strip from Library & Albums with reorderable tray, blocks silent overwrite when full, and locks exact capture order', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();

    const sampleAlbum = {
      id: 'album_poses_1',
      title: 'Bestie Poses',
      description: null,
      customDate: null,
      coverPhotoId: null,
      coverThumbnailUrl: null,
      sortPreference: 'date_taken_desc',
      photoCount: 4,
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
      makeLibPhoto('p_alb_4', 'peace_squad.jpg'),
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

    // Meme -> Players -> Duo -> inline P1 | P2 framing guide toggle
    fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    advanceSetup('players');
    fireEvent.click(container.querySelector('[data-setup-option="players:duo"]'));
    const guideToggle = container.querySelector('[data-setup-option="duo_guide:toggle"]');
    expect(guideToggle).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 2 of 5'
    );
    fireEvent.click(container.querySelector('[data-setup-next="true"]'));

    // Choose a 3-Strip + Library -> Albums <select>
    fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));
    advanceSetup('poses');
    expect(screen.getByRole('heading', { name: 'Pick 3 poses in order' })).toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-setup-source-tab="library"]'));
    expect(getUserMediaMock).not.toHaveBeenCalled();

    await screen.findByText('sunset peace');
    fireEvent.click(screen.getByRole('button', { name: /Albums \(1\)/i }));
    expect(container.querySelector('[data-setup-album-select="true"]')).toHaveValue('album_poses_1');
    await screen.findByText('jump pose');

    const continueBtn = container.querySelector('[data-setup-continue-pics="true"]');
    expect(continueBtn).not.toBeDisabled();
    expect(continueBtn).toHaveTextContent('Shuffle & Continue');

    // CORS anonymous set on all album images
    const albumImgs = container.querySelectorAll('[data-setup-pic-grid="true"] img');
    expect(albumImgs).toHaveLength(4);
    albumImgs.forEach((img) => {
      expect(img).toHaveAttribute('crossorigin', 'anonymous');
      expect(img.className).toContain('object-contain');
    });

    // Pick #1 = jump pose (partial -> primary button stays enabled to fill remaining 2 slots), then #2 and #3
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_1"]'));
    expect(continueBtn).not.toBeDisabled();
    expect(continueBtn).toHaveTextContent('Shuffle 2 & Continue');
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_3"]'));
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_2"]'));
    expect(continueBtn).not.toBeDisabled();
    expect(continueBtn).toHaveTextContent('Continue');
    expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
      'Selected: 3/3'
    );

    // Tapping a 4th unselected photo when full MUST NOT silently overwrite slot #3
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_4"]'));
    expect(container.querySelector('[data-setup-slot-full-notice="true"]')).toHaveTextContent(
      /All 3 slots are full/i
    );
    expect(container.querySelector('[data-tray-slot="3"]')).toHaveTextContent('heart hands');

    // Explicit replace slot #3 -> peace squad, then back to heart hands
    fireEvent.click(container.querySelector('[data-tray-replace="3"]'));
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_4"]'));
    expect(container.querySelector('[data-tray-slot="3"]')).toHaveTextContent('peace squad');
    fireEvent.click(container.querySelector('[data-tray-remove="3"]'));
    expect(continueBtn).not.toBeDisabled();
    expect(continueBtn).toHaveTextContent('Shuffle 1 & Continue');
    fireEvent.click(container.querySelector('[data-setup-pic-tile="library_p_alb_2"]'));

    // Reorder tray: move slot #2 (sunglasses cool) left -> becomes #1
    fireEvent.click(container.querySelector('[data-tray-move-left="2"]'));
    expect(container.querySelector('[data-tray-slot="1"]')).toHaveTextContent('sunglasses cool');
    expect(container.querySelector('[data-tray-slot="2"]')).toHaveTextContent('jump pose');
    expect(container.querySelector('[data-tray-slot="3"]')).toHaveTextContent('heart hands');

    // Step 5: Timer & ready -> Off is disabled for 3-Strip; setup summary is directly visible (no <details>)
    fireEvent.click(continueBtn);
    const setupSummary = container.querySelector('[data-setup-summary="true"]');
    expect(setupSummary).not.toBeNull();
    expect(setupSummary.tagName).not.toBe('DETAILS');
    expect(setupSummary).toHaveTextContent('Your setup');
    expect(setupSummary).toHaveTextContent('Meme Challenge · Duo');
    expect(setupSummary).toHaveTextContent('3-Strip · 3 chosen in order');
    expect(container.querySelector('[data-setup-summary-timer="true"]')).toHaveTextContent(
      'Timer: 3s'
    );
    expect(container.querySelector('[data-setup-option="timer:0"]')).toBeDisabled();
    expect(screen.getByAltText('Shot #1: sunglasses cool')).toBeInTheDocument();
    expect(screen.getByAltText('Shot #2: jump pose')).toBeInTheDocument();
    expect(screen.getByAltText('Shot #3: heart hands')).toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-setup-option="timer:5"]'));
    expect(container.querySelector('[data-setup-summary-timer="true"]')).toHaveTextContent(
      'Timer: 5s'
    );
    fireEvent.click(container.querySelector('[data-setup-option="timer:3"]'));
    fireEvent.click(container.querySelector('[data-setup-open-camera="true"]'));

    // Live Capture opens with Duo guide + chosen queue strip in exact order
    const startStripBtn = await screen.findByRole('button', { name: 'Start 3-Shot Strip' });
    await waitFor(() => expect(startStripBtn).not.toBeDisabled());
    expect(container.querySelector('[data-duo-framing-guide="true"]')).not.toBeNull();

    const queueStrip = container.querySelector('[data-chosen-queue-strip="true"]');
    expect(queueStrip.querySelector('[data-queue-slot="1"]')).toHaveTextContent('sunglasses cool');
    expect(queueStrip.querySelector('[data-queue-slot="2"]')).toHaveTextContent('jump pose');
    expect(queueStrip.querySelector('[data-queue-slot="3"]')).toHaveTextContent('heart hands');
    // Mobile multi-shot dock collapses slot titles on <md, pins Roll outside the scroll track, and sits inline with shutter
    expect(container.querySelector('[data-capture-dock-row="inline-mobile"]')).not.toBeNull();
    expect(queueStrip.className).not.toContain('overflow-x-auto');
    const slotsTrack = queueStrip.querySelector('[data-queue-slots-track="true"]');
    const shuffleBtn = screen.getByRole('button', { name: 'Shuffle pose' });
    expect(slotsTrack.contains(shuffleBtn)).toBe(false);
    expect(queueStrip.querySelector('[data-queue-slot="1"]').className).toContain('min-w-11');
    expect(
      container.querySelector('[data-meme-split-stage="true"]').className
    ).toContain('[@media(max-height:540px)_and_(min-width:560px)]:grid-cols-2');

    // Tapping slot #2 previews Shot #2 before capture
    fireEvent.click(queueStrip.querySelector('[data-queue-slot="2"]'));
    expect(screen.getByAltText(/Reference meme: jump pose/i)).toBeInTheDocument();

    // Run 3-shot strip
    vi.useFakeTimers();
    fireEvent.click(startStripBtn);
    expect(screen.getByAltText(/Reference meme: sunglasses cool/i)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByAltText(/Reference meme: jump pose/i)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MEME_INTERMISSION_MS + 3000);
    });
    expect(screen.getByAltText(/Reference meme: heart hands/i)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MEME_INTERMISSION_MS + 3000);
    });
    vi.useRealTimers();
    expect(await screen.findByAltText('Meme Challenge capture preview')).toBeInTheDocument();
    expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).toBeNull();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('supports upload naming, dismissible upload errors, and Fill random inside Setup without starting the camera', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/upload-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    try {
      const { container } = renderBooth();

      fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    advanceSetup('players', 'shots');
      fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));
    advanceSetup('poses');
      fireEvent.click(container.querySelector('[data-setup-source-tab="uploads"]'));

      // Invalid file surfaces dismissible uploadErrors alert
      const fileInput = screen.getByLabelText('Upload pictures to copy');
      fireEvent.change(fileInput, {
        target: { files: [new File(['bad'], 'notes.pdf', { type: 'application/pdf' })] },
      });
      expect(container.querySelector('[data-setup-upload-errors="true"]')).not.toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss upload errors' }));
      expect(container.querySelector('[data-setup-upload-errors="true"]')).toBeNull();

      // Upload 2 valid photos -> auto-select as #1 and #2 in tray while camera stays off
      const files = [
        new File(['a'], 'pose_one.jpg', { type: 'image/jpeg' }),
        new File(['b'], 'pose_two.jpg', { type: 'image/jpeg' }),
      ];
      fireEvent.change(fileInput, { target: { files } });
      expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
        'Selected: 2/3'
      );
      expect(container.querySelector('[data-tray-slot="1"]')).toHaveTextContent('pose one');
      expect(container.querySelector('[data-tray-slot="2"]')).toHaveTextContent('pose two');
      expect(getUserMediaMock).not.toHaveBeenCalled();

      // Less-used upload options (name input, Save set as album, Clear All) stay tucked behind More options
      expect(screen.queryByLabelText('Name for next upload (optional)')).not.toBeInTheDocument();
      fireEvent.click(container.querySelector('[data-setup-upload-more="true"]'));
      expect(screen.getByLabelText('Name for next upload (optional)')).toBeInTheDocument();

      // Shuffle fills remaining #3 slot with consistent Shuffle label
      const shuffleStepBtn = container.querySelector('[data-setup-autofill-random="true"]');
      expect(shuffleStepBtn).toHaveTextContent('Shuffle');
      fireEvent.click(shuffleStepBtn);
      expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
        'Selected: 3/3'
      );
      expect(container.querySelector('[data-setup-continue-pics="true"]')).not.toBeDisabled();
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('supports Skip setup on Meme Step 1 and Quick Start for returning users without max-w truncation', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();

    const firstRender = renderBooth();
    expect(firstRender.container.querySelector('[data-setup-quick-start]')).toHaveTextContent('Open camera now');
    const progress = firstRender.container.querySelector('[aria-label="Camera setup steps"]');
    expect(progress).toHaveTextContent(/Mode.*Props.*Timer/);
    fireEvent.click(firstRender.container.querySelector('[data-setup-option="mode:meme"]'));
    const skipBtn = firstRender.container.querySelector('[data-setup-quick-start="true"]');
    expect(skipBtn).toHaveTextContent('Open camera now');
    expect(skipBtn.className).not.toContain('max-w-[60%]');
    fireEvent.click(skipBtn);

    const memeCaptureFirst = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(memeCaptureFirst).not.toBeDisabled());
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

  it('re-enters setup non-destructively at Timer & ready summary, preserves queue on same-mode re-click, and offers Undo on Solo/Duo switch', async () => {
    const { stopTrackSpy, getUserMediaMock } = mockWorkingCameraAndCanvas();
    const { container } = renderBooth();

    // Complete a Solo 3-Strip setup with 3 chosen poses
    fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    advanceSetup('players', 'shots');
    fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));
    advanceSetup('poses');
    fireEvent.click(container.querySelector('[data-setup-autofill-random="true"]'));
    fireEvent.click(container.querySelector('[data-setup-continue-pics="true"]'));
    fireEvent.click(container.querySelector('[data-setup-open-camera="true"]'));

    const stripBtn = await screen.findByRole('button', { name: 'Start 3-Shot Strip' });
    await waitFor(() => expect(stripBtn).not.toBeDisabled());
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);

    // Clicking ← Setup stops camera and lands straight on Step 5 (Timer & ready) with all 3 poses intact
    fireEvent.click(container.querySelector('[data-edit-setup-trigger="true"]'));
    expect(stopTrackSpy).toHaveBeenCalled();
    expect(container.querySelector('[data-booth-setup-wizard="true"]')).toHaveAttribute(
      'data-setup-step',
      'timer'
    );
    expect(container.querySelector('[data-setup-option="timer:0"]')).toBeDisabled();
    expect(container.querySelectorAll('[data-summary-pose-slot]')).toHaveLength(3);

    // Jump to Mode & re-click already-selected Solo -> poses are NOT wiped!
    fireEvent.click(container.querySelector('[data-setup-edit-step="mode"]'));
    advanceSetup('players');
    fireEvent.click(container.querySelector('[data-setup-option="players:solo"]'));
    expect(container.querySelector('[data-setup-notice="true"]')).toBeNull();

    // Switching Solo -> Duo clears solo built-in poses with a 1-click Undo notice
    fireEvent.click(container.querySelector('[data-setup-option="players:duo"]'));
    const undoNotice = container.querySelector('[data-setup-notice="true"]');
    expect(undoNotice).toHaveTextContent(/Switched to Duo/i);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(container.querySelector('[data-setup-option="players:solo"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Return to camera preserves all 3 poses
    fireEvent.click(container.querySelector('[data-setup-resume-camera="true"]'));
    const resumedBtn = await screen.findByRole('button', { name: 'Start 3-Shot Strip' });
    await waitFor(() => expect(resumedBtn).not.toBeDisabled());
    expect(getUserMediaMock).toHaveBeenCalledTimes(2);
    expect(container.querySelectorAll('[data-queue-slot]')).toHaveLength(3);
  });

  it('avoids focus hijack on option toggles, offers Auto-pick escape, Help dialog with Escape, shotCount Undo, and Use last setup Library hydration', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const parsed = new URL(uri, 'http://localhost');
      if (parsed.pathname === '/api/photos') {
        return adapterResponse(config, {
          photos: [makeLibPhoto('lib_hyd_1', 'vault-pose.jpg')],
          total: 1,
        });
      }
      return adapterResponse(config, {}, 404);
    });

    const { container, unmount } = renderBooth();

    // Toggling mode keeps focus on the clicked control (never steals to step heading)
    const memeModeBtn = container.querySelector('[data-setup-option="mode:meme"]');
    memeModeBtn.focus();
    fireEvent.click(memeModeBtn);
    expect(document.activeElement).toBe(memeModeBtn);

    // Help dialog opens & closes with Escape
    fireEvent.click(screen.getByRole('button', { name: /Help/i }));
    expect(screen.getByRole('dialog', { name: /Photo Booth guide/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Photo Booth guide/i })).not.toBeInTheDocument();
    });

    // Poses: primary CTA shows Shuffle & Continue when 0 picked and auto-picks required poses
    advanceSetup('players', 'shots');
    fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));
    advanceSetup('poses');
    const autoPickBtn = screen.getByRole('button', { name: /Shuffle & Continue/i });
    fireEvent.click(autoPickBtn);
    expect(container.querySelector('[data-booth-setup-wizard="true"]')).toHaveAttribute(
      'data-setup-step',
      'timer'
    );
    expect(container.querySelectorAll('[data-summary-pose-slot]')).toHaveLength(3);
    // Going back to Edit poses lets user reduce shotCount with 1-click Undo
    fireEvent.click(container.querySelector('[data-setup-edit-step="poses"]'));
    expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
      'Selected: 3/3'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Return to Shots' }));
    fireEvent.click(container.querySelector('[data-setup-option="shots:1"]'));
    expect(container.querySelector('[data-setup-notice="true"]')).toHaveTextContent(/trimmed 2 extra poses/i);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    advanceSetup('poses');
    expect(container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
      'Selected: 3/3'
    );
    unmount();

    // Returning user with saved Library picSource hydrates Library deck directly on Use last setup
    localStorage.clear();
    saveBoothSetupPreferences({
      mode: 'meme',
      playersMode: 'solo',
      showDuoGuide: true,
      shotCount: 1,
      picSource: 'library',
      countdownSec: 0,
      hasCompletedSetup: true,
    });
    const returning = renderBooth();
    fireEvent.click(returning.container.querySelector('[data-setup-quick-start="true"]'));
    await waitFor(() => {
      expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByAltText('Reference meme: vault pose')).toBeInTheDocument();
  });

  it('keeps Poses sticky footer count, Back, Continue, and Undo toast clearance hooks wired across selection states', () => {
    mockWorkingCameraAndCanvas();
    const { container } = renderBooth({ initialMode: 'meme' });

    // Select a 3-Strip before choosing poses
    advanceSetup('players', 'shots');
    fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));
    advanceSetup('poses');

    const posesFooter = container.querySelector('[data-setup-poses-footer="true"]');
    expect(posesFooter).not.toBeNull();
    expect(posesFooter.className).toContain('bs-booth-setup-footer--sticky');

    const stickyCount = container.querySelector('[data-setup-sticky-count="true"]');
    expect(stickyCount).toHaveTextContent('0/3 picked');
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
    expect(container.querySelector('[data-setup-continue-pics="true"]')).toHaveTextContent(
      'Shuffle & Continue'
    );

    // Partial selection updates mobile count + remaining cue
    fireEvent.click(container.querySelector('[data-setup-pic-tile="solo_cat_mind_blown"]'));
    expect(stickyCount).toHaveTextContent('1/3 picked');
    expect(stickyCount).toHaveTextContent('Pick 2 more');

    // Full 3/3 selection marks Ready and unlocks Continue
    fireEvent.click(container.querySelector('[data-setup-autofill-random="true"]'));
    expect(stickyCount).toHaveTextContent('3/3 picked');
    expect(stickyCount).toHaveTextContent('Ready');
    expect(container.querySelector('[data-setup-continue-pics="true"]')).not.toBeDisabled();

    // Trimming 3-Strip -> 1 Shot surfaces Undo toast positioned above the sticky poses footer
    fireEvent.click(screen.getByRole('button', { name: 'Return to Shots' }));
    fireEvent.click(container.querySelector('[data-setup-option="shots:1"]'));
    advanceSetup('poses');
    const undoShell = container.querySelector('[data-setup-undo-toast-shell="true"]');
    expect(undoShell).not.toBeNull();
    expect(undoShell.className).toContain('bs-booth-undo-toast');
    expect(undoShell).toHaveAttribute('data-above-poses-footer', 'true');
  });

  it('auto-fills remaining slots from partial pose selection without losing picked poses', () => {
    mockWorkingCameraAndCanvas();
    const { container } = renderBooth({ initialMode: 'meme' });

    advanceSetup('players', 'shots');
    fireEvent.click(container.querySelector('[data-setup-option="shots:3"]'));
    advanceSetup('poses');

    // Pick 1 of 3 poses -> primary CTA stays enabled as "Shuffle 2 & Continue"
    fireEvent.click(container.querySelector('[data-setup-pic-tile="solo_cat_mind_blown"]'));
    const continueBtn = container.querySelector('[data-setup-continue-pics="true"]');
    expect(continueBtn).not.toBeDisabled();
    expect(continueBtn).toHaveTextContent('Shuffle 2 & Continue');

    // Clicking Shuffle 2 & Continue preserves Shot #1, fills #2 and #3, and advances to Timer & ready
    fireEvent.click(continueBtn);
    expect(container.querySelector('[data-booth-setup-wizard="true"]')).toHaveAttribute(
      'data-setup-step',
      'timer'
    );
    const summarySlots = container.querySelectorAll('[data-summary-pose-slot]');
    expect(summarySlots).toHaveLength(3);
    expect(screen.getByAltText('Shot #1: Mind Blown')).toBeInTheDocument();
  });

  it('persists Duo mode, Duo guide, shot count, and picked poses across reload, and blocks stale Duo poses in Solo mode', async () => {
    mockWorkingCameraAndCanvas();
    const first = renderBooth({ initialMode: 'meme' });

    // Configure Duo + guide Off + 3-Strip + pick 2 Duo poses mid-setup (before ever entering capture)
    advanceSetup('players');
    fireEvent.click(first.container.querySelector('[data-setup-option="players:duo"]'));
    fireEvent.click(first.container.querySelector('[data-setup-option="duo_guide:toggle"]'));
    fireEvent.click(first.container.querySelector('[data-setup-next="true"]'));
    fireEvent.click(first.container.querySelector('[data-setup-option="shots:3"]'));
    advanceSetup('poses');
    const duoTiles = Array.from(first.container.querySelectorAll('[data-setup-pic-tile]'));
    expect(duoTiles.length).toBeGreaterThanOrEqual(2);
    const duoId1 = duoTiles[0].getAttribute('data-setup-pic-tile');
    const duoId2 = duoTiles[1].getAttribute('data-setup-pic-tile');
    fireEvent.click(duoTiles[0]);
    fireEvent.click(duoTiles[1]);
    expect(first.container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
      'Selected: 2/3'
    );
    first.unmount();

    // Simulate page refresh -> Duo, guide Off, 3-Strip, and both Duo poses restore cleanly
    const reloaded = renderBooth({ initialMode: 'meme' });
    advanceSetup('players');
    expect(reloaded.container.querySelector('[data-setup-option="players:duo"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(
      reloaded.container.querySelector('[data-setup-option="duo_guide:toggle"]')
    ).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(reloaded.container.querySelector('[data-setup-next="true"]'));
    expect(reloaded.container.querySelector('[data-setup-option="shots:3"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    advanceSetup('poses');
    await waitFor(() => {
      expect(
        reloaded.container.querySelector('[data-setup-selection-count="true"]')
      ).toHaveTextContent('Selected: 2/3');
    });
    expect(reloaded.container.querySelector(`[data-setup-pic-tile="${duoId1}"]`)).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(reloaded.container.querySelector(`[data-setup-pic-tile="${duoId2}"]`)).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    reloaded.unmount();

    // Legacy/mismatched draft with Duo pose IDs while playersMode is Solo must NEVER leak Duo poses into Solo
    localStorage.setItem(
      'photostudio:booth-session-draft:v1',
      JSON.stringify({
        playersMode: 'solo',
        shotCount: 3,
        queuedMemeIds: [duoId1, duoId2],
      })
    );
    const soloCheck = renderBooth({ initialMode: 'meme' });
    advanceSetup('players');
    expect(soloCheck.container.querySelector('[data-setup-option="players:solo"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    advanceSetup('shots', 'poses');
    expect(
      soloCheck.container.querySelector('[data-setup-selection-count="true"]')
    ).toHaveTextContent('Selected: 0/3');
  });

  it('keeps Quick Start inside Meme Challenge when saved setup is Classic Booth', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    saveBoothSetupPreferences({
      mode: 'classic',
      playersMode: 'solo',
      showDuoGuide: true,
      shotCount: 1,
      picSource: 'builtin',
      countdownSec: 5,
      hasCompletedSetup: true,
    });

    const onModeChange = vi.fn();
    const { container } = renderBooth({ initialMode: 'meme', onModeChange });

    // On /booth?mode=meme, Classic saved setup must NOT advertise "Use last setup: Classic (5s)"
    const quickStartBtn = container.querySelector('[data-setup-quick-start="true"]');
    expect(quickStartBtn).toHaveTextContent('Open camera now');
    expect(quickStartBtn).not.toHaveTextContent(/Classic/i);

    // Quick Start uses the active Meme mode even when the last camera was Classic.

    fireEvent.click(quickStartBtn);

    const captureBtn = await screen.findByRole('button', { name: 'Capture Meme Shot' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).toHaveAttribute(
      'data-booth-mode',
      'meme'
    );
    expect(container.querySelector('[data-meme-setup-trigger="true"]')).toHaveAttribute(
      'aria-label',
      expect.stringContaining('Solo')
    );
    expect(onModeChange).not.toHaveBeenCalledWith('classic');
  });

  it('announces mode-specific progress, shows My Mix heart guidance, and mode-aware Setup Help without Capture shortcuts', () => {
    mockWorkingCameraAndCanvas();
    const { container } = renderBooth({ initialMode: 'meme' });

    // Step 1 of 5 progress pill is visibly rendered (not sr-only) in Meme Challenge
    const progressPill = container.querySelector('[data-setup-progress-pill="true"]');
    expect(progressPill).not.toBeNull();
    expect(progressPill).toHaveAttribute('aria-valuetext', 'Step 1 of 5. Mode');
    expect(progressPill).toHaveTextContent('Step 1 of 5');

    // Both modes share the same visible stepper.
    fireEvent.click(container.querySelector('[data-setup-option="mode:classic"]'));
    expect(progressPill).toHaveAttribute('aria-valuetext', 'Step 1 of 3. Mode');
    expect(progressPill).toHaveTextContent('Step 1 of 3');

    // Classic Setup Help shows Classic instructions and omits Capture shortcuts
    fireEvent.click(screen.getByRole('button', { name: /Help/i }));
    const classicHelp = screen.getByRole('dialog', { name: 'Photo Booth Guide' });
    expect(classicHelp).toHaveAttribute('data-booth-help-mode', 'classic');
    expect(classicHelp).toHaveTextContent(/Cowboy Hat or Sunglasses/i);
    expect(classicHelp.querySelector('[data-capture-shortcuts="true"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done, close guide' }));

    // Switch back to Meme Challenge -> Setup Help shows Meme Challenge guidance (not Classic props) and omits Capture shortcuts
    fireEvent.click(container.querySelector('[data-setup-option="mode:meme"]'));
    expect(progressPill).toHaveAttribute('aria-valuetext', 'Step 1 of 5. Mode');
    expect(progressPill).toHaveTextContent('Step 1 of 5');

    fireEvent.click(screen.getByRole('button', { name: /Help/i }));
    const memeHelp = screen.getByRole('dialog', { name: 'Photo Booth Guide' });
    expect(memeHelp).toHaveAttribute('data-booth-help-mode', 'meme');
    expect(memeHelp).toHaveTextContent(/Meme Challenge/i);
    expect(memeHelp).toHaveTextContent(/P1 \| P2/i);
    expect(memeHelp).toHaveTextContent(/My Mix/i);
    expect(memeHelp).not.toHaveTextContent(/Cowboy Hat/i);
    expect(memeHelp.querySelector('[data-capture-shortcuts="true"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done, close guide' }));

    // Poses shows Step 4 of 5 progress and visible My Mix heart guidance on the default Built-in tab
    advanceSetup('players', 'shots', 'poses');
    expect(progressPill).toHaveTextContent('Step 4 of 5');
    expect(screen.getByRole('heading', { name: 'Pick a pose to copy' })).toBeInTheDocument();
    const myMixHint = container.querySelector('[data-setup-tab-help="true"]');
    expect(myMixHint).not.toBeNull();
    expect(myMixHint.className).not.toContain('sr-only');
    expect(myMixHint).toHaveTextContent(/Tap the heart on any pose to save it to My Mix/i);
  });

  it('completes a 4-Strip Duo setup with 5s timer, survives page refresh, and launches fullscreen capture with 4 pose slots', async () => {
    const { getUserMediaMock } = mockWorkingCameraAndCanvas();
    const first = renderBooth({ initialMode: 'meme' });

    // Choose Duo, a 4-strip, two poses, shuffle the rest and set the timer.
    advanceSetup('players');
    fireEvent.click(first.container.querySelector('[data-setup-option="players:duo"]'));
    fireEvent.click(first.container.querySelector('[data-setup-next="true"]'));
    fireEvent.click(first.container.querySelector('[data-setup-option="shots:4"]'));
    advanceSetup('poses');
    expect(screen.getByRole('heading', { name: 'Pick 4 poses in order' })).toBeInTheDocument();

    const tiles = Array.from(first.container.querySelectorAll('[data-setup-pic-tile]'));
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    const firstTileId = tiles[0].getAttribute('data-setup-pic-tile');
    const secondTileId = tiles[1].getAttribute('data-setup-pic-tile');
    fireEvent.click(tiles[0]);
    fireEvent.click(tiles[1]);

    const continueBtn = first.container.querySelector('[data-setup-continue-pics="true"]');
    expect(continueBtn).toHaveTextContent('Shuffle 2 & Continue');
    fireEvent.click(continueBtn);

    expect(first.container.querySelector('[data-setup-step-counter="true"]')).toHaveTextContent(
      'Step 5 of 5'
    );
    expect(first.container.querySelector('[data-setup-option="timer:0"]')).toBeDisabled();
    fireEvent.click(first.container.querySelector('[data-setup-option="timer:5"]'));
    expect(first.container.querySelector('[data-setup-summary-timer="true"]')).toHaveTextContent(
      'Timer: 5s'
    );
    expect(first.container.querySelectorAll('[data-summary-pose-slot]')).toHaveLength(4);
    first.unmount();

    // Simulate page refresh on /booth?mode=meme -> Duo, 4-Strip, all 4 poses, and 5s timer survive
    const reloaded = renderBooth({ initialMode: 'meme' });
    advanceSetup('players');
    expect(reloaded.container.querySelector('[data-setup-option="players:duo"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    fireEvent.click(reloaded.container.querySelector('[data-setup-next="true"]'));
    expect(reloaded.container.querySelector('[data-setup-option="shots:4"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    advanceSetup('poses');
    expect(reloaded.container.querySelector('[data-setup-selection-count="true"]')).toHaveTextContent(
      'Selected: 4/4'
    );
    expect(
      reloaded.container.querySelector(`[data-setup-pic-tile="${firstTileId}"]`)
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      reloaded.container.querySelector(`[data-setup-pic-tile="${secondTileId}"]`)
    ).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(reloaded.container.querySelector('[data-setup-continue-pics="true"]'));
    expect(reloaded.container.querySelector('[data-setup-option="timer:5"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Open Camera -> 4-Shot Strip shutter, 4 queue slots (#1..#4), and 5s timer active
    fireEvent.click(reloaded.container.querySelector('[data-setup-open-camera="true"]'));
    const shutterBtn = await screen.findByRole('button', { name: 'Start 4-Shot Strip' });
    await waitFor(() => expect(shutterBtn).not.toBeDisabled());
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    expect(reloaded.container.querySelector('[data-timer-pill="true"]')).toHaveTextContent('5s');
    expect(reloaded.container.querySelectorAll('[data-queue-slot]')).toHaveLength(4);
  });
});
