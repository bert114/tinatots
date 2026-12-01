import { BOOTH_COUNTDOWN_SECONDS, BOOTH_FILTER_PRESETS } from '@photostudio/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FlipHorizontal,
  FolderPlus,
  Images,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  Sliders,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import {
  buildCssFilterString,
  captureRawBoothFrame,
  renderFilteredCanvasToBlob,
} from '../../lib/booth-filters';
import { triggerBlobDownload } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import { sharePhotoBlob } from '../../lib/web-share';

const SHUTTER_FLASH_MS = 150;
const POST_CAPTURE_RENDER_DEBOUNCE_MS = 100;
export const REVIEW_WARM_STREAM_TIMEOUT_MS = 15_000;

const FILTER_GROUP_SPECS = [
  { id: 'natural', label: 'Natural', presetIds: ['original', 'vivid', 'soft_glow'] },
  { id: 'color_film', label: 'Color & Film', presetIds: ['warm', 'cool', 'vintage', 'retro_film'] },
  { id: 'monochrome', label: 'Monochrome', presetIds: ['bw', 'sepia', 'high_contrast'] },
];

const BOOTH_FILTER_GROUPS = (() => {
  const byId = new Map(BOOTH_FILTER_PRESETS.map((preset) => [preset.id, preset]));
  const assigned = new Set();
  const groups = FILTER_GROUP_SPECS.map((spec) => {
    const presets = spec.presetIds
      .map((id) => {
        const match = byId.get(id);
        if (match) {
          assigned.add(id);
        }
        return match;
      })
      .filter(Boolean);
    return { id: spec.id, label: spec.label, presets };
  });

  const unassigned = BOOTH_FILTER_PRESETS.filter((preset) => !assigned.has(preset.id));
  if (unassigned.length > 0 && groups[0]) {
    groups[0].presets.push(...unassigned);
  }
  return groups;
})();

function FilterSwatchPreview({ presetId, intensity, previewUrl }) {
  const filterCss = buildCssFilterString(presetId, intensity);

  if (previewUrl) {
    return (
      <img
        src={previewUrl}
        alt=""
        aria-hidden="true"
        style={{ filter: filterCss }}
        className="block h-full w-full object-cover object-center"
      />
    );
  }

  return (
    <svg
      viewBox="0 0 80 44"
      aria-hidden="true"
      focusable="false"
      style={{ filter: filterCss }}
      className="block h-full w-full"
    >
      <rect width="80" height="44" fill="#6AA9D8" />
      <rect y="22" width="80" height="22" fill="#F4C97A" />
      <circle cx="58" cy="14" r="7" fill="#FCEAD2" />
      <path d="M0 32 Q20 18 42 29 T80 26 L80 44 L0 44 Z" fill="#D96B8A" />
      <path d="M0 38 Q24 27 52 36 T80 33 L80 44 L0 44 Z" fill="#4F8F6F" />
      <path d="M0 44 L22 36 L44 44 Z" fill="#2B3040" />
    </svg>
  );
}

const INTERACTIVE_KEY_ROLES = new Set([
  'button',
  'tab',
  'slider',
  'checkbox',
  'radio',
  'switch',
  'menuitem',
  'combobox',
  'listbox',
]);

function isInteractiveKeyTarget(target) {
  if (!(target instanceof Element)) {
    return false;
  }
  if (target.closest('button, input, select, textarea, a, [contenteditable="true"]')) {
    return true;
  }
  const role = target.getAttribute('role');
  return Boolean(role && INTERACTIVE_KEY_ROLES.has(role));
}

function inferFacingFromDeviceLabel(label) {
  const normalized = String(label ?? '');
  if (!normalized) {
    return null;
  }
  if (/\b(back|rear|environment|world)\b/i.test(normalized)) {
    return 'environment';
  }
  if (/\b(front|user|selfie|facetime)\b/i.test(normalized)) {
    return 'user';
  }
  return null;
}

const UNSUPPORTED_CAMERA_ERROR = {
  code: 'NotSupportedError',
  title: 'Camera unavailable in this browser',
  summary: 'This browser or connection does not support live camera capture.',
  steps: 'Open PhotoStudio over HTTPS in a modern browser, or upload a photo from your device.',
};

function describeCameraError(err) {
  const name = String(err?.name ?? '');
  const message = String(err?.message ?? '');

  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    /permission|denied|not allowed/i.test(message)
  ) {
    return {
      code: 'NotAllowedError',
      title: 'Camera permission blocked',
      summary: 'Your browser blocked camera access for PhotoStudio.',
      steps:
        'Click the camera or lock icon in your address bar, allow Camera access, then select Retry Camera.',
    };
  }

  if (
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    /not found|no camera|no device/i.test(message)
  ) {
    return {
      code: 'NotFoundError',
      title: 'No camera detected',
      summary: 'No webcam or phone camera was found on this device.',
      steps: 'Connect a camera or upload a photo from your device instead.',
    };
  }

  if (
    name === 'NotReadableError' ||
    name === 'TrackStartError' ||
    /in use|not readable|could not start/i.test(message)
  ) {
    return {
      code: 'NotReadableError',
      title: 'Camera is busy in another app',
      summary: 'Another app or browser tab is currently using your camera.',
      steps: 'Close other video or camera apps, then select Retry Camera.',
    };
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'OverconstrainedError',
      title: 'Selected camera lens unavailable',
      summary: 'This device could not start the requested camera lens.',
      steps: 'Select Retry Camera to reconnect using your default camera.',
    };
  }

  return {
    code: name || 'CameraError',
    title: 'Camera unavailable',
    summary: 'PhotoStudio could not start your camera.',
    steps:
      'Check that your camera is connected and allowed in browser settings, then select Retry Camera.',
  };
}

function StationeryCameraAccent() {
  return (
    <svg
      viewBox="0 0 96 60"
      aria-hidden="true"
      focusable="false"
      data-stationery-accent="camera"
      className="h-14 w-24 shrink-0"
    >
      {/* Sparkles */}
      <path
        d="M12 18 L14 13 L16 18 L21 20 L16 22 L14 27 L12 22 L7 20 Z"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="83" cy="17" r="3" fill="#F283AF" stroke="#C43670" strokeWidth="2" />
      {/* Camera top viewfinder cap */}
      <path
        d="M35 18 L39 10 H57 L61 18 Z"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Camera shutter button */}
      <rect
        x="26"
        y="13"
        width="7"
        height="5"
        rx="2.5"
        fill="#F283AF"
        stroke="#C43670"
        strokeWidth="2"
      />
      {/* Camera body */}
      <rect
        x="20"
        y="18"
        width="56"
        height="36"
        rx="12"
        fill="#FBD9E5"
        stroke="#C43670"
        strokeWidth="2.5"
      />
      {/* Lens ring */}
      <circle cx="48" cy="36" r="11.5" fill="#FBF4EB" stroke="#C43670" strokeWidth="2.5" />
      <circle cx="48" cy="36" r="6" fill="#F283AF" stroke="#C43670" strokeWidth="2" />
      <circle cx="45.5" cy="33.5" r="2" fill="#FBF4EB" />
      {/* Cute flash dot + rosy cheeks */}
      <circle cx="66.5" cy="26.5" r="2.75" fill="#F3CC97" stroke="#C43670" strokeWidth="2" />
      <ellipse cx="30" cy="43" rx="3.2" ry="1.8" fill="#F283AF" />
      <ellipse cx="66" cy="43" rx="3.2" ry="1.8" fill="#F283AF" />
    </svg>
  );
}

// Cozy Kawaii Stationery tokens (DESIGN.md): Raspberry Rose ink outlines, zero-blur sticker shadows
// reserved strictly for interactive controls, standardized 16px / 24px / 9999px radii, and neutral
// matte (#1E1E20) camera stage.
const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

function secondaryBtn(tone = 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]') {
  return `inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${tone} ${PRESS_FX}`;
}

const SECONDARY_BTN = secondaryBtn();

const PRIMARY_BTN = `inline-flex min-h-11 items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2.5 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`;

export function PhotoBoothView({
  albums = [],
  onSavedToLibrary,
  onOpenInEditor,
  onViewInLibrary,
  onUploadInstead,
  onAlbumCreated,
  onUnsavedCaptureChange,
}) {
  const api = useApiClient();
  const queryClient = useQueryClient();

  const intensityId = useId();
  const albumSelectId = useId();
  const newAlbumTitleId = useId();
  const newAlbumDateId = useId();

  const viewfinderRef = useRef(null);
  const shutterBtnRef = useRef(null);
  const cancelCountdownBtnRef = useRef(null);
  const reviewPrimaryBtnRef = useRef(null);
  const retakeBtnRef = useRef(null);
  const keepPhotoBtnRef = useRef(null);
  const newAlbumTriggerRef = useRef(null);
  const newAlbumTitleInputRef = useRef(null);
  const videoRef = useRef(null);
  const rawCanvasRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const countdownTimerRef = useRef(null);
  const shutterFlashTimerRef = useRef(null);
  const reviewStreamTimerRef = useRef(null);
  const focusShutterOnReadyRef = useRef(false);
  const focusReviewOnCaptureRef = useRef(false);
  const isReviewingRef = useRef(false);
  const frontMirroredRef = useRef(true);
  const comparePointerIdRef = useRef(null);
  const activePreviewUrlRef = useRef(null);
  const isMountedRef = useRef(true);
  const isCapturingRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const albumAssignInFlightRef = useRef(false);
  const createAlbumInFlightRef = useRef(false);
  const onUnsavedCaptureChangeRef = useRef(onUnsavedCaptureChange);
  onUnsavedCaptureChangeRef.current = onUnsavedCaptureChange;

  const [facingMode, setFacingMode] = useState('user');
  const [mirrored, setMirrored] = useState(true);
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const [activeDeviceId, setActiveDeviceId] = useState(null);
  const [videoInputs, setVideoInputs] = useState([]);
  const [countdownSec, setCountdownSec] = useState(0);
  const [activeCountdown, setActiveCountdown] = useState(null);
  const [countdownAnnouncement, setCountdownAnnouncement] = useState('');
  const [isShutterFlashing, setIsShutterFlashing] = useState(false);
  const [presetId, setPresetId] = useState('original');
  const [intensity, setIntensity] = useState(100);
  const [activeMobileFilterGroupId, setActiveMobileFilterGroupId] = useState('natural');
  const [isComparingOriginal, setIsComparingOriginal] = useState(false);
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [cameraReconnectToken, setCameraReconnectToken] = useState(0);
  const [cameraStatus, setCameraStatus] = useState('loading');
  const [cameraError, setCameraError] = useState(null);
  const [videoInputCount, setVideoInputCount] = useState(null);
  const [captured, setCaptured] = useState(null);
  const [savedPhoto, setSavedPhoto] = useState(null);
  const [savedAlbumIds, setSavedAlbumIds] = useState([]);
  const [createdAlbums, setCreatedAlbums] = useState([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState('');
  const [isCreatingAlbum, setIsCreatingAlbum] = useState(false);
  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumDate, setNewAlbumDate] = useState('');
  const [createAlbumStatus, setCreateAlbumStatus] = useState('idle');
  const [createAlbumError, setCreateAlbumError] = useState('');
  const [saveStatus, setSaveStatus] = useState('idle');
  const [editorLaunchPending, setEditorLaunchPending] = useState(false);
  const [albumAssignStatus, setAlbumAssignStatus] = useState('idle');
  const [exportBusy, setExportBusy] = useState(null);
  const [boothNotice, setBoothNotice] = useState(null);
  const [confirmingRetake, setConfirmingRetake] = useState(false);

  const isReviewing = Boolean(captured);
  isReviewingRef.current = isReviewing;
  const isCountdownActive = activeCountdown !== null;
  const hasUnsavedCapture = Boolean(captured && !savedPhoto);
  const isPersistBusy = saveStatus === 'saving' || editorLaunchPending;
  const showFiltersPanel = cameraStatus === 'ready' || isReviewing;
  const areCameraControlsLocked = cameraStatus !== 'ready' || isCountdownActive || isReviewing;
  const canAdjustFilters =
    (!isReviewing && cameraStatus === 'ready' && !isCountdownActive) ||
    (isReviewing && !savedPhoto && !isPersistBusy);
  const areFilterControlsLocked = !canAdjustFilters;

  function revokeActivePreviewUrl() {
    if (activePreviewUrlRef.current && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(activePreviewUrlRef.current);
    }
    activePreviewUrlRef.current = null;
  }

  function notifyUnsavedCapture(nextUnsaved) {
    onUnsavedCaptureChangeRef.current?.(nextUnsaved);
  }

  function clearReviewStreamTimer() {
    if (reviewStreamTimerRef.current) {
      clearTimeout(reviewStreamTimerRef.current);
      reviewStreamTimerRef.current = null;
    }
  }

  function hasWarmLiveStream() {
    if (!streamRef.current) {
      return false;
    }
    const tracks = streamRef.current.getTracks?.() ?? [];
    return tracks.some((track) => track?.readyState !== 'ended');
  }

  function stopActiveStream() {
    clearReviewStreamTimer();
    const hadStream = Boolean(streamRef.current);
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks?.() ?? []) {
        track.stop?.();
      }
      streamRef.current = null;
    }
    if (hadStream && videoRef.current && 'srcObject' in videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  function pauseActiveStreamForReview() {
    clearReviewStreamTimer();
    if (!streamRef.current) {
      return;
    }
    for (const track of streamRef.current.getTracks?.() ?? []) {
      if (track && typeof track === 'object') {
        track.enabled = false;
      }
    }
    reviewStreamTimerRef.current = setTimeout(() => {
      reviewStreamTimerRef.current = null;
      stopActiveStream();
    }, REVIEW_WARM_STREAM_TIMEOUT_MS);
  }

  function resumeWarmStreamForCapture() {
    clearReviewStreamTimer();
    if (!hasWarmLiveStream()) {
      return false;
    }
    for (const track of streamRef.current.getTracks?.() ?? []) {
      if (track && typeof track === 'object') {
        track.enabled = true;
      }
    }
    if (videoRef.current) {
      if ('srcObject' in videoRef.current && videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      void videoRef.current.play?.()?.catch?.(() => {});
    }
    return true;
  }

  function clearCountdownTimer() {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }

  function clearShutterFlashTimer() {
    if (shutterFlashTimerRef.current) {
      clearTimeout(shutterFlashTimerRef.current);
      shutterFlashTimerRef.current = null;
    }
  }

  function triggerShutterFlash() {
    clearShutterFlashTimer();
    setIsShutterFlashing(true);
    shutterFlashTimerRef.current = setTimeout(() => {
      shutterFlashTimerRef.current = null;
      if (isMountedRef.current) {
        setIsShutterFlashing(false);
      }
    }, SHUTTER_FLASH_MS);
  }

  function handleCancelCountdown() {
    clearCountdownTimer();
    focusShutterOnReadyRef.current = true;
    setActiveCountdown(null);
    setCountdownAnnouncement('Countdown cancelled');
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearCountdownTimer();
      clearShutterFlashTimer();
      stopActiveStream();
      revokeActivePreviewUrl();
      onUnsavedCaptureChangeRef.current?.(false);
    };
  }, []);

  useEffect(() => {
    onUnsavedCaptureChangeRef.current?.(hasUnsavedCapture);
  }, [hasUnsavedCapture]);

  useEffect(() => {
    if (!hasUnsavedCapture) {
      return undefined;
    }

    function handleBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedCapture]);

  useEffect(() => {
    if (
      focusShutterOnReadyRef.current &&
      !isCountdownActive &&
      !isReviewing &&
      cameraStatus === 'ready'
    ) {
      focusShutterOnReadyRef.current = false;
      shutterBtnRef.current?.focus?.();
    }
  }, [isCountdownActive, isReviewing, cameraStatus]);

  useEffect(() => {
    if (focusReviewOnCaptureRef.current && isReviewing) {
      focusReviewOnCaptureRef.current = false;
      reviewPrimaryBtnRef.current?.focus?.();
    }
  }, [isReviewing]);

  useEffect(() => {
    if (!isCountdownActive) {
      return undefined;
    }

    cancelCountdownBtnRef.current?.focus?.();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        clearCountdownTimer();
        focusShutterOnReadyRef.current = true;
        setActiveCountdown(null);
        setCountdownAnnouncement('Countdown cancelled');
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCountdownActive]);

  useEffect(() => {
    if (!confirmingRetake) {
      return undefined;
    }

    keepPhotoBtnRef.current?.focus?.();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setConfirmingRetake(false);
        retakeBtnRef.current?.focus?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirmingRetake]);

  useEffect(() => {
    if (!isCreatingAlbum) {
      return undefined;
    }

    newAlbumTitleInputRef.current?.focus?.();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsCreatingAlbum(false);
        setCreateAlbumError('');
        window.requestAnimationFrame(() => {
          newAlbumTriggerRef.current?.focus?.();
        });
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCreatingAlbum]);

  async function refreshVideoInputs() {
    if (typeof navigator?.mediaDevices?.enumerateDevices !== 'function') {
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!isMountedRef.current) {
        return;
      }
      const detectedInputs = (devices ?? [])
        .filter((device) => device?.kind === 'videoinput')
        .map((device) => ({
          deviceId: String(device.deviceId ?? ''),
          label: String(device.label ?? ''),
        }));
      setVideoInputs(detectedInputs);
      setVideoInputCount(detectedInputs.length);
      setSelectedDeviceId((prevSelected) => {
        if (!prevSelected) {
          return prevSelected;
        }
        return detectedInputs.some((device) => device.deviceId === prevSelected)
          ? prevSelected
          : null;
      });
    } catch {
      // Leave camera count unknown if enumeration is restricted by the browser.
    }
  }

  useEffect(() => {
    void refreshVideoInputs();
    const mediaDevices = navigator?.mediaDevices;
    if (typeof mediaDevices?.addEventListener !== 'function') {
      return undefined;
    }
    const handleDeviceChange = () => {
      void refreshVideoInputs();
    };
    mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => {
      mediaDevices.removeEventListener?.('devicechange', handleDeviceChange);
    };
  }, []);

  useEffect(() => {
    if (isReviewingRef.current) {
      return undefined;
    }

    let cancelled = false;

    async function connectCamera() {
      stopActiveStream();
      if (!navigator?.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCameraStatus('error');
          setCameraError(UNSUPPORTED_CAMERA_ERROR);
        }
        return;
      }

      try {
        const videoConstraints = selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId } }
          : { facingMode };
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });
        if (cancelled) {
          for (const track of stream.getTracks?.() ?? []) {
            track.stop?.();
          }
          return;
        }
        streamRef.current = stream;
        const activeTrack = stream.getVideoTracks?.()?.[0];
        const trackSettings = activeTrack?.getSettings?.();
        if (trackSettings?.deviceId) {
          setActiveDeviceId(String(trackSettings.deviceId));
        }
        if (trackSettings?.facingMode === 'environment') {
          setMirrored(false);
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play?.()?.catch?.(() => {});
        }
        setCameraError(null);
        setBoothNotice(null);
        setCameraStatus('ready');
        void refreshVideoInputs();
      } catch (err) {
        if (!cancelled) {
          setCameraStatus('error');
          setCameraError(describeCameraError(err));
        }
      }
    }

    void connectCamera();

    return () => {
      cancelled = true;
      stopActiveStream();
    };
  }, [facingMode, selectedDeviceId, cameraRetryKey, cameraReconnectToken]);

  useEffect(() => {
    if (!isComparingOriginal) {
      return undefined;
    }

    function releaseCompare() {
      comparePointerIdRef.current = null;
      setIsComparingOriginal(false);
    }

    window.addEventListener('blur', releaseCompare);
    window.addEventListener('pointerup', releaseCompare);
    window.addEventListener('pointercancel', releaseCompare);
    return () => {
      window.removeEventListener('blur', releaseCompare);
      window.removeEventListener('pointerup', releaseCompare);
      window.removeEventListener('pointercancel', releaseCompare);
    };
  }, [isComparingOriginal]);

  useEffect(() => {
    if (presetId === 'original' || savedPhoto || areFilterControlsLocked) {
      comparePointerIdRef.current = null;
      setIsComparingOriginal(false);
    }
  }, [presetId, savedPhoto, areFilterControlsLocked]);

  function handleSelectPreset(nextPresetId) {
    if (areFilterControlsLocked) {
      return;
    }
    setPresetId(nextPresetId);
    const matchingGroup = BOOTH_FILTER_GROUPS.find((group) =>
      group.presets.some((preset) => preset.id === nextPresetId)
    );
    if (matchingGroup) {
      setActiveMobileFilterGroupId(matchingGroup.id);
    }
    if (nextPresetId !== 'original' && intensity === 0) {
      setIntensity(100);
    }
  }

  async function performCapture() {
    if (isCapturingRef.current) {
      return;
    }
    isCapturingRef.current = true;
    setBoothNotice(null);
    setCountdownAnnouncement('');

    try {
      const rect = viewfinderRef.current?.getBoundingClientRect?.();
      const targetAspectRatio =
        rect && rect.width > 0 && rect.height > 0 ? rect.width / rect.height : null;

      captureRawBoothFrame({
        video: videoRef.current,
        rawCanvas: rawCanvasRef.current,
        mirrored,
        targetAspectRatio,
      });

      const rawEncoded = await renderFilteredCanvasToBlob({
        sourceCanvas: rawCanvasRef.current,
        outputCanvas: canvasRef.current,
        presetId: 'original',
        intensity: 100,
      });

      const initialExport =
        presetId === 'original' || intensity === 0
          ? rawEncoded
          : await renderFilteredCanvasToBlob({
              sourceCanvas: rawCanvasRef.current,
              outputCanvas: canvasRef.current,
              presetId,
              intensity,
              filename: rawEncoded.filename,
            });

      if (!isMountedRef.current) {
        return;
      }

      revokeActivePreviewUrl();
      let previewUrl = 'blob:photobooth-preview';
      if (typeof URL.createObjectURL === 'function') {
        previewUrl = URL.createObjectURL(rawEncoded.blob);
        activePreviewUrlRef.current = previewUrl;
      }

      setSavedPhoto(null);
      setSavedAlbumIds([]);
      setConfirmingRetake(false);
      setSaveStatus('idle');
      setAlbumAssignStatus('idle');
      setExportBusy(null);
      setBoothNotice(
        initialExport.filterAppliedVia === 'unsupported'
          ? {
              tone: 'info',
              kind: 'capture',
              text: 'Live filter preview could not be applied to the exported file in this browser.',
            }
          : null
      );
      pauseActiveStreamForReview();
      triggerShutterFlash();
      focusReviewOnCaptureRef.current = true;
      setCountdownAnnouncement('Photo captured. Ready to review or save.');
      setCaptured({
        blob: initialExport.blob,
        width: initialExport.width,
        height: initialExport.height,
        filename: initialExport.filename,
        mimeType: initialExport.mimeType,
        previewUrl,
        renderedPresetId: presetId,
        renderedIntensity: intensity,
      });
      notifyUnsavedCapture(true);
    } catch (err) {
      if (isMountedRef.current) {
        setBoothNotice({
          tone: 'error',
          kind: 'capture',
          text: err?.message || 'Unable to capture photo from camera. Wait a moment and try again.',
        });
      }
    } finally {
      isCapturingRef.current = false;
    }
  }

  useEffect(() => {
    if (
      !captured ||
      savedPhoto ||
      (captured.renderedPresetId === presetId && captured.renderedIntensity === intensity)
    ) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const rendered = await renderFilteredCanvasToBlob({
          sourceCanvas: rawCanvasRef.current,
          outputCanvas: canvasRef.current,
          presetId,
          intensity,
          mimeType: captured.mimeType,
          filename: captured.filename,
        });
        if (cancelled || !isMountedRef.current) {
          return;
        }
        setCaptured((prev) =>
          prev
            ? {
                ...prev,
                blob: rendered.blob,
                width: rendered.width,
                height: rendered.height,
                filename: rendered.filename,
                mimeType: rendered.mimeType,
                renderedPresetId: presetId,
                renderedIntensity: intensity,
              }
            : prev
        );
      } catch (err) {
        if (!cancelled && isMountedRef.current) {
          setBoothNotice({
            tone: 'error',
            kind: 'capture',
            text: err?.message || 'Unable to apply filter to captured photo. Please try again.',
          });
        }
      }
    }, POST_CAPTURE_RENDER_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [captured, savedPhoto, presetId, intensity]);

  async function resolveFreshCaptureForExport() {
    if (!captured) {
      return null;
    }
    if (captured.renderedPresetId === presetId && captured.renderedIntensity === intensity) {
      return captured;
    }

    const rendered = await renderFilteredCanvasToBlob({
      sourceCanvas: rawCanvasRef.current,
      outputCanvas: canvasRef.current,
      presetId,
      intensity,
      mimeType: captured.mimeType,
      filename: captured.filename,
    });
    const updated = {
      ...captured,
      blob: rendered.blob,
      width: rendered.width,
      height: rendered.height,
      filename: rendered.filename,
      mimeType: rendered.mimeType,
      renderedPresetId: presetId,
      renderedIntensity: intensity,
    };
    if (isMountedRef.current) {
      setCaptured(updated);
    }
    return updated;
  }

  function handleCaptureClick() {
    if (cameraStatus !== 'ready' || activeCountdown !== null || isCapturingRef.current) {
      return;
    }

    setBoothNotice(null);
    setCountdownAnnouncement('');

    if (countdownSec <= 0) {
      void performCapture();
      return;
    }

    let remaining = countdownSec;
    setActiveCountdown(remaining);
    setCountdownAnnouncement(
      `Capturing in ${remaining} ${remaining === 1 ? 'second' : 'seconds'}. Press Escape to cancel.`
    );
    clearCountdownTimer();
    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdownTimer();
        setActiveCountdown(null);
        void performCapture();
      } else {
        setActiveCountdown(remaining);
        if (remaining <= 3) {
          setCountdownAnnouncement(String(remaining));
        }
      }
    }, 1000);
  }

  const handleCaptureClickRef = useRef(handleCaptureClick);
  handleCaptureClickRef.current = handleCaptureClick;

  useEffect(() => {
    if (cameraStatus !== 'ready' || isReviewing || isCountdownActive) {
      return undefined;
    }

    function handleSpaceCapture(event) {
      if (
        (event.code !== 'Space' && event.key !== ' ') ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }
      if (isInteractiveKeyTarget(event.target)) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }
      event.preventDefault();
      handleCaptureClickRef.current?.();
    }

    window.addEventListener('keydown', handleSpaceCapture);
    return () => {
      window.removeEventListener('keydown', handleSpaceCapture);
    };
  }, [cameraStatus, isReviewing, isCountdownActive]);

  function resetCaptureAndResumeCamera() {
    clearShutterFlashTimer();
    setIsShutterFlashing(false);
    revokeActivePreviewUrl();
    const resumedWarm = resumeWarmStreamForCapture();
    focusShutterOnReadyRef.current = true;
    isReviewingRef.current = false;
    setCaptured(null);
    setSavedPhoto(null);
    setSavedAlbumIds([]);
    setConfirmingRetake(false);
    setIsCreatingAlbum(false);
    setCreateAlbumError('');
    setSaveStatus('idle');
    setAlbumAssignStatus('idle');
    setExportBusy(null);
    setBoothNotice(null);
    setCountdownAnnouncement('');
    setCameraError(null);
    if (resumedWarm) {
      setCameraStatus('ready');
    } else {
      setCameraStatus('loading');
      setCameraReconnectToken((prev) => prev + 1);
    }
    notifyUnsavedCapture(false);
  }

  function handleRetakeClick() {
    if (isPersistBusy) {
      return;
    }
    if (hasUnsavedCapture) {
      setConfirmingRetake(true);
      return;
    }
    resetCaptureAndResumeCamera();
  }

  async function handleDownload() {
    if (!captured || exportBusy) {
      return;
    }
    if (captured.renderedPresetId === presetId && captured.renderedIntensity === intensity) {
      triggerBlobDownload(captured.blob, captured.filename);
      setBoothNotice({
        tone: 'info',
        kind: 'download',
        text: `Downloaded ${captured.filename}`,
      });
      return;
    }
    setExportBusy('download');
    try {
      const fresh = await resolveFreshCaptureForExport();
      if (fresh) {
        triggerBlobDownload(fresh.blob, fresh.filename);
        if (isMountedRef.current) {
          setBoothNotice({
            tone: 'info',
            kind: 'download',
            text: `Downloaded ${fresh.filename}`,
          });
        }
      }
    } catch (err) {
      if (isMountedRef.current) {
        setBoothNotice({
          tone: 'error',
          kind: 'download',
          text: err?.message || 'Unable to prepare photo for download.',
        });
      }
    } finally {
      if (isMountedRef.current) {
        setExportBusy(null);
      }
    }
  }

  async function handleShare() {
    if (!captured || exportBusy) {
      return;
    }
    setExportBusy('share');
    try {
      const fresh =
        captured.renderedPresetId === presetId && captured.renderedIntensity === intensity
          ? captured
          : await resolveFreshCaptureForExport();
      if (!fresh) {
        return;
      }
      const result = await sharePhotoBlob({
        blob: fresh.blob,
        filename: fresh.filename,
        title: 'PhotoStudio Photo Booth Capture',
      });
      if (result?.message && isMountedRef.current) {
        setBoothNotice({
          tone: 'info',
          kind: 'share',
          text: result.message,
        });
      }
    } catch (err) {
      if (isMountedRef.current) {
        setBoothNotice({
          tone: 'error',
          kind: 'share',
          text: err?.message || 'Unable to prepare photo for sharing.',
        });
      }
    } finally {
      if (isMountedRef.current) {
        setExportBusy(null);
      }
    }
  }

  async function persistCaptureToVault() {
    if (!captured) {
      return null;
    }
    if (savedPhoto) {
      return savedPhoto;
    }
    if (saveInFlightRef.current) {
      return null;
    }

    saveInFlightRef.current = true;
    setConfirmingRetake(false);
    setSaveStatus('saving');
    setAlbumAssignStatus('idle');
    setBoothNotice(null);

    try {
      const fresh = await resolveFreshCaptureForExport();
      if (!fresh) {
        return null;
      }

      const { items } = await api.photos.presignBatch([
        {
          filename: fresh.filename,
          mimeType: fresh.mimeType,
          sizeBytes: fresh.blob.size,
          capturedAt: new Date().toISOString(),
        },
      ]);
      const signed = items[0];

      await api.photos.uploadBinary(signed, fresh.blob);
      const completed = await api.photos.complete(signed.photoId);
      const persistedPhoto = completed.photo;

      if (!isMountedRef.current) {
        return persistedPhoto;
      }

      stopActiveStream();
      setSavedPhoto(persistedPhoto);
      notifyUnsavedCapture(false);
      onSavedToLibrary?.(persistedPhoto);

      let albumAssignFailedMessage = '';
      if (selectedAlbumId) {
        try {
          await api.albums.addPhotos(selectedAlbumId, [persistedPhoto.id]);
          if (isMountedRef.current) {
            setSavedAlbumIds([selectedAlbumId]);
          }
        } catch (albumErr) {
          albumAssignFailedMessage =
            albumErr?.message || 'Unable to add saved photo to the selected album.';
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);

      if (!isMountedRef.current) {
        return persistedPhoto;
      }

      const chosenAlbum = availableAlbums.find((album) => album.id === selectedAlbumId);
      setSaveStatus('saved');
      if (albumAssignFailedMessage) {
        setAlbumAssignStatus('error');
        setBoothNotice({
          tone: 'error',
          kind: 'album',
          text: `Saved to your library, but could not add to album: ${albumAssignFailedMessage}`,
        });
      } else {
        setBoothNotice({
          tone: 'success',
          kind: 'save',
          text: selectedAlbumId
            ? chosenAlbum?.title
              ? `Saved to your library and added to "${chosenAlbum.title}".`
              : 'Saved to your library and added to album.'
            : 'Saved to your library.',
        });
      }
      return persistedPhoto;
    } catch (err) {
      if (isMountedRef.current) {
        setSaveStatus('error');
        setBoothNotice({
          tone: 'error',
          kind: 'save',
          text: err?.message || 'Unable to save Photo Booth photo to your library.',
        });
      }
      return null;
    } finally {
      saveInFlightRef.current = false;
    }
  }

  async function handleSaveToVault() {
    await persistCaptureToVault();
  }

  async function handleEditInStudio() {
    if (!captured || typeof onOpenInEditor !== 'function' || isPersistBusy) {
      return;
    }
    if (savedPhoto) {
      onOpenInEditor(savedPhoto);
      return;
    }

    setEditorLaunchPending(true);
    try {
      const persisted = await persistCaptureToVault();
      if (persisted && isMountedRef.current) {
        onOpenInEditor(persisted);
      }
    } finally {
      if (isMountedRef.current) {
        setEditorLaunchPending(false);
      }
    }
  }

  async function handleAssignSavedPhotoToAlbum() {
    if (
      !savedPhoto ||
      !selectedAlbumId ||
      savedAlbumIds.includes(selectedAlbumId) ||
      albumAssignInFlightRef.current
    ) {
      return;
    }

    albumAssignInFlightRef.current = true;
    setAlbumAssignStatus('assigning');
    setBoothNotice(null);
    try {
      await api.albums.addPhotos(selectedAlbumId, [savedPhoto.id]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);

      if (!isMountedRef.current) {
        return;
      }

      const targetAlbum = availableAlbums.find((album) => album.id === selectedAlbumId);
      setSavedAlbumIds((prev) =>
        prev.includes(selectedAlbumId) ? prev : [...prev, selectedAlbumId]
      );
      setAlbumAssignStatus('assigned');
      setBoothNotice({
        tone: 'info',
        kind: 'album',
        text: targetAlbum?.title ? `Added to "${targetAlbum.title}".` : 'Added to album.',
      });
    } catch (err) {
      if (isMountedRef.current) {
        setAlbumAssignStatus('error');
        setBoothNotice({
          tone: 'error',
          kind: 'album',
          text: err?.message || 'Unable to add photo to album.',
        });
      }
    } finally {
      albumAssignInFlightRef.current = false;
    }
  }

  async function handleCreateInlineAlbum(event) {
    event.preventDefault();
    if (createAlbumInFlightRef.current) {
      return;
    }

    const trimmedTitle = newAlbumTitle.trim();
    if (!trimmedTitle) {
      setCreateAlbumError('Enter an album title to continue.');
      newAlbumTitleInputRef.current?.focus?.();
      return;
    }

    createAlbumInFlightRef.current = true;
    setCreateAlbumStatus('creating');
    setCreateAlbumError('');

    try {
      const payload = {
        title: trimmedTitle,
        customDate: newAlbumDate ? new Date(`${newAlbumDate}T00:00:00.000Z`).toISOString() : null,
      };
      const response = await api.albums.create(payload);
      const createdAlbum = response?.album;
      if (!createdAlbum?.id) {
        throw new Error('Unable to create album. Please try again.');
      }

      if (!isMountedRef.current) {
        return;
      }

      setCreatedAlbums((prev) => [
        createdAlbum,
        ...prev.filter((album) => album.id !== createdAlbum.id),
      ]);
      setSelectedAlbumId(createdAlbum.id);
      setIsCreatingAlbum(false);
      setNewAlbumTitle('');
      setNewAlbumDate('');
      setCreateAlbumStatus('idle');
      onAlbumCreated?.(createdAlbum);

      if (savedPhoto) {
        try {
          await api.albums.addPhotos(createdAlbum.id, [savedPhoto.id]);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['albums'] }),
            queryClient.invalidateQueries({ queryKey: ['album'] }),
          ]);
          if (isMountedRef.current) {
            setSavedAlbumIds((prev) =>
              prev.includes(createdAlbum.id) ? prev : [...prev, createdAlbum.id]
            );
            setAlbumAssignStatus('assigned');
            setBoothNotice({
              tone: 'success',
              kind: 'album',
              text: `Created "${createdAlbum.title}" and added your photo.`,
            });
          }
        } catch (assignErr) {
          await queryClient.invalidateQueries({ queryKey: ['albums'] });
          if (isMountedRef.current) {
            setAlbumAssignStatus('error');
            setBoothNotice({
              tone: 'error',
              kind: 'album',
              text: `Created "${createdAlbum.title}", but could not add photo: ${
                assignErr?.message || 'Please try Add to Album.'
              }`,
            });
          }
        }
      } else {
        await queryClient.invalidateQueries({ queryKey: ['albums'] });
        if (isMountedRef.current) {
          setAlbumAssignStatus('assigned');
          setBoothNotice({
            tone: 'info',
            kind: 'album',
            text: `Created "${createdAlbum.title}". Select Save to Library to save into it.`,
          });
        }
      }
    } catch (err) {
      if (isMountedRef.current) {
        setCreateAlbumStatus('error');
        setCreateAlbumError(err?.message || 'Unable to create album. Please try again.');
      }
    } finally {
      createAlbumInFlightRef.current = false;
      if (isMountedRef.current) {
        setCreateAlbumStatus((prev) => (prev === 'creating' ? 'idle' : prev));
      }
    }
  }

  function applyLensMirrorTransition(nextFacing) {
    if (nextFacing === 'environment') {
      if (facingMode === 'user') {
        frontMirroredRef.current = mirrored;
      }
      setMirrored(false);
    } else if (nextFacing === 'user') {
      setMirrored(frontMirroredRef.current);
    }
  }

  const availableAlbums = (() => {
    const merged = [...albums];
    const seenIds = new Set(albums.map((album) => album.id));
    for (const created of createdAlbums) {
      if (!seenIds.has(created.id)) {
        merged.unshift(created);
        seenIds.add(created.id);
      }
    }
    return merged;
  })();

  const namedVideoInputs = videoInputs.filter((device) => Boolean(device?.deviceId));
  const activeDeviceIndex = activeDeviceId
    ? namedVideoInputs.findIndex((device) => device.deviceId === activeDeviceId)
    : -1;
  const nextWebcamDevice =
    namedVideoInputs.length >= 2 && activeDeviceIndex >= 0
      ? namedVideoInputs[(activeDeviceIndex + 1) % namedVideoInputs.length]
      : null;

  function handleSwitchCamera() {
    if (areCameraControlsLocked) {
      return;
    }
    setCameraStatus('loading');

    if (nextWebcamDevice?.deviceId) {
      const inferredFacing = inferFacingFromDeviceLabel(nextWebcamDevice.label);
      const nextFacing = inferredFacing ?? (facingMode === 'user' ? 'environment' : 'user');
      if (inferredFacing) {
        applyLensMirrorTransition(inferredFacing);
      } else if (namedVideoInputs.length === 2 && !nextWebcamDevice.label) {
        applyLensMirrorTransition(nextFacing);
      }
      setFacingMode(nextFacing);
      setSelectedDeviceId(nextWebcamDevice.deviceId);
      return;
    }

    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    applyLensMirrorTransition(nextFacing);
    setSelectedDeviceId(null);
    setFacingMode(nextFacing);
  }

  const cameraSwitchLabel = (() => {
    if (nextWebcamDevice?.label) {
      const inferredFacing = inferFacingFromDeviceLabel(nextWebcamDevice.label);
      if (inferredFacing === 'environment') {
        return 'Switch to Rear';
      }
      if (inferredFacing === 'user') {
        return 'Switch to Front';
      }
      return 'Switch Camera';
    }
    return facingMode === 'user' ? 'Switch to Rear' : 'Switch to Front';
  })();

  const liveCssFilter = buildCssFilterString(presetId, intensity);
  const displayedCssFilter = isComparingOriginal ? 'none' : liveCssFilter;
  const activePreset =
    BOOTH_FILTER_PRESETS.find((preset) => preset.id === presetId) ?? BOOTH_FILTER_PRESETS[0];
  const activeFilterSummary =
    presetId === 'original' ? activePreset.label : `${activePreset.label} · ${intensity}%`;
  const viewfinderFilterPillText = isComparingOriginal
    ? 'Original (Comparing)'
    : activeFilterSummary;
  const capturePresetSpec =
    presetId === 'original' ? activePreset.label : `${activePreset.label} ${intensity}%`;
  const isFilterRenderStale = Boolean(
    captured &&
      !savedPhoto &&
      (captured.renderedPresetId !== presetId || captured.renderedIntensity !== intensity)
  );
  const captureSpecsLabel = captured
    ? `${captured.width} × ${captured.height} · ${
        isFilterRenderStale ? 'Updating…' : formatBytes(captured.blob.size)
      } · ${capturePresetSpec}`
    : '';
  const swatchPreviewIntensity = intensity > 0 ? intensity : 100;
  const stageStatusPill = isCountdownActive
    ? `Capturing in ${activeCountdown}s`
    : !isReviewing && cameraStatus === 'loading'
      ? 'Connecting camera'
      : !isReviewing && cameraStatus === 'error'
        ? 'Camera offline'
        : null;
  const showCameraSwitchButton = videoInputCount === null || videoInputCount >= 2;
  const isSelectedAlbumAlreadyAdded = Boolean(
    savedPhoto && selectedAlbumId && savedAlbumIds.includes(selectedAlbumId)
  );
  const canAssignSavedPhotoToAlbum = Boolean(
    savedPhoto && selectedAlbumId && !isSelectedAlbumAlreadyAdded
  );

  return (
    <div className="space-y-3 text-[#6B1B3D] lg:space-y-4">
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {countdownAnnouncement}
      </div>

      <h2 className="sr-only">Photo Booth</h2>

      <div
        className={`grid grid-cols-1 gap-4 ${
          showFiltersPanel
            ? 'lg:grid-cols-[minmax(0,1fr)_312px] lg:items-start lg:gap-6'
            : 'mx-auto max-w-4xl'
        }`}
      >
        <div className="min-w-0 space-y-3 lg:space-y-4">
          <div
            ref={viewfinderRef}
            className={`relative w-full overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#1E1E20] ${
              !captured && cameraStatus === 'error'
                ? 'min-h-[340px]'
                : 'aspect-[3/4] min-h-[240px] max-h-[50dvh] sm:aspect-[4/3] sm:max-h-[54dvh] lg:aspect-video lg:max-h-[calc(100dvh-336px)]'
            }`}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label="Live camera preview"
              style={{
                filter: displayedCssFilter,
                transform: mirrored ? 'scaleX(-1)' : 'none',
              }}
              className={`h-full w-full object-cover object-center ${
                captured || cameraStatus !== 'ready' ? 'hidden' : 'block'
              }`}
            />

            <canvas ref={rawCanvasRef} className="hidden" aria-hidden="true" />
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

            {captured ? (
              <img
                src={captured.previewUrl}
                alt="Photo Booth capture preview"
                style={{ filter: displayedCssFilter }}
                className="h-full w-full bg-[#1E1E20] object-cover object-center"
              />
            ) : cameraStatus === 'loading' ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                <span
                  role="status"
                  className="inline-flex items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D]"
                >
                  <Camera className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  Starting camera...
                </span>
                <p className="max-w-xs text-xs font-semibold text-[#FBF4EB]/85">
                  Allow camera access in your browser if prompted.
                </p>
              </div>
            ) : cameraStatus === 'error' ? (
              <div className="flex h-full items-center justify-center overflow-y-auto p-4 pt-10">
                <div
                  role="alert"
                  className="relative mt-4 flex max-w-md flex-col items-center gap-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] px-6 pt-10 pb-5 text-center"
                >
                  <div className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2">
                    <StationeryCameraAccent />
                  </div>
                  <div className="space-y-1">
                    <p className="text-base font-extrabold tracking-tight text-[#C43670]">
                      {cameraError?.title || 'Camera unavailable'}
                    </p>
                    <p className="text-xs font-bold text-[#6B1B3D]">
                      {cameraError?.summary || 'PhotoStudio could not start your camera.'}
                    </p>
                    {cameraError?.steps ? (
                      <p className="text-xs font-semibold text-[#9B5672]">{cameraError.steps}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (cameraError?.code === 'OverconstrainedError') {
                          setSelectedDeviceId(null);
                          setFacingMode('user');
                          setMirrored(frontMirroredRef.current);
                        }
                        setCameraStatus('loading');
                        setCameraError(null);
                        setBoothNotice(null);
                        setCameraRetryKey((prev) => prev + 1);
                      }}
                      className={PRIMARY_BTN}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>Retry Camera</span>
                    </button>
                    {typeof onUploadInstead === 'function' ? (
                      <button
                        type="button"
                        onClick={() => onUploadInstead()}
                        className={SECONDARY_BTN}
                      >
                        <Upload className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                        <span>Upload a Photo Instead</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            {showFiltersPanel && !isCountdownActive ? (
              <span
                data-active-filter-pill="true"
                className="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
              >
                <Sliders className="h-3 w-3 text-[#C43670]" aria-hidden="true" />
                <span>{viewfinderFilterPillText}</span>
              </span>
            ) : null}

            {stageStatusPill ? (
              <span
                data-stage-status-pill="true"
                className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
              >
                {stageStatusPill}
              </span>
            ) : null}

            <div
              aria-hidden="true"
              data-shutter-flash={isShutterFlashing ? 'active' : 'idle'}
              className={`pointer-events-none absolute inset-0 bg-[#FBF4EB] transition-opacity duration-150 ease-out motion-reduce:hidden ${
                isShutterFlashing ? 'opacity-85' : 'opacity-0'
              }`}
            />

            {isCountdownActive ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#1E1E20]/60 p-4">
                <span
                  aria-hidden="true"
                  className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-5xl font-extrabold tracking-wider text-[#C43670] tabular-nums sm:h-28 sm:w-28 sm:text-6xl"
                >
                  {activeCountdown}
                </span>
                <button
                  ref={cancelCountdownBtnRef}
                  type="button"
                  aria-keyshortcuts="Escape"
                  onClick={handleCancelCountdown}
                  className={secondaryBtn('bg-[#FBF4EB] hover:bg-[#F3CC97]')}
                >
                  <X className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                  <span>Cancel</span>
                  <span
                    aria-hidden="true"
                    data-desktop-shortcut-hint="true"
                    className="hidden rounded-full border border-[#C43670]/40 bg-[#FBD9E5] px-1.5 py-0.5 text-[10px] font-extrabold text-[#6B1B3D] [@media(hover:hover)_and_(pointer:fine)]:inline"
                  >
                    Esc
                  </span>
                </button>
              </div>
            ) : null}
          </div>

          <div data-booth-controls-deck="true" className="min-w-0 space-y-2.5 sm:space-y-3">
            {captured ? (
              <div className="space-y-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#C43670]/25 pb-2.5 text-xs">
                  <span
                    data-capture-specs="true"
                    className="font-extrabold tabular-nums text-[#6B1B3D]"
                  >
                    {captureSpecsLabel}
                  </span>
                  {savedPhoto ? (
                    <span className="inline-flex items-center gap-1 font-bold text-[#6B1B3D]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                      <span>Saved to library</span>
                    </span>
                  ) : (
                    <span className="font-semibold text-[#6B1B3D]">
                      Adjust filters before saving
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      ref={retakeBtnRef}
                      type="button"
                      disabled={isPersistBusy}
                      onClick={handleRetakeClick}
                      className={SECONDARY_BTN}
                    >
                      {savedPhoto ? (
                        <>
                          <Camera className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                          <span>Take Another</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                          <span>Retake</span>
                        </>
                      )}
                    </button>

                    <div
                      role="group"
                      aria-label="Export photo"
                      className="inline-flex items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-0.5 shadow-[0_2px_0_#C43670]"
                    >
                      <button
                        type="button"
                        disabled={isPersistBusy || Boolean(exportBusy)}
                        onClick={() => void handleDownload()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[16px] px-3 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Download className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                        <span>{exportBusy === 'download' ? 'Preparing…' : 'Download'}</span>
                      </button>
                      <span
                        aria-hidden="true"
                        className="h-5 w-0.5 shrink-0 rounded-full bg-[#C43670]/30"
                      />
                      <button
                        type="button"
                        disabled={isPersistBusy || Boolean(exportBusy)}
                        onClick={() => void handleShare()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[16px] px-3 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Share2 className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                        <span>{exportBusy === 'share' ? 'Sharing…' : 'Share'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {savedPhoto ? (
                      <>
                        {typeof onViewInLibrary === 'function' ? (
                          <button
                            type="button"
                            onClick={() => onViewInLibrary(savedPhoto)}
                            className={SECONDARY_BTN}
                          >
                            <Images className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                            <span>View in Library</span>
                          </button>
                        ) : null}

                        {typeof onOpenInEditor === 'function' ? (
                          <button
                            ref={reviewPrimaryBtnRef}
                            type="button"
                            onClick={() => void handleEditInStudio()}
                            className={PRIMARY_BTN}
                          >
                            <Sliders className="h-4 w-4" aria-hidden="true" />
                            <span>Edit in Studio</span>
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <>
                        {typeof onOpenInEditor === 'function' ? (
                          <button
                            type="button"
                            disabled={isPersistBusy}
                            onClick={() => void handleEditInStudio()}
                            className={SECONDARY_BTN}
                          >
                            <Sliders className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                            <span>
                              {editorLaunchPending
                                ? 'Saving & Opening...'
                                : 'Save & Edit in Studio'}
                            </span>
                          </button>
                        ) : null}

                        <button
                          ref={reviewPrimaryBtnRef}
                          type="button"
                          disabled={isPersistBusy}
                          onClick={() => void handleSaveToVault()}
                          className={PRIMARY_BTN}
                        >
                          <Save className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {saveStatus === 'saving' && !editorLaunchPending
                              ? 'Saving...'
                              : 'Save to Library'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex min-w-0 flex-wrap items-center gap-2 border-t-2 border-[#C43670]/20 pt-2.5">
                  {availableAlbums.length > 0 ? (
                    <>
                      <label
                        htmlFor={albumSelectId}
                        className="text-xs font-extrabold text-[#6B1B3D]"
                      >
                        Album
                      </label>
                      <select
                        id={albumSelectId}
                        disabled={isPersistBusy || albumAssignStatus === 'assigning'}
                        value={selectedAlbumId}
                        onChange={(event) => {
                          setSelectedAlbumId(event.target.value);
                          setAlbumAssignStatus('idle');
                        }}
                        className="min-h-11 max-w-full truncate rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] shadow-[0_2px_0_#C43670] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 sm:max-w-[220px] sm:text-xs"
                      >
                        <option value="">Library Only</option>
                        {availableAlbums.map((album) => (
                          <option key={album.id} value={album.id}>
                            {album.title}
                          </option>
                        ))}
                      </select>

                      {canAssignSavedPhotoToAlbum ? (
                        <button
                          type="button"
                          disabled={albumAssignStatus === 'assigning'}
                          onClick={() => void handleAssignSavedPhotoToAlbum()}
                          className={SECONDARY_BTN}
                        >
                          <FolderPlus className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                          <span>
                            {albumAssignStatus === 'assigning' ? 'Adding...' : 'Add to Album'}
                          </span>
                        </button>
                      ) : isSelectedAlbumAlreadyAdded ? (
                        <span className="inline-flex min-h-11 items-center gap-1 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-xs font-bold text-[#6B1B3D]">
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-[#6B1B3D]"
                            aria-hidden="true"
                          />
                          <span>In Album</span>
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-xs font-bold text-[#6B1B3D]">
                      Album: Library Only
                    </span>
                  )}

                  <button
                    ref={newAlbumTriggerRef}
                    type="button"
                    disabled={isPersistBusy || createAlbumStatus === 'creating'}
                    aria-expanded={isCreatingAlbum}
                    onClick={() => {
                      setCreateAlbumError('');
                      setIsCreatingAlbum((prev) => !prev);
                    }}
                    className={
                      isCreatingAlbum
                        ? secondaryBtn('bg-[#F283AF] disabled:hover:bg-[#F283AF]')
                        : SECONDARY_BTN
                    }
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                    <span>New Album</span>
                  </button>
                </div>

                {isCreatingAlbum ? (
                  <form
                    role="region"
                    aria-label="Create new album"
                    noValidate
                    onSubmit={(event) => void handleCreateInlineAlbum(event)}
                    className="space-y-3 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-[#6B1B3D]">
                        Create Album without leaving Photo Booth
                      </p>
                      <button
                        type="button"
                        aria-label="Close new album form"
                        disabled={createAlbumStatus === 'creating'}
                        onClick={() => {
                          setIsCreatingAlbum(false);
                          setCreateAlbumError('');
                          window.requestAnimationFrame(() => {
                            newAlbumTriggerRef.current?.focus?.();
                          });
                        }}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#FBD9E5] text-[#6B1B3D] transition-colors hover:bg-[#F283AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:opacity-60"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_170px]">
                      <div className="min-w-0 space-y-1">
                        <label
                          htmlFor={newAlbumTitleId}
                          className="block text-xs font-bold text-[#6B1B3D]"
                        >
                          Album Title
                        </label>
                        <input
                          ref={newAlbumTitleInputRef}
                          id={newAlbumTitleId}
                          type="text"
                          required
                          maxLength={120}
                          disabled={createAlbumStatus === 'creating'}
                          value={newAlbumTitle}
                          placeholder="e.g. Graduation Night"
                          onChange={(event) => {
                            setNewAlbumTitle(event.target.value);
                            if (createAlbumError) {
                              setCreateAlbumError('');
                            }
                          }}
                          className="min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 sm:text-xs"
                        />
                      </div>

                      <div className="min-w-0 space-y-1">
                        <label
                          htmlFor={newAlbumDateId}
                          className="block text-xs font-bold text-[#6B1B3D]"
                        >
                          Event Date (optional)
                        </label>
                        <input
                          id={newAlbumDateId}
                          type="date"
                          disabled={createAlbumStatus === 'creating'}
                          value={newAlbumDate}
                          onChange={(event) => setNewAlbumDate(event.target.value)}
                          className="min-h-11 w-full rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 sm:text-xs"
                        />
                      </div>
                    </div>

                    {createAlbumError ? (
                      <p
                        role="alert"
                        className="flex items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] px-3 py-2 text-xs font-semibold text-[#6B1B3D]"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                        <span>{createAlbumError}</span>
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={createAlbumStatus === 'creating'}
                        onClick={() => {
                          setIsCreatingAlbum(false);
                          setCreateAlbumError('');
                          window.requestAnimationFrame(() => {
                            newAlbumTriggerRef.current?.focus?.();
                          });
                        }}
                        className={SECONDARY_BTN}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={createAlbumStatus === 'creating'}
                        className={PRIMARY_BTN}
                      >
                        <FolderPlus className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {createAlbumStatus === 'creating' ? 'Creating...' : 'Create Album'}
                        </span>
                      </button>
                    </div>
                  </form>
                ) : null}

                {confirmingRetake && hasUnsavedCapture ? (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-2.5 text-xs font-semibold text-[#6B1B3D]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <AlertCircle
                        className="h-4 w-4 shrink-0 text-[#6B1B3D]"
                        aria-hidden="true"
                      />
                      <span>
                        Discard this unsaved photo? It has not been saved to your library yet.
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        ref={keepPhotoBtnRef}
                        type="button"
                        onClick={() => {
                          setConfirmingRetake(false);
                          retakeBtnRef.current?.focus?.();
                        }}
                        className={SECONDARY_BTN}
                      >
                        Keep Photo
                      </button>
                      <button
                        type="button"
                        onClick={resetCaptureAndResumeCamera}
                        className={PRIMARY_BTN}
                      >
                        Discard &amp; Retake
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 items-center gap-2.5 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-3 sm:grid-cols-[1fr_auto_1fr] sm:gap-4 sm:p-3.5">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  {showCameraSwitchButton ? (
                    <button
                      type="button"
                      disabled={areCameraControlsLocked}
                      title={
                        nextWebcamDevice?.label
                          ? `Switch to ${nextWebcamDevice.label}`
                          : undefined
                      }
                      onClick={handleSwitchCamera}
                      className={SECONDARY_BTN}
                    >
                      <SwitchCamera className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                      <span>{cameraSwitchLabel}</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={areCameraControlsLocked}
                    aria-pressed={mirrored}
                    title="Flip camera preview and saved photo horizontally"
                    onClick={() => {
                      if (areCameraControlsLocked) {
                        return;
                      }
                      setMirrored((prev) => {
                        const next = !prev;
                        if (facingMode === 'user') {
                          frontMirroredRef.current = next;
                        }
                        return next;
                      });
                    }}
                    className={
                      mirrored
                        ? secondaryBtn('bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]')
                        : SECONDARY_BTN
                    }
                  >
                    <FlipHorizontal className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                    <span>{mirrored ? 'Mirror: On' : 'Mirror: Off'}</span>
                  </button>
                </div>

                <div className="flex flex-col items-center justify-center gap-1">
                  <button
                    ref={shutterBtnRef}
                    type="button"
                    disabled={cameraStatus !== 'ready' || isCountdownActive}
                    aria-keyshortcuts="Space"
                    aria-label={
                      isCountdownActive ? `Capturing in ${activeCountdown}...` : 'Capture Photo'
                    }
                    onClick={handleCaptureClick}
                    className={`group relative inline-flex h-[72px] w-[72px] items-center justify-center rounded-full border-[3px] border-[#C43670] bg-[#FBF4EB] p-1.5 shadow-[0_3px_0_#C43670] ${PRESS_FX}`}
                  >
                    <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-[#C43670] bg-[#C43670] text-[#FBF4EB] transition-colors duration-150 group-hover:bg-[#F283AF] group-hover:text-[#6B1B3D] group-disabled:bg-[#C43670] group-disabled:text-[#FBF4EB] motion-reduce:transition-none">
                      {isCountdownActive ? (
                        <span className="text-lg font-extrabold tabular-nums">
                          {activeCountdown}
                        </span>
                      ) : (
                        <Camera className="h-6 w-6" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                  <span className="text-xs font-bold text-[#6B1B3D]" aria-hidden="true">
                    {isCountdownActive ? (
                      `Capturing in ${activeCountdown}s`
                    ) : (
                      <>
                        Capture
                        <span
                          data-desktop-shortcut-hint="true"
                          className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline"
                        >
                          {' '}
                          · Space
                        </span>
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-center sm:justify-end">
                  <div
                    role="group"
                    aria-label="Countdown timer"
                    className="inline-flex flex-wrap items-center justify-center gap-1 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-1"
                  >
                    {BOOTH_COUNTDOWN_SECONDS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={areCameraControlsLocked}
                        aria-pressed={countdownSec === sec}
                        onClick={() => {
                          if (areCameraControlsLocked) {
                            return;
                          }
                          setCountdownSec(sec);
                        }}
                        className={`min-h-11 min-w-11 rounded-[16px] border-2 px-3 py-2 text-xs font-bold tabular-nums text-[#6B1B3D] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none ${
                          countdownSec === sec
                            ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                            : 'border-transparent hover:bg-[#FBD9E5] disabled:hover:bg-transparent'
                        }`}
                      >
                        {sec === 0 ? 'Off' : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <p
              data-privacy-cue="true"
              className="flex items-center justify-center gap-1.5 px-1 text-center text-xs font-semibold text-[#6B1B3D] sm:justify-start"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>Camera stays on-device · Exports exclude GPS location</span>
            </p>

            {boothNotice ? (
              <div
                data-booth-notice="true"
                role={boothNotice.tone === 'error' ? 'alert' : 'status'}
                className={`flex items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] py-1.5 pr-1.5 pl-3.5 text-xs font-semibold text-[#6B1B3D] ${
                  boothNotice.tone === 'error'
                    ? 'bg-[#FBC2D6]'
                    : boothNotice.tone === 'success'
                      ? 'bg-[#F3CC97]'
                      : 'bg-[#FBF4EB]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {boothNotice.tone === 'error' ? (
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                  ) : boothNotice.kind === 'download' ? (
                    <Download className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
                  ) : boothNotice.kind === 'share' ? (
                    <Share2 className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
                  ) : boothNotice.kind === 'album' ? (
                    <FolderPlus className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                  )}
                  <span className="min-w-0 break-words">{boothNotice.text}</span>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => setBoothNotice(null)}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[16px] text-[#6B1B3D] transition-colors hover:bg-[#F283AF]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {showFiltersPanel ? (
          <aside
            aria-label="Photo Booth filters"
            className="min-w-0 overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] lg:self-start"
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#C43670] bg-[#F3CC97] px-4 py-2.5">
              <div className="flex items-center gap-2">
                {savedPhoto ? (
                  <CheckCircle2 className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                ) : (
                  <Sliders className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                )}
                <h2 className="text-sm font-extrabold tracking-wide text-[#6B1B3D]">
                  {savedPhoto ? 'Saved Filter' : isReviewing ? 'Adjust Filter' : 'Live Filters'}
                </h2>
              </div>
            </div>

            {savedPhoto ? (
              <div data-saved-filter-summary="true" className="space-y-3 p-4">
                <div className="flex items-center gap-3">
                  <span className="block h-12 w-16 shrink-0 overflow-hidden rounded-[16px] border-2 border-[#C43670] bg-[#1E1E20]">
                    <FilterSwatchPreview
                      presetId={presetId}
                      intensity={intensity}
                      previewUrl={captured?.previewUrl ?? null}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-[#6B1B3D]">
                      Saved with {activeFilterSummary}
                    </p>
                    <p className="text-xs font-semibold text-[#6B1B3D]">
                      Open Edit in Studio to keep editing, resize pixels, or compress to Target KB.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 p-3 lg:p-3.5">
                <div
                  role="group"
                  aria-label="Filter categories"
                  className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:hidden"
                >
                  {BOOTH_FILTER_GROUPS.map((group) => {
                    const isActiveGroup = activeMobileFilterGroupId === group.id;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        aria-pressed={isActiveGroup}
                        onClick={() => setActiveMobileFilterGroupId(group.id)}
                        className={`inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full border-2 border-[#C43670] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                          isActiveGroup
                            ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                            : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                        }`}
                      >
                        {group.label}
                      </button>
                    );
                  })}
                </div>

                <div data-filter-groups="true" className="space-y-3">
                  {BOOTH_FILTER_GROUPS.map((group) => (
                    <div
                      key={group.id}
                      role="group"
                      aria-label={group.label}
                      className={`${
                        activeMobileFilterGroupId === group.id ? 'block' : 'hidden'
                      } space-y-1.5 lg:block`}
                    >
                      <h3 className="hidden text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase lg:block">
                        {group.label}
                      </h3>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
                        {group.presets.map((preset) => {
                          const isSelected = presetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              disabled={areFilterControlsLocked}
                              aria-pressed={isSelected}
                              onClick={() => handleSelectPreset(preset.id)}
                              className={`flex min-h-11 min-w-[88px] flex-col overflow-hidden rounded-[16px] border-2 border-[#C43670] text-left text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                                isSelected
                                  ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                                  : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                              }`}
                            >
                              <span className="relative block h-11 w-full border-b-2 border-[#C43670]/40 bg-[#1E1E20]">
                                <FilterSwatchPreview
                                  presetId={preset.id}
                                  intensity={isSelected ? intensity : swatchPreviewIntensity}
                                  previewUrl={captured?.previewUrl ?? null}
                                />
                                {isSelected ? (
                                  <span
                                    data-selected-check="true"
                                    aria-hidden="true"
                                    className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D]"
                                  >
                                    <Check className="h-3 w-3 stroke-[3]" />
                                  </span>
                                ) : null}
                              </span>
                              <span className="block w-full px-2 py-1.5 text-center text-xs leading-tight font-bold text-[#6B1B3D] lg:text-left">
                                {preset.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {presetId !== 'original' ? (
                  <div
                    data-filter-intensity-section="true"
                    className="space-y-2 border-t-2 border-[#C43670]/25 pt-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor={intensityId} className="font-bold text-[#6B1B3D]">
                        Filter Intensity
                      </label>
                      <div className="flex items-center gap-2">
                        {intensity !== 100 ? (
                          <button
                            type="button"
                            disabled={areFilterControlsLocked}
                            aria-label="Reset filter intensity to 100%"
                            onClick={() => setIntensity(100)}
                            className="min-h-11 rounded-[16px] px-2 text-xs font-extrabold text-[#C43670] underline decoration-2 underline-offset-2 transition-colors hover:text-[#6B1B3D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:opacity-60"
                          >
                            Reset
                          </button>
                        ) : null}
                        <span className="font-extrabold tabular-nums text-[#6B1B3D]">
                          {intensity}%
                        </span>
                      </div>
                    </div>
                    <input
                      id={intensityId}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={intensity}
                      aria-valuetext={`${intensity}%`}
                      disabled={areFilterControlsLocked}
                      onChange={(event) => {
                        if (areFilterControlsLocked) {
                          return;
                        }
                        setIntensity(Number(event.target.value));
                      }}
                      className="min-h-11 w-full cursor-pointer accent-[#C43670] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60"
                    />
                    <button
                      type="button"
                      data-compare-original="true"
                      disabled={areFilterControlsLocked}
                      aria-pressed={isComparingOriginal}
                      onPointerDown={(event) => {
                        if (areFilterControlsLocked || comparePointerIdRef.current !== null) {
                          return;
                        }
                        comparePointerIdRef.current = event.pointerId ?? 'primary';
                        try {
                          event.currentTarget.setPointerCapture?.(event.pointerId);
                        } catch {
                          // Pointer capture may be unavailable for synthesized events.
                        }
                        setIsComparingOriginal(true);
                      }}
                      onPointerUp={(event) => {
                        if (
                          comparePointerIdRef.current === null ||
                          (event.pointerId !== undefined &&
                            comparePointerIdRef.current !== event.pointerId)
                        ) {
                          return;
                        }
                        comparePointerIdRef.current = null;
                        setIsComparingOriginal(false);
                      }}
                      onPointerCancel={() => {
                        comparePointerIdRef.current = null;
                        setIsComparingOriginal(false);
                      }}
                      onLostPointerCapture={() => {
                        comparePointerIdRef.current = null;
                        setIsComparingOriginal(false);
                      }}
                      onKeyDown={(event) => {
                        if (
                          !areFilterControlsLocked &&
                          (event.key === ' ' || event.key === 'Enter')
                        ) {
                          event.preventDefault();
                          setIsComparingOriginal(true);
                        }
                      }}
                      onKeyUp={(event) => {
                        if (event.key === ' ' || event.key === 'Enter') {
                          event.preventDefault();
                          setIsComparingOriginal(false);
                        }
                      }}
                      onBlur={() => {
                        comparePointerIdRef.current = null;
                        setIsComparingOriginal(false);
                      }}
                      className={`w-full touch-none justify-center select-none ${
                        isComparingOriginal
                          ? secondaryBtn('bg-[#F3CC97] disabled:hover:bg-[#F3CC97]')
                          : SECONDARY_BTN
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                      <span>
                        {isComparingOriginal ? 'Showing Original' : 'Hold to Compare Original'}
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
