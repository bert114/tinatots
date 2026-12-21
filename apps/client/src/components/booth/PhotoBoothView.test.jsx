import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoBoothView, REVIEW_WARM_STREAM_TIMEOUT_MS } from './PhotoBoothView';

const originalAdapter = axios.defaults.adapter;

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

function mockWorkingCameraAndCanvas({ width = 1280, height = 720, toBlobResult = 'valid' } = {}) {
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
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    drawImage: vi.fn(),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => {
    if (toBlobResult === null) {
      cb(null);
      return;
    }
    cb(new Blob(['valid-jpeg-bytes'], { type: type || 'image/jpeg' }));
  });

  return { stopTrackSpy, getUserMediaMock, mockTrack };
}

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe('PhotoBoothView hardening', () => {
  it('surfaces real capture errors on 0x0 frames without entering review state', async () => {
    mockWorkingCameraAndCanvas({ width: 0, height: 0 });

    renderBooth();

    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    fireEvent.click(captureBtn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Camera frame is not ready yet/i);
    expect(alert.textContent).not.toContain('0×0');
    expect(screen.queryByAltText('Photo Booth capture preview')).not.toBeInTheDocument();
  });

  it('guards destructive Retake on unsaved captures, resumes warm stream with deterministic focus, and revokes blob URLs on unmount', async () => {
    const { stopTrackSpy, getUserMediaMock, mockTrack } = mockWorkingCameraAndCanvas();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    let urlSeq = 0;
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/booth-${++urlSeq}`);
    URL.revokeObjectURL = vi.fn();

    const onUnsavedCaptureChange = vi.fn();
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      const { unmount } = renderBooth({ onUnsavedCaptureChange });

      const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
      await waitFor(() => expect(captureBtn).not.toBeDisabled());
      expect(getUserMediaMock).toHaveBeenCalledTimes(1);

      fireEvent.click(captureBtn);
      await screen.findByAltText('Photo Booth capture preview');

      // Camera track paused warmly during unsaved review, focus transfers to primary Save CTA
      expect(mockTrack.enabled).toBe(false);
      expect(stopTrackSpy).not.toHaveBeenCalled();
      const saveButton = screen.getByRole('button', { name: 'Save to Library' });
      await waitFor(() => expect(saveButton).toHaveFocus());
      expect(onUnsavedCaptureChange).toHaveBeenLastCalledWith(true);

      // Download uses triggerBlobDownload (mounts, clicks, removes, revokes its own blob URL)
      // and surfaces a dismissible download confirmation banner
      fireEvent.click(screen.getByRole('button', { name: 'Download' }));
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/booth-2');
      expect(screen.getByText(/Downloaded photostudio-.*\.jpg/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
      expect(screen.queryByText(/Downloaded photostudio-/i)).not.toBeInTheDocument();

      // Retake requires explicit confirmation while unsaved and focuses Keep Photo
      const retakeBtn = screen.getByRole('button', { name: 'Retake' });
      fireEvent.click(retakeBtn);
      expect(screen.getByText(/Discard this photo\?/i)).toBeInTheDocument();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep Photo' }));

      // Keep Photo dismisses guard without discarding capture and returns focus to Retake
      fireEvent.click(screen.getByRole('button', { name: 'Keep Photo' }));
      expect(screen.queryByText(/Discard this photo\?/i)).not.toBeInTheDocument();
      expect(screen.getByAltText('Photo Booth capture preview')).toBeInTheDocument();
      expect(document.activeElement).toBe(retakeBtn);

      // Confirming Discard & Retake revokes preview URL, resumes warm stream without cold reconnect,
      // and restores keyboard focus to Capture Photo
      fireEvent.click(retakeBtn);
      fireEvent.click(screen.getByRole('button', { name: 'Discard & Retake' }));

      await waitFor(() => {
        expect(screen.queryByAltText('Photo Booth capture preview')).not.toBeInTheDocument();
        expect(mockTrack.enabled).toBe(true);
      });
      expect(getUserMediaMock).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Capture Photo' }));
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/booth-1');
      expect(onUnsavedCaptureChange).toHaveBeenLastCalledWith(false);

      // Capture again, then unmount -> warm stream stopped and preview blob URL revoked
      const captureAgainBtn = await screen.findByRole('button', { name: 'Capture Photo' });
      await waitFor(() => expect(captureAgainBtn).not.toBeDisabled());
      fireEvent.click(captureAgainBtn);
      await screen.findByAltText('Photo Booth capture preview');

      unmount();
      expect(stopTrackSpy).toHaveBeenCalledTimes(1);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/booth-3');
      expect(onUnsavedCaptureChange).toHaveBeenLastCalledWith(false);
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it('auto-saves and launches Studio Editor in 1 click from an unsaved capture without duplicating uploads', async () => {
    mockWorkingCameraAndCanvas();

    let presignCalls = 0;
    const savedDto = {
      id: 'photo_editor_handoff',
      filename: 'photobooth-handoff.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 16,
      editedBytes: 0,
      width: 1280,
      height: 720,
      capturedAt: '2026-11-30T04:00:00.000Z',
      caption: null,
      tags: [],
      isTrashed: false,
      trashedAt: null,
      createdAt: '2026-11-30T04:00:00.000Z',
      updatedAt: '2026-11-30T04:00:00.000Z',
      thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/handoff.webp',
      viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/handoff.jpg',
    };

    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        presignCalls += 1;
        return adapterResponse(
          config,
          {
            items: [
              {
                photoId: 'photo_editor_handoff',
                filename: 'photobooth-handoff.jpg',
                mimeType: 'image/jpeg',
                sizeBytes: 16,
                objectKey: 'originals/user_maya/photo_editor_handoff.jpg',
                uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
                method: 'POST',
                headers: {},
                fields: { api_key: '123', timestamp: '1', public_id: 'p1', signature: 'sig' },
                expiresAt: '2026-11-30T05:00:00.000Z',
              },
            ],
          },
          201
        );
      }

      if (uri === 'https://api.cloudinary.com/v1_1/demo/image/upload' && method === 'POST') {
        return adapterResponse(config, null, 200);
      }

      if (parsed.pathname === '/api/photos/photo_editor_handoff/complete' && method === 'POST') {
        return adapterResponse(config, {
          photo: savedDto,
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 16,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      return adapterResponse(config, {}, 404);
    });

    const onOpenInEditor = vi.fn();
    const onSavedToLibrary = vi.fn();
    renderBooth({ onOpenInEditor, onSavedToLibrary });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    fireEvent.click(captureBtn);
    await screen.findByAltText('Photo Booth capture preview');

    // Pre-save: Save to Library is the primary CTA; Studio handoff is labeled Save & Edit in Studio
    const saveBtn = screen.getByRole('button', { name: 'Save to Library' });
    expect(saveBtn.className).toContain('bg-[#C43670]');
    const saveAndEditBtn = screen.getByRole('button', { name: 'Save & Edit in Studio' });
    expect(saveAndEditBtn.className).toContain('bg-[#FBF4EB]');

    // Clicking Save & Edit in Studio saves once, replaces disabled filters with Saved Filter summary,
    // and invokes onOpenInEditor with the saved photo
    fireEvent.click(saveAndEditBtn);
    await waitFor(() => {
      expect(onOpenInEditor).toHaveBeenCalledTimes(1);
      expect(onOpenInEditor).toHaveBeenCalledWith(savedDto);
    });
    expect(onSavedToLibrary).toHaveBeenCalledWith(savedDto);
    expect(presignCalls).toBe(1);
    expect(screen.getByRole('heading', { level: 2, name: 'Saved Filter' })).toBeInTheDocument();
    expect(screen.getByText(/Saved with Original/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vintage' })).not.toBeInTheDocument();

    // Post-save: Edit in Studio is promoted to primary and opens immediately with no second upload
    const postSaveEditBtn = screen.getByRole('button', { name: 'Edit in Studio' });
    expect(postSaveEditBtn.className).toContain('bg-[#C43670]');
    fireEvent.click(postSaveEditBtn);
    expect(onOpenInEditor).toHaveBeenCalledTimes(2);
    expect(presignCalls).toBe(1);
  });

  it('locks setup and filter controls while unready and mid-countdown, keeps aria-live mounted, and supports Cancel + Esc countdown abort', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    let resolveCamera;
    const stopTrackSpy = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveCamera = () => resolve({ getTracks: () => [{ stop: stopTrackSpy }] });
            })
        ),
      },
    });
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1280);
    vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(720);

    const onExitBooth = vi.fn();
    const { container } = renderBooth({ onExitBooth });

    // Stage heading is sr-only (active tab titles the view), status pill sits in viewfinder corner,
    // polite live region is permanently mounted, shutter exposes aria-keyshortcuts="Space",
    // and countdown buttons are >=44x44px
    const stageHeading = screen.getByRole('heading', { level: 2, name: 'Photo Booth' });
    expect(stageHeading).toBeInTheDocument();
    expect(stageHeading.className).toContain('sr-only');
    // Loading state uses a single centered status card (no duplicate top-bar pill)
    expect(container.querySelector('[data-stage-status-pill="true"]')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Starting camera...');
    const liveRegion = container.querySelector('[aria-live="polite"]');
    expect(liveRegion).not.toBeNull();
    expect(liveRegion.textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Capture Photo' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Space'
    );

    // Setup controls locked and filters drawer hidden while camera is connecting
    const timerPill = container.querySelector('[data-timer-pill="true"]');
    expect(timerPill.className).toContain('min-h-11');
    expect(timerPill).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Switch to Rear' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mirror: On' })).toBeDisabled();
    expect(container.querySelector('#booth-filters-drawer')).toBeNull();

    // Resolve camera -> controls unlock; Filters overlay drawer opens with 3 filter groups,
    // Filter Intensity hidden on Original, active checkmark marks Original
    resolveCamera();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Capture Photo' })).not.toBeDisabled();
    });
    expect(screen.getByRole('button', { name: 'Switch to Rear' })).not.toBeDisabled();
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      'Filters & Props'
    );

    fireEvent.click(container.querySelector('[data-filters-drawer-trigger="true"]'));
    const filtersDrawer = container.querySelector('#booth-filters-drawer');
    expect(filtersDrawer).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('heading', { level: 2, name: 'Filters & Props' })).toBeInTheDocument();
    expect(filtersDrawer.querySelector('[data-booth-props-section="true"]')).not.toBeNull();
    expect(filtersDrawer.querySelector('[data-booth-filters-section="true"]')).not.toBeNull();
    expect(screen.getByText('Add accessories like hats and sunglasses.')).toBeInTheDocument();
    expect(screen.getByText("Change the photo's appearance.")).toBeInTheDocument();
    // Selecting, switching, and removing props updates aria-pressed and top pill readout
    const sunglassesBtn = screen.getByRole('button', { name: 'Sunglasses' });
    const cowboyHatBtn = screen.getByRole('button', { name: 'Cowboy Hat' });
    const propOffBtn = screen.getByRole('button', { name: 'Off' });
    expect(propOffBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(sunglassesBtn);
    expect(sunglassesBtn).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      'Sunglasses'
    );
    fireEvent.click(cowboyHatBtn);
    expect(cowboyHatBtn).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      'Cowboy Hat'
    );
    fireEvent.click(propOffBtn);
    expect(propOffBtn).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      'Filters & Props'
    );
    // Filters drawer anchors below the top-right Filters button with a visual connector notch,
    // leaving top-left Setup/Exit uncovered and clickable above the z-40 backdrop
    expect(filtersDrawer.className).toContain('booth-filters-popover');
    expect(filtersDrawer.className).toContain('md:right-3');
    expect(filtersDrawer.className).toContain(
      'md:top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)]'
    );
    expect(filtersDrawer.querySelector('[data-filters-connector="true"]')).not.toBeNull();
    expect(
      container.querySelector('[data-filters-drawer-trigger="true"]')
    ).toHaveAttribute('data-filters-connected', 'true');
    expect(container.querySelector('[data-camera-top-controls="true"]').className).toContain(
      'z-[45]'
    );
    expect(container.querySelector('[data-edit-setup-trigger="true"]')).not.toBeDisabled();
    expect(container.querySelector('[data-exit-booth-trigger="true"]')).not.toBeDisabled();
    expect(screen.getByRole('group', { name: 'Filter categories' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Natural' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Color & Film' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Monochrome' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Original' }).querySelector('[data-selected-check="true"]')
    ).not.toBeNull();
    expect(screen.queryByLabelText('Filter Intensity')).not.toBeInTheDocument();

    // Select Vintage -> Filter Intensity reveals BELOW filter grid (zero layout jump),
    // with 44px hit box, aria-valuetext, active checkmark, and Hold to Compare Original
    const vintageBtn = screen.getByRole('button', { name: 'Vintage' });
    expect(vintageBtn.className).toContain('min-w-0');
    expect(vintageBtn.className).not.toContain('min-w-[88px]');
    expect(vintageBtn.closest('[data-filter-preset-grid="true"]').className).toContain(
      'md:grid-cols-2'
    );
    fireEvent.click(vintageBtn);
    expect(vintageBtn.querySelector('[data-selected-check="true"]')).not.toBeNull();
    const filterGroupsEl = container.querySelector('[data-filter-groups="true"]');
    const intensitySection = container.querySelector('[data-filter-intensity-section="true"]');
    expect(
      Boolean(
        filterGroupsEl.compareDocumentPosition(intensitySection) & Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);
    const slider = screen.getByLabelText('Filter Intensity');
    expect(slider).toHaveAttribute('aria-valuetext', '100%');
    expect(slider.className).toContain('min-h-11');
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      'Vintage · 100%'
    );

    // Adjust intensity -> Reset button appears and snaps back to 100%
    fireEvent.change(slider, { target: { value: '60' } });
    expect(slider).toHaveAttribute('aria-valuetext', '60%');
    fireEvent.click(screen.getByRole('button', { name: 'Reset filter intensity to 100%' }));
    expect(slider).toHaveAttribute('aria-valuetext', '100%');

    // Press-and-hold Compare Original previews raw unfiltered video and releases cleanly on cancel/up
    const compareBtn = screen.getByRole('button', { name: 'Hold to compare' });
    const liveVideo = screen.getByLabelText('Live camera preview');
    expect(liveVideo.style.filter).toContain('sepia');
    fireEvent.pointerDown(compareBtn, { pointerId: 1 });
    expect(liveVideo.style.filter).toBe('none');
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      'Original (Comparing)'
    );
    fireEvent.pointerCancel(compareBtn);
    expect(liveVideo.style.filter).toContain('sepia');

    // Close Filters overlay drawer via Done
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(container.querySelector('#booth-filters-drawer')).toBeNull();

    // Open Timer pill popover -> verify all 4 options meet >=44x44px touch targets -> pick 3s
    fireEvent.click(timerPill);
    for (const label of ['Off', '3s', '5s', '10s']) {
      const btn = screen.getByRole('button', { name: label });
      expect(btn.className).toContain('min-h-11');
      expect(btn.className).toContain('min-w-11');
    }
    fireEvent.click(screen.getByRole('button', { name: '3s' }));
    fireEvent.click(screen.getByRole('button', { name: 'Capture Photo' }));

    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    expect(cancelBtn).toHaveAttribute('aria-keyshortcuts', 'Escape');
    expect(document.activeElement).toBe(cancelBtn);
    expect(liveRegion.textContent).toContain('Capturing in 3 seconds');
    expect(screen.getByRole('button', { name: 'Switch to Rear' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mirror: On' })).toBeDisabled();
    expect(timerPill).toBeDisabled();
    expect(container.querySelector('[data-filters-drawer-trigger="true"]')).toBeDisabled();

    fireEvent.click(cancelBtn);
    expect(liveRegion.textContent).toBe('Countdown cancelled');
    expect(screen.getByRole('button', { name: 'Switch to Rear' })).not.toBeDisabled();
    expect(container.querySelector('[data-filters-drawer-trigger="true"]')).not.toBeDisabled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Capture Photo' }));

    // Start 3s countdown again -> Escape cancels cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Capture Photo' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Capture Photo' })).not.toBeDisabled();
  });

  it('supports Space capture shortcut (without hijacking focused buttons), WYSIWYG cover framing, and 150ms motion-reduce-safe shutter flash', async () => {
    mockWorkingCameraAndCanvas();

    const { container } = renderBooth();

    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    // Fullscreen overlay stage mounts edge-to-edge with full-bleed object-cover live camera
    const fullscreenStage = container.querySelector('[data-fullscreen-capture-stage="true"]');
    expect(fullscreenStage).not.toBeNull();
    expect(fullscreenStage.className).toContain('fixed');
    expect(fullscreenStage.className).toContain('inset-0');
    const videoEl = screen.getByLabelText('Live camera preview');
    expect(videoEl.className).toContain('object-cover');
    expect(videoEl.className).toContain('h-full');
    expect(videoEl.className).toContain('w-full');

    const controlsDeck = container.querySelector('[data-booth-controls-deck="true"]');
    expect(controlsDeck).not.toBeNull();
    expect(controlsDeck.contains(captureBtn)).toBe(true);

    // Desktop shortcut hint (· Space) is hidden on touch-only devices via hover/pointer media query
    const shortcutHint = container.querySelector('[data-desktop-shortcut-hint="true"]');
    expect(shortcutHint).not.toBeNull();
    expect(shortcutHint.textContent).toContain('Space');
    expect(shortcutHint.className).toContain('hidden');
    expect(shortcutHint.className).toContain('[@media(hover:hover)_and_(pointer:fine)]:inline');

    // Space dispatched from another interactive button does NOT fire global shutter capture
    const mirrorBtn = screen.getByRole('button', { name: 'Mirror: On' });
    fireEvent.keyDown(mirrorBtn, { key: ' ', code: 'Space' });
    expect(screen.queryByAltText('Photo Booth capture preview')).not.toBeInTheDocument();

    // Space on non-interactive page surface triggers capture + 150ms shutter flash
    const flashEl = container.querySelector('[data-shutter-flash]');
    expect(flashEl).not.toBeNull();
    expect(flashEl.className).toContain('motion-reduce:hidden');
    expect(flashEl).toHaveAttribute('data-shutter-flash', 'idle');

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
        await vi.advanceTimersByTimeAsync(0);
      });

      const previewImg = screen.getByAltText('Photo Booth capture preview');
      expect(previewImg.className).toContain('object-contain');
      expect(previewImg.className).not.toContain('object-cover');
      expect(previewImg.parentElement.className).not.toContain('aspect-[4/3]');
      expect(previewImg.parentElement.className).not.toContain('aspect-video');
      expect(flashEl).toHaveAttribute('data-shutter-flash', 'active');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });
      expect(flashEl).toHaveAttribute('data-shutter-flash', 'idle');
    } finally {
      vi.useRealTimers();
    }
  });

  it('collapses filters on camera error, resets 0% intensity when switching presets, and supports non-destructive post-capture filtering with capture specs', async () => {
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
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1280);
    vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(720);

    const appliedFilters = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      _filter: '',
      set filter(val) {
        this._filter = val;
        appliedFilters.push(val);
      },
      get filter() {
        return this._filter;
      },
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => {
      cb(new Blob(['0123456789abcdef'], { type: type || 'image/jpeg' }));
    });

    const { container } = renderBooth();

    // Camera error -> filter drawer hidden, status pill visible in fullscreen corner
    await screen.findByText('Camera permission blocked');
    expect(container.querySelector('#booth-filters-drawer')).toBeNull();
    expect(container.querySelector('[data-filters-drawer-trigger="true"]')).toBeNull();
    const offlinePill = container.querySelector('[data-stage-status-pill="true"]');
    expect(offlinePill).toHaveTextContent('Camera offline');

    // Retry succeeds -> open Filters drawer to pick Warm / Sepia
    fireEvent.click(screen.getByRole('button', { name: 'Retry Camera' }));
    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    fireEvent.click(container.querySelector('[data-filters-drawer-trigger="true"]'));

    // Switching from 0% intensity to another non-original preset resets intensity to 100%
    fireEvent.click(screen.getByRole('button', { name: 'Warm' }));
    fireEvent.change(screen.getByLabelText('Filter Intensity'), { target: { value: '0' } });
    expect(screen.getByLabelText('Filter Intensity')).toHaveAttribute('aria-valuetext', '0%');

    fireEvent.click(screen.getByRole('button', { name: 'Sepia' }));
    expect(screen.getByLabelText('Filter Intensity')).toHaveAttribute('aria-valuetext', '100%');
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    // Capture -> exits fullscreen into normal Review & filters remain interactive post-capture
    fireEvent.click(captureBtn);
    const previewImg = await screen.findByAltText('Photo Booth capture preview');
    expect(container.querySelector('[data-fullscreen-capture-stage="true"]')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Photo Filters' })).toBeInTheDocument();
    expect(container.querySelector('[data-capture-specs="true"]')).toHaveTextContent(
      '1280 × 720 · 16 B · Sepia 100%'
    );

    // Switch filter & intensity AFTER snapping -> preview, corner pill, specs, and export update
    fireEvent.click(screen.getByRole('button', { name: 'B&W' }));
    fireEvent.change(screen.getByLabelText('Filter Intensity'), { target: { value: '50' } });

    expect(previewImg.style.filter).toContain('grayscale(0.50)');
    expect(container.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      'B&W · 50%'
    );
    expect(container.querySelector('[data-capture-specs="true"]')).toHaveTextContent(
      '1280 × 720 · Updating… · B&W 50%'
    );

    // Wait for debounced non-destructive re-render to bake B&W 50% onto canvas and refresh size readout
    await waitFor(() => {
      expect(appliedFilters.some((f) => f.includes('grayscale(0.50)'))).toBe(true);
      expect(container.querySelector('[data-capture-specs="true"]')).toHaveTextContent(
        '1280 × 720 · 16 B · B&W 50%'
      );
    });
  });

  it('maps camera err.name codes to plain-language guidance, hides camera switch on single-camera devices, shows New Album when empty, and renders privacy cue', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const makeDomError = (name, message) => {
      const err = new Error(message);
      err.name = name;
      return err;
    };

    const getUserMediaMock = vi
      .fn()
      .mockRejectedValueOnce(makeDomError('NotFoundError', 'Requested device not found'))
      .mockRejectedValueOnce(makeDomError('NotReadableError', 'Could not start video source'))
      .mockRejectedValueOnce(makeDomError('OverconstrainedError', 'Constraints not satisfied'))
      .mockResolvedValue({
        getTracks: () => [{ stop: vi.fn() }],
      });

    const enumerateDevicesMock = vi.fn().mockResolvedValue([
      { kind: 'videoinput', deviceId: 'cam_1' },
      { kind: 'audioinput', deviceId: 'mic_1' },
    ]);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: getUserMediaMock,
        enumerateDevices: enumerateDevicesMock,
      },
    });
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1280);
    vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(720);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      filter: '',
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type) => {
      cb(new Blob(['jpeg-bytes'], { type: type || 'image/jpeg' }));
    });

    const onUploadInstead = vi.fn();
    renderBooth({ albums: [], onUploadInstead });

    // 1. NotFoundError -> plain language + perched stationery camera accent + transparent Leave Booth fallback
    expect(await screen.findByText('No camera detected')).toBeInTheDocument();
    expect(document.querySelector('[data-stationery-accent="camera"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Leave Booth & Upload Photo' }));
    expect(onUploadInstead).toHaveBeenCalledTimes(1);

    // 2. NotReadableError -> busy in another app
    fireEvent.click(screen.getByRole('button', { name: 'Retry Camera' }));
    expect(await screen.findByText('Camera is busy in another app')).toBeInTheDocument();

    // 3. OverconstrainedError -> lens unavailable
    fireEvent.click(screen.getByRole('button', { name: 'Retry Camera' }));
    expect(await screen.findByText('Selected camera lens unavailable')).toBeInTheDocument();

    // 4. Retry succeeds on single-camera device -> Switch camera hidden, Mirror: On + privacy cue shown
    fireEvent.click(screen.getByRole('button', { name: 'Retry Camera' }));
    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    expect(screen.queryByRole('button', { name: /Switch to/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mirror: On' })).toBeInTheDocument();
    expect(
      screen.getByText('Camera stays on your device. Downloads strip GPS.')
    ).toBeInTheDocument();

    // 5. Post-capture with empty albums opens inline quick-create album without leaving Photo Booth
    fireEvent.click(captureBtn);
    await screen.findByAltText('Photo Booth capture preview');
    expect(screen.getByRole('button', { name: 'Save to Library' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New Album' }));
    expect(screen.getByRole('region', { name: 'Create new album' })).toBeInTheDocument();
    expect(screen.getByAltText('Photo Booth capture preview')).toBeInTheDocument();
  });

  it('creates an album inline without discarding an unsaved capture, preserves input on API error, and auto-attaches when already saved', async () => {
    mockWorkingCameraAndCanvas();

    let createAttempts = 0;
    const createdPayloads = [];
    const albumAddCalls = [];
    const savedPhotoDto = {
      id: 'photo_inline_album_1',
      filename: 'photostudio-2026-11-30-1330.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 16,
      editedBytes: 0,
      width: 1280,
      height: 720,
      capturedAt: '2026-11-30T05:30:00.000Z',
      caption: null,
      tags: [],
      isTrashed: false,
      trashedAt: null,
      createdAt: '2026-11-30T05:30:00.000Z',
      updatedAt: '2026-11-30T05:30:00.000Z',
      thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/thumb/inline.webp',
      viewUrl: 'https://res.cloudinary.com/demo/image/upload/orig/inline.jpg',
    };

    axios.defaults.adapter = vi.fn(async (config) => {
      const uri = axios.getUri(config);
      const method = config.method?.toUpperCase();
      const parsed = new URL(uri, 'http://localhost');

      if (parsed.pathname === '/api/albums' && method === 'POST') {
        createAttempts += 1;
        const body = JSON.parse(config.data);
        createdPayloads.push(body);
        if (createAttempts === 1) {
          throw new axios.AxiosError('Album service busy', 'ERR_BAD_RESPONSE', config, null, {
            status: 500,
            statusText: 'Internal Server Error',
            headers: {},
            config,
            data: { error: { code: 'ALBUM_FAILED', message: 'Album service busy' } },
          });
        }
        const id = createAttempts === 2 ? 'album_inline_1' : 'album_inline_2';
        return adapterResponse(
          config,
          {
            album: {
              id,
              title: body.title,
              description: null,
              customDate: body.customDate ?? null,
              coverPhotoId: null,
              coverThumbnailUrl: null,
              sortPreference: 'date_taken_desc',
              photoCount: 0,
              createdAt: '2026-11-30T05:30:00.000Z',
              updatedAt: '2026-11-30T05:30:00.000Z',
            },
          },
          201
        );
      }

      if (parsed.pathname === '/api/photos/presign-batch' && method === 'POST') {
        return adapterResponse(
          config,
          {
            items: [
              {
                photoId: savedPhotoDto.id,
                filename: savedPhotoDto.filename,
                mimeType: 'image/jpeg',
                sizeBytes: 16,
                objectKey: 'originals/user_maya/photo_inline_album_1.jpg',
                uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
                method: 'POST',
                headers: {},
                fields: { api_key: '123', timestamp: '1', public_id: 'p1', signature: 'sig' },
                expiresAt: '2026-11-30T06:00:00.000Z',
              },
            ],
          },
          201
        );
      }

      if (uri === 'https://api.cloudinary.com/v1_1/demo/image/upload' && method === 'POST') {
        return adapterResponse(config, null, 200);
      }

      if (parsed.pathname === `/api/photos/${savedPhotoDto.id}/complete` && method === 'POST') {
        return adapterResponse(config, {
          photo: savedPhotoDto,
          user: {
            id: 'user_maya',
            email: 'maya@example.com',
            username: 'maya',
            storageUsedBytes: 16,
            storageQuotaBytes: DEFAULT_QUOTA_BYTES,
            createdAt: '2026-11-17T04:00:00.000Z',
          },
        });
      }

      if (/^\/api\/albums\/[^/]+\/photos$/.test(parsed.pathname) && method === 'POST') {
        const albumId = parsed.pathname.split('/')[3];
        const body = JSON.parse(config.data);
        albumAddCalls.push({ albumId, photoIds: body.photoIds });
        return adapterResponse(config, {
          album: {
            id: albumId,
            title: albumId === 'album_inline_1' ? 'Graduation Night 🎉' : 'After Party',
            description: null,
            customDate: null,
            coverPhotoId: savedPhotoDto.id,
            coverThumbnailUrl: savedPhotoDto.thumbnailUrl,
            sortPreference: 'date_taken_desc',
            photoCount: 1,
            createdAt: '2026-11-30T05:30:00.000Z',
            updatedAt: '2026-11-30T05:30:00.000Z',
          },
          addedCount: 1,
        });
      }

      return adapterResponse(config, {}, 404);
    });

    const onAlbumCreated = vi.fn();
    renderBooth({ albums: [], onAlbumCreated });

    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    fireEvent.click(captureBtn);
    await screen.findByAltText('Photo Booth capture preview');

    // Review keeps Photo Filters, Album controls, and Hold to compare visible with zero <details> disclosures
    const reviewLayout = document.querySelector('[data-review-layout="true"]');
    expect(reviewLayout.querySelector('details')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Photo Filters' })).toBeInTheDocument();
    const primaryRow = screen.getByRole('group', { name: 'Review actions' });
    expect(reviewLayout.querySelector('[data-review-album-controls="true"]')).not.toBeNull();
    expect(primaryRow.contains(screen.getByRole('button', { name: 'Retake' }))).toBe(true);
    expect(primaryRow.contains(screen.getByRole('button', { name: 'Save to Library' }))).toBe(true);
    const compareBar = document.querySelector('[data-review-compare-bar="true"]');
    expect(
      document.querySelector('[data-review-preview-sticky="true"]').contains(compareBar)
    ).toBe(true);
    expect(compareBar.querySelector('[data-compare-original="true"]')).toBeDisabled();

    // Open inline album form -> focuses title input
    fireEvent.click(screen.getByRole('button', { name: 'New Album' }));
    const titleInput = screen.getByLabelText('Album Title');
    expect(document.activeElement).toBe(titleInput);
    expect(primaryRow.contains(screen.getByRole('button', { name: 'Create Album' }))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save to Library' })).toBeNull();

    // Blank submission validates inline
    fireEvent.click(screen.getByRole('button', { name: 'Create Album' }));
    expect(screen.getByText('Enter an album title to continue.')).toBeInTheDocument();

    // Fill emoji title + date -> first API failure preserves user input
    fireEvent.change(titleInput, { target: { value: 'Graduation Night 🎉' } });
    fireEvent.change(screen.getByLabelText('Event Date (optional)'), {
      target: { value: '2026-11-30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Album' }));
    expect(await screen.findByText('Something went wrong. Please try again.')).toBeInTheDocument();
    expect(titleInput).toHaveValue('Graduation Night 🎉');

    // Retry succeeds -> album auto-selected, unsaved capture intact
    fireEvent.click(screen.getByRole('button', { name: 'Create Album' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Create new album' })).not.toBeInTheDocument();
    });
    expect(screen.getByAltText('Photo Booth capture preview')).toBeInTheDocument();
    expect(screen.getByLabelText('Album')).toHaveValue('album_inline_1');
    expect(onAlbumCreated).toHaveBeenCalledTimes(1);
    expect(createdPayloads[1]).toEqual({
      title: 'Graduation Night 🎉',
      customDate: '2026-11-30T00:00:00.000Z',
    });

    // Elevated notice sits directly beneath the sticky preview wrapper, and unfiltered Review hides Original pill
    const stickyPreviewWrap = document.querySelector('[data-review-preview-sticky="true"]');
    expect(stickyPreviewWrap).not.toBeNull();
    expect(stickyPreviewWrap.contains(document.querySelector('[data-booth-notice="true"]'))).toBe(true);
    expect(document.querySelector('[data-active-filter-pill="true"]')).toBeNull();

    // Filtering triggers Updating preview... busy state, enables Hold to compare below preview, and displays the active filter pill
    fireEvent.click(screen.getByRole('button', { name: /Warm/i }));
    expect(document.querySelector('[data-recompositing-indicator="true"]')).toHaveTextContent(
      'Updating preview…'
    );
    expect(document.querySelector('[data-active-filter-pill="true"]')).toHaveTextContent(
      /Warm · 100%/i
    );
    const reviewCompareBtn = screen.getByRole('button', { name: 'Hold to compare' });
    expect(reviewCompareBtn).not.toBeDisabled();
    fireEvent.pointerDown(reviewCompareBtn, { pointerId: 1 });
    expect(screen.getByRole('button', { name: 'Showing original' })).toBeInTheDocument();
    fireEvent.pointerCancel(reviewCompareBtn);
    expect(screen.getByRole('button', { name: 'Hold to compare' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Original' }));

    // Save photo -> primary CTA reflects the newly selected album target directly
    const saveWithAlbumBtn = screen.getByRole('button', {
      name: /Save to Library · Graduation Night/i,
    });
    fireEvent.click(saveWithAlbumBtn);
    await waitFor(() => {
      expect(
        screen.getByText('Saved to your library and added to "Graduation Night 🎉".')
      ).toBeInTheDocument();
    });
    expect(albumAddCalls).toEqual([{ albumId: 'album_inline_1', photoIds: [savedPhotoDto.id] }]);

    // Creating a second inline album post-save automatically attaches the saved photo
    fireEvent.click(screen.getByRole('button', { name: 'New Album' }));
    fireEvent.change(screen.getByLabelText('Album Title'), { target: { value: 'After Party' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Album' }));
    await waitFor(() => {
      expect(screen.getByText('Created "After Party" and added your photo.')).toBeInTheDocument();
    });
    expect(albumAddCalls).toEqual([
      { albumId: 'album_inline_1', photoIds: [savedPhotoDto.id] },
      { albumId: 'album_inline_2', photoIds: [savedPhotoDto.id] },
    ]);
  });

  it('auto-disables mirroring on Rear camera (remembering Front preference) and cycles deviceId on multi-webcam desktops', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const getUserMediaMock = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    });
    const enumerateDevicesMock = vi.fn().mockResolvedValue([
      { kind: 'videoinput', deviceId: 'front' },
      { kind: 'videoinput', deviceId: 'rear' },
    ]);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: getUserMediaMock,
        enumerateDevices: enumerateDevicesMock,
      },
    });

    const { unmount } = renderBooth();

    const switchBtn = await screen.findByRole('button', { name: 'Switch to Rear' });
    await waitFor(() => expect(switchBtn).not.toBeDisabled());
    const mirrorBtn = screen.getByRole('button', { name: 'Mirror: On' });
    expect(mirrorBtn).toHaveAttribute('aria-pressed', 'true');

    // Switch to Rear -> requests environment lens and automatically disables mirroring (Mirror: Off)
    fireEvent.click(switchBtn);
    const switchToFrontBtn = await screen.findByRole('button', { name: 'Switch to Front' });
    await waitFor(() => expect(switchToFrontBtn).not.toBeDisabled());
    expect(getUserMediaMock).toHaveBeenLastCalledWith({
      video: { facingMode: 'environment' },
      audio: false,
    });
    expect(screen.getByRole('button', { name: 'Mirror: Off' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    // Switch back to Front -> restores remembered Front mirror preference (Mirror: On)
    fireEvent.click(switchToFrontBtn);
    const switchToRearAgain = await screen.findByRole('button', { name: 'Switch to Rear' });
    await waitFor(() => expect(switchToRearAgain).not.toBeDisabled());
    expect(screen.getByRole('button', { name: 'Mirror: On' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // User turns off Front mirror -> Rear -> Front remembers Mirror: Off
    fireEvent.click(screen.getByRole('button', { name: 'Mirror: On' }));
    expect(screen.getByRole('button', { name: 'Mirror: Off' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    fireEvent.click(switchToRearAgain);
    const backToFrontBtn = await screen.findByRole('button', { name: 'Switch to Front' });
    await waitFor(() => expect(backToFrontBtn).not.toBeDisabled());
    fireEvent.click(backToFrontBtn);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Switch to Rear' })).not.toBeDisabled()
    );
    expect(screen.getByRole('button', { name: 'Mirror: Off' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    unmount();

    // Multi-webcam desktop: cycles explicit deviceId via enumerateDevices + track.getSettings()
    const desktopGetUserMedia = vi
      .fn()
      .mockResolvedValueOnce({
        getTracks: () => [{ stop: vi.fn() }],
        getVideoTracks: () => [{ getSettings: () => ({ deviceId: 'cam_builtin' }) }],
      })
      .mockResolvedValueOnce({
        getTracks: () => [{ stop: vi.fn() }],
        getVideoTracks: () => [{ getSettings: () => ({ deviceId: 'cam_usb_c920' }) }],
      });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: desktopGetUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'videoinput', deviceId: 'cam_builtin', label: 'Built-in Webcam' },
          { kind: 'videoinput', deviceId: 'cam_usb_c920', label: 'Logitech C920' },
        ]),
      },
    });

    renderBooth();

    const desktopSwitchBtn = await screen.findByRole('button', { name: 'Switch Camera' });
    await waitFor(() => expect(desktopSwitchBtn).not.toBeDisabled());
    fireEvent.click(desktopSwitchBtn);

    await waitFor(() => {
      expect(desktopGetUserMedia).toHaveBeenLastCalledWith({
        video: { deviceId: { exact: 'cam_usb_c920' } },
        audio: false,
      });
    });
  });

  it('announces 10s countdown politely (start + final 3-2-1) and releases warm stream after idle review timeout', async () => {
    vi.useFakeTimers();
    try {
      const { stopTrackSpy } = mockWorkingCameraAndCanvas();
      const { container } = renderBooth();

      // Flush getUserMedia promise microtasks
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      const captureBtn = screen.getByRole('button', { name: 'Capture Photo' });
      expect(captureBtn).not.toBeDisabled();

      const liveRegion = container.querySelector('[aria-live="polite"]');
      fireEvent.click(container.querySelector('[data-timer-pill="true"]'));
      fireEvent.click(screen.getByRole('button', { name: '10s' }));
      fireEvent.click(captureBtn);

      expect(liveRegion.textContent).toContain('Capturing in 10 seconds');

      // Advancing 6 seconds (to 4s remaining) does NOT spam intermediate ticks
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });
      expect(liveRegion.textContent).toContain('Capturing in 10 seconds');

      // Final 3, 2, 1 cues announce politely
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(liveRegion.textContent).toBe('3');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(liveRegion.textContent).toBe('2');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(liveRegion.textContent).toBe('1');

      // Capture completes at 0 -> warm stream is paused, not stopped yet
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(screen.getByAltText('Photo Booth capture preview')).toBeInTheDocument();
      expect(stopTrackSpy).not.toHaveBeenCalled();

      // After idle review timeout, hardware stream is released automatically
      await act(async () => {
        await vi.advanceTimersByTimeAsync(REVIEW_WARM_STREAM_TIMEOUT_MS);
      });
      expect(stopTrackSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sanitizes raw network errors into plain guidance and offsets sticky review below the app header', async () => {
    mockWorkingCameraAndCanvas();
    axios.defaults.adapter = vi.fn(async () => {
      throw new Error('Network Error');
    });

    const { container } = renderBooth();
    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());
    // Mobile Classic Booth places frequently used camera controls in the bottom thumb zone (static top-right on md+)
    const actionTray = container.querySelector('[data-camera-action-tray="true"]');
    expect(actionTray.className).toContain('fixed');
    expect(actionTray.className).toContain('md:static');

    fireEvent.click(captureBtn);
    const reviewPreviewImg = await screen.findByAltText('Photo Booth capture preview');
    // Mobile Review enlarges the preview frame while keeping original aspect ratio and face-focused filter swatches
    const reviewPreviewFrame = container.querySelector('[data-review-preview-frame="true"]');
    expect(reviewPreviewFrame.className).toContain('max-h-[48dvh]');
    expect(reviewPreviewImg.className).toContain('max-h-[45dvh]');
    expect(reviewPreviewImg.className).toContain('object-contain');
    const swatchImgs = container.querySelectorAll('[data-filter-swatch-img="true"]');
    expect(swatchImgs.length).toBeGreaterThan(0);
    expect(swatchImgs[0].className).toContain('object-[center_22%]');

    const stickyPreview = container.querySelector('[data-review-preview-sticky="true"]');
    const inspectorAside = screen.getByRole('complementary', { name: 'Photo Booth filters' });
    const tools = inspectorAside.closest('.booth-review-tools');
    expect(tools).not.toBeNull();
    expect(tools).not.toContainElement(stickyPreview);
    expect(tools).not.toContainElement(screen.getByRole('group', { name: 'Review actions' }));

    // Full-size zoom preview modal opens with focus trap, closes on Escape, and restores focus
    const zoomBtn = screen.getByRole('button', { name: /Zoom — view full-size preview/i });
    fireEvent.click(zoomBtn);
    const zoomDialog = screen.getByRole('dialog', { name: 'Full-Size Preview' });
    expect(zoomDialog).toHaveAttribute('aria-modal', 'true');
    const closeZoomBtn = screen.getByRole('button', { name: 'Close full-size preview' });
    expect(document.activeElement).toBe(closeZoomBtn);
    expect(screen.getByAltText('Full-size Photo Booth capture preview').className).toContain(
      'object-contain'
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Full-Size Preview' })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(zoomBtn);

    fireEvent.click(screen.getByRole('button', { name: 'Save to Library' }));
    expect(
      await screen.findByText('Check your internet connection and try again.')
    ).toBeInTheDocument();
  });

  it('marks background shell siblings inert and wraps Tab/Shift+Tab inside fullscreen capture until exit', async () => {
    mockWorkingCameraAndCanvas();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={client}>
        <div data-shell="true">
          <header data-outside-header="true">
            <button type="button">Outside Header Action</button>
          </header>
          <main>
            <PhotoBoothView initialStage="capture" />
          </main>
        </div>
      </QueryClientProvider>
    );

    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    const outsideHeader = container.querySelector('[data-outside-header="true"]');
    const stage = container.querySelector('[data-fullscreen-capture-stage="true"]');
    expect(stage).toHaveAttribute('role', 'dialog');
    expect(stage).toHaveAttribute('aria-modal', 'true');
    expect(outsideHeader).toHaveAttribute('inert');
    expect(outsideHeader).toHaveAttribute('aria-hidden', 'true');

    // Shift+Tab from the first focusable wraps to the last focusable inside capture stage
    const stageButtons = Array.from(stage.querySelectorAll('button:not([disabled])'));
    stageButtons[0].focus();
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(stageButtons[stageButtons.length - 1]);

    // Tab from the last focusable wraps back to the first focusable inside capture stage
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(stageButtons[0]);

    // Opening and closing an inner popover keeps outsideHeader inert while still in capture
    fireEvent.click(screen.getByRole('button', { name: 'Timer: Off' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(outsideHeader).toHaveAttribute('inert');
    expect(outsideHeader).toHaveAttribute('aria-hidden', 'true');

    // Capturing exits fullscreen to Review and restores outsideHeader cleanly
    fireEvent.click(captureBtn);
    await screen.findByAltText('Photo Booth capture preview');
    expect(outsideHeader).not.toHaveAttribute('inert');
    expect(outsideHeader).not.toHaveAttribute('aria-hidden');
  });

  it('opens stage-aware Photo Booth Guide during Capture and Review without firing camera shortcuts', async () => {
    const { stopTrackSpy } = mockWorkingCameraAndCanvas();
    const { container } = renderBooth();

    const captureBtn = await screen.findByRole('button', { name: 'Capture Photo' });
    await waitFor(() => expect(captureBtn).not.toBeDisabled());

    // Capture Help button opens Photo Booth Guide with capture tips and shortcuts
    const captureHelpBtn = container.querySelector('[data-booth-help-trigger="true"]');
    expect(captureHelpBtn).not.toBeNull();
    fireEvent.click(captureHelpBtn);

    const captureHelpDialog = screen.getByRole('dialog', { name: 'Photo Booth Guide' });
    expect(captureHelpDialog).toHaveAttribute('data-booth-help-stage', 'capture');
    expect(captureHelpDialog).toHaveTextContent(/Space/i);
    expect(captureHelpDialog).toHaveTextContent(/Filters & Props/i);

    // Camera shortcuts (Space, M, F, T) are blocked while Help is open and camera stays active
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    fireEvent.keyDown(window, { key: 'm' });
    fireEvent.keyDown(window, { key: 'f' });
    fireEvent.keyDown(window, { key: 't' });
    expect(screen.queryByAltText('Photo Booth capture preview')).not.toBeInTheDocument();
    expect(container.querySelector('#booth-filters-drawer')).toBeNull();
    expect(container.querySelector('#booth-timer-popover')).toBeNull();
    expect(stopTrackSpy).not.toHaveBeenCalled();

    // Pressing Escape closes Help cleanly and restores focus so user can continue shooting
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Photo Booth Guide' })).not.toBeInTheDocument();
    });
    expect(document.activeElement).toBe(captureHelpBtn);

    // Capture photo -> Review stage exposes Help button with Review-specific guide
    fireEvent.click(captureBtn);
    await screen.findByAltText('Photo Booth capture preview');

    const reviewHelpBtn = container.querySelector('[data-booth-help-trigger="true"]');
    expect(reviewHelpBtn).not.toBeNull();
    fireEvent.click(reviewHelpBtn);

    const reviewHelpDialog = screen.getByRole('dialog', { name: 'Photo Booth Guide' });
    expect(reviewHelpDialog).toHaveAttribute('data-booth-help-stage', 'review');
    expect(reviewHelpDialog).toHaveTextContent(/Hold to compare/i);
    expect(reviewHelpDialog).toHaveTextContent(/Save to Library/i);

    // Done button closes Review Help cleanly and returns focus
    fireEvent.click(screen.getByRole('button', { name: 'Done, close guide' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Photo Booth Guide' })).not.toBeInTheDocument();
    });
    expect(document.activeElement).toBe(reviewHelpBtn);
  });
});
