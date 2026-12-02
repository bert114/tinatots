import {
  BOOTH_COUNTDOWN_SECONDS,
  BOOTH_FILTER_PRESETS,
  MAX_BATCH_FILES,
  MEME_CHALLENGE_SHOT_COUNTS,
  MEME_CHALLENGE_STRIP_MODES,
} from '@photostudio/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Columns2,
  Download,
  Eye,
  FlipHorizontal,
  FolderPlus,
  Images,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  Share2,
  ShieldCheck,
  Shuffle,
  Sliders,
  Sparkles,
  SwitchCamera,
  Timer,
  Undo2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import {
  buildCssFilterString,
  captureRawBoothFrame,
  renderFilteredCanvasToBlob,
} from '../../lib/booth-filters';
import { triggerBlobDownload } from '../../lib/download';
import { formatBytes } from '../../lib/format';
import {
  composeMemeChallengeToBlob,
  getDefaultLayoutForShotCount,
  resolveLayoutForShotCount,
} from '../../lib/meme-compositor';
import {
  clearPersistedUploadedMemes,
  deletePersistedUploadedMeme,
  loadDeckPreferences,
  loadPersistedUploadedMemes,
  saveDeckPreferences,
  savePersistedUploadedMemes,
} from '../../lib/meme-deck-storage';
import {
  buildMemeChallengeQueue,
  getDefaultSystemMemes,
  handleTablistKeyDown,
  loadMemeImage,
  loadSystemMemeManifest,
  pickRandomMeme,
  prepareMemeUploadsForLibrary,
  resolveActiveMemeDeck,
  SYSTEM_PHOTO_MEMES,
} from '../../lib/meme-presets';
import { sharePhotoBlob } from '../../lib/web-share';
import { MemePickerPanel } from './MemePickerPanel';
import { MemeReferenceStage } from './MemeReferenceStage';
import { MemeReviewControls } from './MemeReviewControls';

const SHUTTER_FLASH_MS = 150;
const POST_CAPTURE_RENDER_DEBOUNCE_MS = 100;
const ROULETTE_SPIN_DELAYS_MS = [55, 75, 100, 130, 160];
export const REVIEW_WARM_STREAM_TIMEOUT_MS = 15_000;
export const MEME_INTERMISSION_MS = 1_200;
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

const DESTRUCTIVE_BTN = `inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:hover:bg-[#FBC2D6] ${PRESS_FX}`;

export function PhotoBoothView({
  albums = [],
  initialMode = 'classic',
  onModeChange,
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
  const sidebarTabsBaseId = useId();
  const sessionSetupHeadingId = useId();
  const mobileDeckHeadingId = useId();

  const viewfinderRef = useRef(null);
  const shutterBtnRef = useRef(null);
  const cancelCountdownBtnRef = useRef(null);
  const resumeStripBtnRef = useRef(null);
  const continueStripBtnRef = useRef(null);
  const reviewPrimaryBtnRef = useRef(null);
  const retakeBtnRef = useRef(null);
  const keepPhotoBtnRef = useRef(null);
  const newAlbumTriggerRef = useRef(null);
  const newAlbumTitleInputRef = useRef(null);
  const mobileDeckTriggerRef = useRef(null);
  const mobileDeckDrawerRef = useRef(null);
  const mobileDeckCloseBtnRef = useRef(null);
  const mobileDeckReturnFocusRef = useRef(null);
  const sessionSetupContainerRef = useRef(null);
  const sessionSetupTriggerRef = useRef(null);
  const sessionSetupCloseBtnRef = useRef(null);
  const pendingUndoUploadRef = useRef(null);
  const videoRef = useRef(null);
  const rawCanvasRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const countdownTimerRef = useRef(null);
  const memeIntermissionTimerRef = useRef(null);
  const rouletteSpinTimerRef = useRef(null);
  const pendingSpinTargetRef = useRef(null);
  const shutterFlashTimerRef = useRef(null);
  const reviewStreamTimerRef = useRef(null);
  const focusShutterOnReadyRef = useRef(false);
  const focusReviewOnCaptureRef = useRef(false);
  const isReviewingRef = useRef(false);
  const frontMirroredRef = useRef(true);
  const comparePointerIdRef = useRef(null);
  const activePreviewUrlRef = useRef(null);
  const rawSwatchUrlRef = useRef(null);
  const unfilteredMemePreviewRef = useRef({ key: '', url: null });
  const customMemesRef = useRef([]);
  const memeStripSessionRef = useRef(null);
  const isMountedRef = useRef(true);
  const isCapturingRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const albumAssignInFlightRef = useRef(false);
  const createAlbumInFlightRef = useRef(false);
  const onUnsavedCaptureChangeRef = useRef(onUnsavedCaptureChange);
  onUnsavedCaptureChangeRef.current = onUnsavedCaptureChange;

  const initialDeckPrefs = useMemo(() => loadDeckPreferences(), []);
  const [boothMode, setBoothMode] = useState(initialMode === 'meme' ? 'meme' : 'classic');
  const [systemMemes, setSystemMemes] = useState(() => getDefaultSystemMemes());
  const [memePlayersMode, setMemePlayersMode] = useState('solo');
  const [showDuoGuide, setShowDuoGuide] = useState(true);
  const [memeShotCount, setMemeShotCount] = useState(1);
  const [memeStripMode, setMemeStripMode] = useState('roulette');
  const [deckScope, setDeckScope] = useState(() =>
    initialDeckPrefs.deckScope === 'album' ? 'builtin' : initialDeckPrefs.deckScope
  );
  const [memeBrowseTab, setMemeBrowseTab] = useState(() =>
    initialDeckPrefs.deckScope === 'album' ? 'library' : initialDeckPrefs.deckScope
  );
  const [chosenMemeIds, setChosenMemeIds] = useState(() => initialDeckPrefs.chosenMemeIds);
  const [selectedMemePackId, setSelectedMemePackId] = useState('solo_photos');
  const [customMemes, setCustomMemes] = useState([]);
  const [uploadsHydrated, setUploadsHydrated] = useState(false);
  const [libraryMemes, setLibraryMemes] = useState([]);
  const [selectedMemeAlbumId, setSelectedMemeAlbumId] = useState('');
  const [selectedMemeAlbumTitle, setSelectedMemeAlbumTitle] = useState('');
  const [albumMemePhotos, setAlbumMemePhotos] = useState([]);
  const [selectedMeme, setSelectedMeme] = useState(() =>
    initialDeckPrefs.deckScope === 'builtin' ? SYSTEM_PHOTO_MEMES[0] : null
  );
  const [isSpinningMeme, setIsSpinningMeme] = useState(false);
  const [isMobileDeckOpen, setIsMobileDeckOpen] = useState(false);
  const [isSessionSetupOpen, setIsSessionSetupOpen] = useState(false);
  const [saveUploadsAlbumState, setSaveUploadsAlbumState] = useState({
    status: 'idle',
    message: '',
    progressText: '',
  });
  const [memeSidebarTab, setMemeSidebarTab] = useState('challenge');
  const [memeReviewSidebarTab, setMemeReviewSidebarTab] = useState('customize');
  const [memeLayout, setMemeLayout] = useState('side_by_side');
  const [memeFrameTheme, setMemeFrameTheme] = useState('blush_stationery');
  const [showMemeCaptions, setShowMemeCaptions] = useState(true);
  const [capturedMemeShots, setCapturedMemeShots] = useState(null);
  const [memeStripSession, setMemeStripSession] = useState(null);
  const [confirmingStripCancel, setConfirmingStripCancel] = useState(false);
  const [retakingShotIndex, setRetakingShotIndex] = useState(null);
  const [savedMemeSignature, setSavedMemeSignature] = useState(null);
  const [unfilteredMemePreviewUrl, setUnfilteredMemePreviewUrl] = useState(null);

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

  customMemesRef.current = customMemes;
  memeStripSessionRef.current = memeStripSession;

  const isMemeMode = boothMode === 'meme';
  const isStripRunning = Boolean(memeStripSession);
  const isReviewing = Boolean(captured && retakingShotIndex === null);
  isReviewingRef.current = isReviewing;
  const isCountdownActive = activeCountdown !== null;
  const currentMemeEditSignature = captured?.isMemeChallenge
    ? `${resolveLayoutForShotCount(memeLayout, captured.shotCount || 1)}|${memeFrameTheme}|${showMemeCaptions ? 1 : 0}|${presetId}|${intensity}`
    : null;
  const hasUnsavedMemeEditsAfterSave = Boolean(
    captured?.isMemeChallenge &&
    savedPhoto &&
    savedMemeSignature &&
    currentMemeEditSignature !== savedMemeSignature
  );
  const hasUnsavedCapture = Boolean(captured && (!savedPhoto || hasUnsavedMemeEditsAfterSave));
  const isPersistBusy = saveStatus === 'saving' || editorLaunchPending;
  const isBoothModeLocked =
    isCountdownActive || isStripRunning || isReviewing || retakingShotIndex !== null;
  const showFiltersPanel = cameraStatus === 'ready' || isReviewing;
  const areCameraControlsLocked =
    cameraStatus !== 'ready' || isCountdownActive || isStripRunning || isReviewing;
  const areMemeSetupControlsLocked =
    isCountdownActive || isStripRunning || isReviewing || retakingShotIndex !== null;
  const canAdjustFilters =
    (!isReviewing && cameraStatus === 'ready' && !isCountdownActive && !isStripRunning) ||
    (isReviewing && (!savedPhoto || Boolean(captured?.isMemeChallenge)) && !isPersistBusy);
  const areFilterControlsLocked = !canAdjustFilters;

  function revokeActivePreviewUrl() {
    if (activePreviewUrlRef.current && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(activePreviewUrlRef.current);
    }
    activePreviewUrlRef.current = null;
  }

  function revokeAuxiliaryMemeUrls() {
    if (rawSwatchUrlRef.current && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(rawSwatchUrlRef.current);
    }
    rawSwatchUrlRef.current = null;
    if (unfilteredMemePreviewRef.current.url && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(unfilteredMemePreviewRef.current.url);
    }
    unfilteredMemePreviewRef.current = { key: '', url: null };
    setUnfilteredMemePreviewUrl(null);
  }

  function clearMemeIntermissionTimer() {
    if (memeIntermissionTimerRef.current) {
      clearTimeout(memeIntermissionTimerRef.current);
      memeIntermissionTimerRef.current = null;
    }
  }

  function clearRouletteSpinTimer({ commitTarget = false } = {}) {
    if (rouletteSpinTimerRef.current) {
      clearTimeout(rouletteSpinTimerRef.current);
      rouletteSpinTimerRef.current = null;
    }
    const target = pendingSpinTargetRef.current;
    pendingSpinTargetRef.current = null;
    setIsSpinningMeme(false);
    if (commitTarget && target) {
      setSelectedMeme(target);
      return target;
    }
    return null;
  }

  function notifyUnsavedCapture(nextUnsaved) {
    onUnsavedCaptureChangeRef.current?.(nextUnsaved);
  }

  const clearReviewStreamTimer = useCallback(() => {
    if (reviewStreamTimerRef.current) {
      clearTimeout(reviewStreamTimerRef.current);
      reviewStreamTimerRef.current = null;
    }
  }, []);

  function hasWarmLiveStream() {
    if (!streamRef.current) {
      return false;
    }
    const tracks = streamRef.current.getTracks?.() ?? [];
    return tracks.some((track) => track?.readyState !== 'ended');
  }

  const stopActiveStream = useCallback(() => {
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
  }, [clearReviewStreamTimer]);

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
      void videoRef.current.play?.()?.catch?.(() => { });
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

  const abortStripOrCountdownNow = useCallback(() => {
    clearCountdownTimer();
    clearMemeIntermissionTimer();
    const wasStrip = Boolean(memeStripSessionRef.current);
    memeStripSessionRef.current = null;
    setMemeStripSession(null);
    setConfirmingStripCancel(false);
    focusShutterOnReadyRef.current = true;
    setActiveCountdown(null);
    setCountdownAnnouncement(wasStrip ? 'Meme strip cancelled' : 'Countdown cancelled');
  }, []);

  function handlePauseStrip() {
    const activeSession = memeStripSessionRef.current;
    if (!activeSession) {
      return;
    }
    clearCountdownTimer();
    clearMemeIntermissionTimer();
    setActiveCountdown(null);
    const pausedSession = { ...activeSession, phase: 'paused' };
    memeStripSessionRef.current = pausedSession;
    setMemeStripSession(pausedSession);
    setCountdownAnnouncement(
      `Strip paused before shot ${activeSession.currentIndex + 1} of ${activeSession.queue.length}.`
    );
    window.requestAnimationFrame(() => {
      continueStripBtnRef.current?.focus?.();
    });
  }

  function handleCancelCountdown() {
    const activeSession = memeStripSessionRef.current;
    if (activeSession && activeSession.capturedShots.length > 0 && !confirmingStripCancel) {
      clearCountdownTimer();
      clearMemeIntermissionTimer();
      setActiveCountdown(null);
      const pausedSession = { ...activeSession, phase: 'paused' };
      memeStripSessionRef.current = pausedSession;
      setMemeStripSession(pausedSession);
      setConfirmingStripCancel(true);
      setCountdownAnnouncement(
        `Strip paused. Confirm whether to resume, keep ${activeSession.capturedShots.length} captured ${activeSession.capturedShots.length === 1 ? 'shot' : 'shots'
        }, or discard.`
      );
      return;
    }
    abortStripOrCountdownNow();
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearCountdownTimer();
      clearMemeIntermissionTimer();
      if (rouletteSpinTimerRef.current) {
        clearTimeout(rouletteSpinTimerRef.current);
        rouletteSpinTimerRef.current = null;
      }
      pendingSpinTargetRef.current = null;
      clearShutterFlashTimer();
      stopActiveStream();
      revokeActivePreviewUrl();
      if (rawSwatchUrlRef.current && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(rawSwatchUrlRef.current);
        rawSwatchUrlRef.current = null;
      }
      if (unfilteredMemePreviewRef.current.url && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(unfilteredMemePreviewRef.current.url);
        unfilteredMemePreviewRef.current = { key: '', url: null };
      }
      if (pendingUndoUploadRef.current) {
        clearTimeout(pendingUndoUploadRef.current.timerId);
        const pendingItem = pendingUndoUploadRef.current.item;
        pendingUndoUploadRef.current = null;
        if (pendingItem?.id) {
          void deletePersistedUploadedMeme(pendingItem.id);
          if (pendingItem.isObjectUrl && pendingItem.imageUrl && typeof URL.revokeObjectURL === 'function') {
            URL.revokeObjectURL(pendingItem.imageUrl);
          }
        }
      }
      if (typeof URL.revokeObjectURL === 'function') {
        for (const item of customMemesRef.current) {
          if (item?.isObjectUrl && item?.imageUrl) {
            URL.revokeObjectURL(item.imageUrl);
          }
        }
      }
      onUnsavedCaptureChangeRef.current?.(false);
    };
  }, [stopActiveStream]);

  useEffect(() => {
    let active = true;
    void loadSystemMemeManifest().then((loaded) => {
      if (active && isMountedRef.current && Array.isArray(loaded) && loaded.length > 0) {
        setSystemMemes(loaded);
      }
    });
    void loadPersistedUploadedMemes().then((restored) => {
      if (!active || !isMountedRef.current) {
        if (typeof URL.revokeObjectURL === 'function') {
          for (const item of restored) {
            if (item?.isObjectUrl && item?.imageUrl) {
              URL.revokeObjectURL(item.imageUrl);
            }
          }
        }
        return;
      }
      if (restored.length > 0) {
        setCustomMemes((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          const uniqueRestored = restored.filter((item) => !existingIds.has(item.id));
          return [...prev, ...uniqueRestored];
        });
      }
      setUploadsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    saveDeckPreferences({
      deckScope: deckScope === 'album' ? 'builtin' : deckScope,
      chosenMemeIds,
    });
  }, [deckScope, chosenMemeIds]);

  useEffect(() => {
    const normalized = initialMode === 'meme' ? 'meme' : 'classic';
    if (!isBoothModeLocked) {
      setBoothMode(normalized);
    }
  }, [initialMode, isBoothModeLocked]);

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
      !isStripRunning &&
      !isReviewing &&
      cameraStatus === 'ready'
    ) {
      focusShutterOnReadyRef.current = false;
      shutterBtnRef.current?.focus?.();
    }
  }, [isCountdownActive, isStripRunning, isReviewing, cameraStatus]);

  useEffect(() => {
    if (focusReviewOnCaptureRef.current && isReviewing) {
      focusReviewOnCaptureRef.current = false;
      reviewPrimaryBtnRef.current?.focus?.();
    }
  }, [isReviewing]);

  const openMobileDeck = useCallback((triggerEl = null) => {
    setIsSessionSetupOpen(false);
    // Desktop (>=1024px) renders the sidebar inline — never lock desktop behind a mobile aria-modal dialog
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      return;
    }
    const activeEl =
      triggerEl instanceof HTMLElement
        ? triggerEl
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : mobileDeckTriggerRef.current;
    mobileDeckReturnFocusRef.current = activeEl;
    setIsMobileDeckOpen(true);
  }, []);

  const closeMobileDeck = useCallback(({ restoreFocus = true } = {}) => {
    setIsMobileDeckOpen(false);
    if (!restoreFocus) {
      return;
    }
    const target =
      mobileDeckReturnFocusRef.current && mobileDeckReturnFocusRef.current.isConnected
        ? mobileDeckReturnFocusRef.current
        : mobileDeckTriggerRef.current;
    window.requestAnimationFrame(() => {
      target?.focus?.();
    });
  }, []);

  useEffect(() => {
    if (!confirmingStripCancel) {
      return;
    }
    resumeStripBtnRef.current?.focus?.();
  }, [confirmingStripCancel]);

  useEffect(() => {
    if (!isCountdownActive && !isStripRunning) {
      return undefined;
    }

    if (isCountdownActive && !confirmingStripCancel) {
      cancelCountdownBtnRef.current?.focus?.();
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (confirmingStripCancel) {
          setConfirmingStripCancel(false);
          setCountdownAnnouncement('Dismissed discard prompt. Strip remains paused.');
          window.requestAnimationFrame(() => {
            continueStripBtnRef.current?.focus?.();
          });
          return;
        }
        const activeSession = memeStripSessionRef.current;
        if (activeSession && activeSession.capturedShots.length > 0) {
          clearCountdownTimer();
          clearMemeIntermissionTimer();
          setActiveCountdown(null);
          const pausedSession = { ...activeSession, phase: 'paused' };
          memeStripSessionRef.current = pausedSession;
          setMemeStripSession(pausedSession);
          setConfirmingStripCancel(true);
          setCountdownAnnouncement(
            `Strip paused. Confirm whether to resume, keep ${activeSession.capturedShots.length} captured ${activeSession.capturedShots.length === 1 ? 'shot' : 'shots'
            }, or discard.`
          );
          return;
        }
        abortStripOrCountdownNow();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCountdownActive, isStripRunning, confirmingStripCancel, abortStripOrCountdownNow]);

  useEffect(() => {
    if (isCountdownActive || isStripRunning || isReviewing) {
      setIsMobileDeckOpen(false);
      setIsSessionSetupOpen(false);
    }
  }, [isCountdownActive, isStripRunning, isReviewing]);

  useEffect(() => {
    if (!isMemeMode || cameraStatus === 'error') {
      setIsSessionSetupOpen(false);
    }
  }, [isMemeMode, cameraStatus]);

  useEffect(() => {
    if (!isSessionSetupOpen) {
      return undefined;
    }

    sessionSetupCloseBtnRef.current?.focus?.();

    function handlePointerDown(event) {
      if (
        sessionSetupContainerRef.current &&
        !sessionSetupContainerRef.current.contains(event.target)
      ) {
        setIsSessionSetupOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsSessionSetupOpen(false);
        window.requestAnimationFrame(() => {
          sessionSetupTriggerRef.current?.focus?.();
        });
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isSessionSetupOpen]);

  useEffect(() => {
    if (!isMobileDeckOpen) {
      return undefined;
    }

    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setIsMobileDeckOpen(false);
      return undefined;
    }

    const drawerEl = mobileDeckDrawerRef.current;
    const FOCUSABLE_SELECTOR =
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

    function isFocusableVisible(el) {
      if (
        el.hasAttribute('disabled') ||
        el.tabIndex < 0 ||
        el.getAttribute('aria-hidden') === 'true' ||
        el.closest('[hidden], [aria-hidden="true"]')
      ) {
        return false;
      }
      let node = el;
      while (node && node !== drawerEl) {
        if (node.classList?.contains('hidden') && window.innerWidth < 1024) {
          return false;
        }
        const style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(node) : null;
        if (style && (style.display === 'none' || style.visibility === 'hidden')) {
          return false;
        }
        node = node.parentElement;
      }
      return true;
    }

    const initialTarget =
      mobileDeckCloseBtnRef.current || drawerEl?.querySelector?.(FOCUSABLE_SELECTOR);
    initialTarget?.focus?.();

    function handleKeyDown(event) {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMobileDeck({ restoreFocus: true });
        return;
      }
      if (event.key === 'Tab' && drawerEl) {
        const focusables = Array.from(drawerEl.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          isFocusableVisible
        );
        if (focusables.length === 0) {
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const current = document.activeElement;
        if (event.shiftKey) {
          if (current === first || !drawerEl.contains(current)) {
            event.preventDefault();
            last.focus();
          }
        } else if (current === last || !drawerEl.contains(current)) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    const desktopMediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : null;
    function handleDesktopMediaChange(event) {
      if (event?.matches) {
        closeMobileDeck({ restoreFocus: false });
      }
    }
    function handleWindowResize() {
      if (window.innerWidth >= 1024) {
        closeMobileDeck({ restoreFocus: false });
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleWindowResize);
    desktopMediaQuery?.addEventListener?.('change', handleDesktopMediaChange);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleWindowResize);
      desktopMediaQuery?.removeEventListener?.('change', handleDesktopMediaChange);
    };
  }, [isMobileDeckOpen, closeMobileDeck]);

  useEffect(() => {
    if (!confirmingRetake) {
      return undefined;
    }

    keepPhotoBtnRef.current?.focus?.();

    function handleKeyDown(event) {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setConfirmingRetake(false);
        retakeBtnRef.current?.focus?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [confirmingRetake]);

  useEffect(() => {
    if (!isCreatingAlbum) {
      return undefined;
    }

    newAlbumTitleInputRef.current?.focus?.();

    function handleKeyDown(event) {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsCreatingAlbum(false);
        setCreateAlbumError('');
        window.requestAnimationFrame(() => {
          newAlbumTriggerRef.current?.focus?.();
        });
      }
    }

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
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
          await videoRef.current.play?.()?.catch?.(() => { });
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
  }, [facingMode, selectedDeviceId, cameraRetryKey, cameraReconnectToken, stopActiveStream]);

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
    if (presetId === 'original' || (savedPhoto && !captured?.isMemeChallenge) || areFilterControlsLocked) {
      comparePointerIdRef.current = null;
      setIsComparingOriginal(false);
    }
  }, [presetId, savedPhoto, captured?.isMemeChallenge, areFilterControlsLocked]);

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

  const activeMemeDeck = useMemo(
    () =>
      resolveActiveMemeDeck({
        deckScope,
        playersMode: memePlayersMode,
        packId: selectedMemePackId,
        systemMemes,
        uploadedMemes: customMemes,
        chosenMemeIds,
        libraryMemes,
        albumMemes: albumMemePhotos,
      }),
    [
      deckScope,
      memePlayersMode,
      selectedMemePackId,
      systemMemes,
      customMemes,
      chosenMemeIds,
      libraryMemes,
      albumMemePhotos,
    ]
  );

  // Reconcile persisted non-builtin deck after async IndexedDB/Library hydration (eliminates phantom Built-in meme)
  useEffect(() => {
    if (!uploadsHydrated || selectedMeme) {
      return;
    }
    if (activeMemeDeck.length > 0) {
      setSelectedMeme(activeMemeDeck[0]);
    }
  }, [uploadsHydrated, selectedMeme, activeMemeDeck]);

  function handleSwitchBoothMode(nextMode) {
    const normalized = nextMode === 'meme' ? 'meme' : 'classic';
    if (isBoothModeLocked || normalized === boothMode) {
      return;
    }
    clearRouletteSpinTimer({ commitTarget: true });
    setBoothMode(normalized);
    setBoothNotice(null);
    if (normalized === 'meme' && memeShotCount > 1 && countdownSec === 0) {
      setCountdownSec(3);
    }
    onModeChange?.(normalized);
  }

  function handleDeckScopeChange(nextScope) {
    if (areMemeSetupControlsLocked) {
      return;
    }
    clearRouletteSpinTimer();
    setDeckScope(nextScope);
    setMemeBrowseTab(nextScope === 'album' ? 'library' : nextScope);
    const nextDeck = resolveActiveMemeDeck({
      deckScope: nextScope,
      playersMode: memePlayersMode,
      packId: selectedMemePackId,
      systemMemes,
      uploadedMemes: customMemes,
      chosenMemeIds,
      libraryMemes,
      albumMemes: albumMemePhotos,
    });
    if (nextDeck.length === 0) {
      setSelectedMeme(null);
    } else if (!selectedMeme || !nextDeck.some((item) => item.id === selectedMeme.id)) {
      setSelectedMeme(nextDeck[0]);
    }
  }

  /** Non-destructive browse tab switch: lets users inspect sources without wiping the staged meme. */
  function handleBrowseTabChange(nextTab) {
    if (areMemeSetupControlsLocked) {
      return;
    }
    setMemeBrowseTab(nextTab);
  }

  /** Selecting a meme tile stages it immediately and aligns the active Roll pool to its source. */
  function handleSelectMeme(meme, sourceScope = null) {
    if (areMemeSetupControlsLocked || !meme) {
      return;
    }
    clearRouletteSpinTimer();
    setSelectedMeme(meme);
    if (sourceScope) {
      setDeckScope(sourceScope);
    }
  }

  function handleMemePlayersModeChange(nextPlayers) {
    if (areMemeSetupControlsLocked) {
      return;
    }
    clearRouletteSpinTimer();
    const mode = nextPlayers === 'duo' ? 'duo' : 'solo';
    const defaultPackId = mode === 'duo' ? 'duo_photos' : 'solo_photos';
    setMemePlayersMode(mode);
    setSelectedMemePackId(defaultPackId);
    if (deckScope === 'builtin') {
      const nextDeck = resolveActiveMemeDeck({
        deckScope: 'builtin',
        playersMode: mode,
        packId: defaultPackId,
        systemMemes,
      });
      if (nextDeck[0]) {
        setSelectedMeme(nextDeck[0]);
      }
    }
  }

  function handleMemeShotCountChange(nextCount) {
    if (areMemeSetupControlsLocked) {
      return;
    }
    const normalizedCount = Number(nextCount) || 1;
    setMemeShotCount(normalizedCount);
    setMemeLayout(getDefaultLayoutForShotCount(normalizedCount));
    if (normalizedCount > 1 && countdownSec === 0) {
      setCountdownSec(3);
    }
  }

  function handleSelectedMemePackChange(nextPackId) {
    if (areMemeSetupControlsLocked) {
      return;
    }
    clearRouletteSpinTimer();
    setSelectedMemePackId(nextPackId);
    if (deckScope === 'builtin') {
      const nextDeck = resolveActiveMemeDeck({
        deckScope: 'builtin',
        playersMode: memePlayersMode,
        packId: nextPackId,
        systemMemes,
      });
      if (nextDeck.length > 0 && !nextDeck.some((item) => item.id === selectedMeme?.id)) {
        setSelectedMeme(nextDeck[0]);
      }
    }
  }

  function handleRandomMeme() {
    if (areMemeSetupControlsLocked || activeMemeDeck.length === 0) {
      return;
    }
    clearRouletteSpinTimer();
    const rolled = pickRandomMeme(activeMemeDeck, selectedMeme?.id);
    if (!rolled) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || activeMemeDeck.length <= 1) {
      setSelectedMeme(rolled);
      setCountdownAnnouncement(`Selected meme: ${rolled.title}`);
      return;
    }

    pendingSpinTargetRef.current = rolled;
    setIsSpinningMeme(true);
    let stepIndex = 0;
    let lastPreviewId = selectedMeme?.id ?? null;

    function runSpinStep() {
      if (!isMountedRef.current) {
        return;
      }
      if (stepIndex >= ROULETTE_SPIN_DELAYS_MS.length) {
        rouletteSpinTimerRef.current = null;
        pendingSpinTargetRef.current = null;
        setIsSpinningMeme(false);
        setSelectedMeme(rolled);
        setCountdownAnnouncement(`Selected meme: ${rolled.title}`);
        return;
      }
      const previewPick = pickRandomMeme(activeMemeDeck, lastPreviewId);
      if (previewPick) {
        lastPreviewId = previewPick.id;
        setSelectedMeme(previewPick);
      }
      const delay = ROULETTE_SPIN_DELAYS_MS[stepIndex];
      stepIndex += 1;
      rouletteSpinTimerRef.current = setTimeout(runSpinStep, delay);
    }

    runSpinStep();
  }

  function commitPendingUndoUpload() {
    if (!pendingUndoUploadRef.current) {
      return;
    }
    const { item, timerId } = pendingUndoUploadRef.current;
    clearTimeout(timerId);
    pendingUndoUploadRef.current = null;
    if (item?.id) {
      void deletePersistedUploadedMeme(item.id);
      if (item.isObjectUrl && item.imageUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(item.imageUrl);
      }
    }
  }

  function handleUndoRemovedUpload() {
    const pending = pendingUndoUploadRef.current;
    if (!pending) {
      return;
    }
    clearTimeout(pending.timerId);
    pendingUndoUploadRef.current = null;
    const { item, index, wasInChosenMix, wasSelected } = pending;
    setCustomMemes((prev) => {
      if (prev.some((entry) => entry.id === item.id)) {
        return prev;
      }
      const next = [...prev];
      const clampedIdx = Math.min(Math.max(0, index), next.length);
      next.splice(clampedIdx, 0, item);
      return next;
    });
    if (wasInChosenMix) {
      setChosenMemeIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    }
    if (wasSelected) {
      setSelectedMeme(item);
    }
    setBoothNotice(null);
    setCountdownAnnouncement(`Restored "${item.title}" to Uploads.`);
  }

  function handleAddCustomMemes(entries) {
    const added = Array.isArray(entries) ? entries.filter(Boolean) : [];
    if (added.length === 0) {
      return;
    }
    clearRouletteSpinTimer();
    const nextUploads = [...added, ...customMemes];
    setCustomMemes(nextUploads);
    setDeckScope('uploads');
    setMemeBrowseTab('uploads');
    setSaveUploadsAlbumState({ status: 'idle', message: '', progressText: '' });
    setSelectedMeme(added[0]);
    setCountdownAnnouncement(
      `Added ${added.length} ${added.length === 1 ? 'meme photo' : 'meme photos'}. Active deck switched to Uploads.`
    );
    void savePersistedUploadedMemes(added);
  }

  function handleRemoveCustomMeme(memeId) {
    clearRouletteSpinTimer();
    commitPendingUndoUpload();
    const targetIndex = customMemes.findIndex((item) => item.id === memeId);
    const target = targetIndex >= 0 ? customMemes[targetIndex] : null;
    if (!target) {
      return;
    }

    const wasInChosenMix = chosenMemeIds.includes(memeId);
    const wasSelected = selectedMeme?.id === memeId;
    const remainingCustom = customMemes.filter((item) => item.id !== memeId);
    const nextChosen = chosenMemeIds.filter((id) => id !== memeId);
    setCustomMemes(remainingCustom);
    setChosenMemeIds(nextChosen);

    const timerId = setTimeout(() => {
      commitPendingUndoUpload();
      if (isMountedRef.current) {
        setBoothNotice((prev) => (prev?.kind === 'undo-upload' ? null : prev));
      }
    }, 6000);
    pendingUndoUploadRef.current = {
      item: target,
      index: targetIndex,
      wasInChosenMix,
      wasSelected,
      timerId,
    };

    setBoothNotice({
      tone: 'info',
      kind: 'undo-upload',
      text: `Removed "${target.title}" from Uploads.`,
      undoLabel: 'Undo',
      onUndo: handleUndoRemovedUpload,
    });

    if (wasSelected) {
      const nextDeck = resolveActiveMemeDeck({
        deckScope,
        playersMode: memePlayersMode,
        packId: selectedMemePackId,
        systemMemes,
        uploadedMemes: remainingCustom,
        chosenMemeIds: nextChosen,
        libraryMemes,
        albumMemes: albumMemePhotos,
      });
      setSelectedMeme(nextDeck[0] ?? null);
    }
  }

  function handleClearCustomMemes() {
    clearRouletteSpinTimer();
    commitPendingUndoUpload();
    if (typeof URL.revokeObjectURL === 'function') {
      for (const item of customMemes) {
        if (item?.isObjectUrl && item?.imageUrl) {
          URL.revokeObjectURL(item.imageUrl);
        }
      }
    }
    const uploadIds = new Set(customMemes.map((item) => item.id));
    const nextChosen = chosenMemeIds.filter((id) => !uploadIds.has(id));
    setCustomMemes([]);
    setChosenMemeIds(nextChosen);
    setSaveUploadsAlbumState({ status: 'idle', message: '', progressText: '' });
    void clearPersistedUploadedMemes();
    if (deckScope === 'uploads' || (selectedMeme && uploadIds.has(selectedMeme.id))) {
      const nextDeck = resolveActiveMemeDeck({
        deckScope,
        playersMode: memePlayersMode,
        packId: selectedMemePackId,
        systemMemes,
        uploadedMemes: [],
        chosenMemeIds: nextChosen,
        libraryMemes,
        albumMemes: albumMemePhotos,
      });
      setSelectedMeme(nextDeck[0] ?? null);
    }
  }

  function handleToggleChosenMeme(meme) {
    if (areMemeSetupControlsLocked || !meme?.id) {
      return;
    }
    clearRouletteSpinTimer();
    const exists = chosenMemeIds.includes(meme.id);
    const nextChosen = exists
      ? chosenMemeIds.filter((id) => id !== meme.id)
      : [...chosenMemeIds, meme.id];
    setChosenMemeIds(nextChosen);
    setCountdownAnnouncement(
      exists
        ? `Removed ${meme.title} from My Mix (${nextChosen.length} ${nextChosen.length === 1 ? 'photo' : 'photos'}).`
        : `Added ${meme.title} to My Mix (${nextChosen.length} ${nextChosen.length === 1 ? 'photo' : 'photos'}).`
    );
    if (exists && deckScope === 'custom' && selectedMeme?.id === meme.id) {
      const nextDeck = resolveActiveMemeDeck({
        deckScope: 'custom',
        playersMode: memePlayersMode,
        packId: selectedMemePackId,
        systemMemes,
        uploadedMemes: customMemes,
        chosenMemeIds: nextChosen,
        libraryMemes,
        albumMemes: albumMemePhotos,
      });
      setSelectedMeme(nextDeck[0] ?? null);
    }
  }

  function handleClearChosenMix() {
    if (areMemeSetupControlsLocked) {
      return;
    }
    clearRouletteSpinTimer();
    setChosenMemeIds([]);
    if (deckScope === 'custom') {
      setSelectedMeme(null);
    }
  }

  const handleLibraryMemesLoaded = useCallback((entries) => {
    setLibraryMemes((prev) => {
      const prevIds = prev.map((item) => item.id).join(',');
      const nextIds = entries.map((item) => item.id).join(',');
      return prevIds === nextIds ? prev : entries;
    });
  }, []);

  useEffect(() => {
    if (deckScope !== 'library' || libraryMemes.length === 0) {
      return;
    }
    if (!selectedMeme || !libraryMemes.some((item) => item.id === selectedMeme.id)) {
      setSelectedMeme(libraryMemes[0]);
    }
  }, [deckScope, libraryMemes, selectedMeme]);

  const handleSelectMemeAlbum = useCallback((albumId, loadedEntries, albumTitle) => {
    setSelectedMemeAlbumId(albumId);
    if (albumTitle) {
      setSelectedMemeAlbumTitle(albumTitle);
    }
    if (Array.isArray(loadedEntries)) {
      setAlbumMemePhotos(loadedEntries);
      if (loadedEntries.length > 0) {
        setDeckScope('album');
        setSelectedMeme((prev) =>
          prev && loadedEntries.some((item) => item.id === prev.id) ? prev : loadedEntries[0]
        );
      }
    }
  }, []);

  async function handleSaveUploadsAsAlbum(albumTitle) {
    setSaveUploadsAlbumState({ status: 'saving', message: '', progressText: 'Preparing…' });
    let totalPlanned = 0;
    const completedIds = [];
    try {
      const { prepared, warnings } = await prepareMemeUploadsForLibrary(customMemes, {
        maxFiles: MAX_BATCH_FILES,
      });
      if (prepared.length === 0) {
        setSaveUploadsAlbumState({
          status: 'error',
          message: warnings[0] || 'No uploaded meme files available to save.',
          progressText: '',
        });
        return false;
      }

      const presignPayload = prepared.map(({ item, blob, mimeType, filename }) => ({
        filename,
        mimeType,
        sizeBytes: blob.size,
        capturedAt: new Date(item.createdAt || Date.now()).toISOString(),
      }));

      const { items } = await api.photos.presignBatch(presignPayload);
      totalPlanned = items.length;
      for (let i = 0; i < items.length; i += 1) {
        if (isMountedRef.current) {
          setSaveUploadsAlbumState({
            status: 'saving',
            message: '',
            progressText: `Uploading ${i + 1} of ${items.length}…`,
          });
        }
        const signed = items[i];
        const preparedEntry = prepared[i];
        await api.photos.uploadBinary(signed, preparedEntry.blob);
        const completed = await api.photos.complete(signed.photoId);
        if (completed?.photo?.id) {
          completedIds.push(completed.photo.id);
        }
      }

      if (isMountedRef.current) {
        setSaveUploadsAlbumState({
          status: 'saving',
          message: '',
          progressText: 'Creating album…',
        });
      }

      const albumRes = await api.albums.create({
        title: albumTitle,
        photoIds: completedIds,
      });
      const createdAlbum = albumRes?.album;

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);

      if (!isMountedRef.current) {
        return true;
      }

      if (createdAlbum?.id) {
        setCreatedAlbums((prev) => [
          createdAlbum,
          ...prev.filter((album) => album.id !== createdAlbum.id),
        ]);
        onAlbumCreated?.(createdAlbum);
      }

      const baseMsg = `Saved ${completedIds.length} ${completedIds.length === 1 ? 'meme' : 'memes'} to album "${albumTitle}".`;
      setSaveUploadsAlbumState({
        status: 'saved',
        message: warnings.length > 0 ? `${baseMsg} ${warnings.join(' ')}` : baseMsg,
        progressText: '',
      });
      return true;
    } catch (err) {
      if (isMountedRef.current) {
        const partialNote =
          completedIds.length > 0
            ? `Uploaded ${completedIds.length} of ${totalPlanned || completedIds.length} memes to Library before failing: `
            : '';
        setSaveUploadsAlbumState({
          status: 'error',
          message: `${partialNote}${err?.message || 'Unable to save meme set as album.'}`,
          progressText: '',
        });
      }
      return false;
    }
  }

  const isCaptureRenderStaleCheck = useCallback(
    (currentCaptured) => {
      if (!currentCaptured || (savedPhoto && !currentCaptured.isMemeChallenge)) {
        return false;
      }
      if (
        currentCaptured.renderedPresetId !== presetId ||
        currentCaptured.renderedIntensity !== intensity
      ) {
        return true;
      }
      if (currentCaptured.isMemeChallenge) {
        const resolvedLayout = resolveLayoutForShotCount(memeLayout, currentCaptured.shotCount || 1);
        return (
          currentCaptured.renderedLayout !== resolvedLayout ||
          currentCaptured.renderedFrameTheme !== memeFrameTheme ||
          currentCaptured.renderedShowCaptions !== showMemeCaptions
        );
      }
      return false;
    },
    [savedPhoto, presetId, intensity, memeLayout, memeFrameTheme, showMemeCaptions]
  );

  function captureFreshShotCanvas() {
    // Capture the full uncropped native video frame so meme-compositor crops once per output slot (zero double-crop)
    const shotCanvas = document.createElement('canvas');
    captureRawBoothFrame({
      video: videoRef.current,
      rawCanvas: shotCanvas,
      mirrored,
      targetAspectRatio: null,
    });
    return shotCanvas;
  }

  async function finalizeMemeCapture(shots, { triggerFlash = false } = {}) {
    const resolvedLayout = resolveLayoutForShotCount(memeLayout, shots.length);
    const composed = await composeMemeChallengeToBlob({
      shots,
      layout: resolvedLayout,
      frameTheme: memeFrameTheme,
      playersMode: memePlayersMode,
      presetId,
      intensity,
      showCaptions: showMemeCaptions,
      outputCanvas: canvasRef.current,
    });

    if (!isMountedRef.current) {
      return;
    }

    revokeActivePreviewUrl();
    revokeAuxiliaryMemeUrls();
    let previewUrl = 'blob:photobooth-meme-preview';
    if (typeof URL.createObjectURL === 'function') {
      previewUrl = URL.createObjectURL(composed.blob);
      activePreviewUrlRef.current = previewUrl;
    }

    let swatchPreviewUrl = null;
    if (shots[0]?.rawCanvas && typeof URL.createObjectURL === 'function') {
      try {
        const swatchCanvas = document.createElement('canvas');
        const rawSwatch = await renderFilteredCanvasToBlob({
          sourceCanvas: shots[0].rawCanvas,
          outputCanvas: swatchCanvas,
          presetId: 'original',
          intensity: 100,
        });
        if (isMountedRef.current && rawSwatch?.blob) {
          swatchPreviewUrl = URL.createObjectURL(rawSwatch.blob);
          rawSwatchUrlRef.current = swatchPreviewUrl;
        }
      } catch {
        swatchPreviewUrl = null;
      }
    }

    if (!isMountedRef.current) {
      return;
    }

    memeStripSessionRef.current = null;
    setMemeStripSession(null);
    setConfirmingStripCancel(false);
    setRetakingShotIndex(null);
    setCapturedMemeShots(shots);
    setMemeLayout(resolvedLayout);
    setMemeReviewSidebarTab('customize');
    setSavedPhoto(null);
    setSavedMemeSignature(null);
    setSavedAlbumIds([]);
    setConfirmingRetake(false);
    setSaveStatus('idle');
    setAlbumAssignStatus('idle');
    setExportBusy(null);
    setBoothNotice(
      composed.filterAppliedVia === 'unsupported'
        ? {
          tone: 'info',
          kind: 'capture',
          text: 'Live filter preview could not be applied to the exported file in this browser.',
        }
        : null
    );
    pauseActiveStreamForReview();
    if (triggerFlash) {
      triggerShutterFlash();
    }
    focusReviewOnCaptureRef.current = true;
    setCountdownAnnouncement(
      shots.length > 1
        ? `All ${shots.length} meme challenge shots captured. Ready to review or save.`
        : 'Meme challenge photo captured. Ready to review or save.'
    );
    setCaptured({
      blob: composed.blob,
      width: composed.width,
      height: composed.height,
      filename: composed.filename,
      mimeType: composed.mimeType,
      previewUrl,
      swatchPreviewUrl,
      isMemeChallenge: true,
      shotCount: shots.length,
      renderedPresetId: presetId,
      renderedIntensity: intensity,
      renderedLayout: resolvedLayout,
      renderedFrameTheme: memeFrameTheme,
      renderedShowCaptions: showMemeCaptions,
    });
    notifyUnsavedCapture(true);
  }

  async function performMemeSingleCapture() {
    if (isCapturingRef.current) {
      return;
    }
    isCapturingRef.current = true;
    setBoothNotice(null);
    setCountdownAnnouncement('');

    try {
      const activeShotMeme =
        retakingShotIndex !== null && capturedMemeShots?.[retakingShotIndex]?.meme
          ? capturedMemeShots[retakingShotIndex].meme
          : selectedMeme ?? activeMemeDeck[0] ?? SYSTEM_PHOTO_MEMES[0];

      const shotCanvas = captureFreshShotCanvas();
      const memeImage = await loadMemeImage(activeShotMeme);

      if (!isMountedRef.current) {
        return;
      }

      if (retakingShotIndex !== null && Array.isArray(capturedMemeShots)) {
        const updatedShots = capturedMemeShots.map((shot, idx) =>
          idx === retakingShotIndex ? { meme: activeShotMeme, memeImage, rawCanvas: shotCanvas } : shot
        );
        await finalizeMemeCapture(updatedShots, { triggerFlash: true });
        return;
      }

      await finalizeMemeCapture([{ meme: activeShotMeme, memeImage, rawCanvas: shotCanvas }], {
        triggerFlash: true,
      });
    } catch (err) {
      if (isMountedRef.current) {
        setBoothNotice({
          tone: 'error',
          kind: 'capture',
          text:
            err?.message ||
            'Unable to capture Meme Challenge photo. Wait a moment and try again.',
        });
      }
    } finally {
      isCapturingRef.current = false;
    }
  }

  function startCountdownSequence({ seconds, announcement, onComplete }) {
    if (seconds <= 0) {
      onComplete();
      return;
    }

    let remaining = seconds;
    setActiveCountdown(remaining);
    setCountdownAnnouncement(announcement);
    clearCountdownTimer();
    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdownTimer();
        setActiveCountdown(null);
        onComplete();
      } else {
        setActiveCountdown(remaining);
        if (remaining <= 3) {
          setCountdownAnnouncement(String(remaining));
        }
      }
    }, 1000);
  }

  async function captureMemeStripStep() {
    const activeSession = memeStripSessionRef.current;
    if (!activeSession || isCapturingRef.current) {
      return;
    }
    isCapturingRef.current = true;
    setBoothNotice(null);

    try {
      const currentMeme =
        activeSession.queue[activeSession.currentIndex] ??
        selectedMeme ??
        activeMemeDeck[0] ??
        SYSTEM_PHOTO_MEMES[0];
      const shotCanvas = captureFreshShotCanvas();
      const memeImage = await loadMemeImage(currentMeme);

      if (!isMountedRef.current || !memeStripSessionRef.current) {
        return;
      }

      triggerShutterFlash();
      const nextShots = [
        ...activeSession.capturedShots,
        { meme: currentMeme, memeImage, rawCanvas: shotCanvas },
      ];
      const totalShots = activeSession.queue.length;

      if (nextShots.length >= totalShots) {
        await finalizeMemeCapture(nextShots, { triggerFlash: false });
        return;
      }

      const nextIndex = activeSession.currentIndex + 1;
      const nextMeme = activeSession.queue[nextIndex] ?? currentMeme;
      const intermissionSession = {
        ...activeSession,
        capturedShots: nextShots,
        currentIndex: nextIndex,
        phase: 'intermission',
      };
      memeStripSessionRef.current = intermissionSession;
      setMemeStripSession(intermissionSession);
      setCountdownAnnouncement(
        `Shot ${nextShots.length} of ${totalShots} captured. Next meme: ${nextMeme.title}.`
      );

      clearMemeIntermissionTimer();
      memeIntermissionTimerRef.current = setTimeout(() => {
        memeIntermissionTimerRef.current = null;
        if (!isMountedRef.current || !memeStripSessionRef.current) {
          return;
        }
        const countdownSession = {
          ...memeStripSessionRef.current,
          phase: 'countdown',
        };
        memeStripSessionRef.current = countdownSession;
        setMemeStripSession(countdownSession);

        const nextSeconds = countdownSec > 0 ? countdownSec : 3;
        startCountdownSequence({
          seconds: nextSeconds,
          announcement: `Shot ${nextIndex + 1} of ${totalShots}: ${nextMeme.title}. Capturing in ${nextSeconds} seconds. Press Escape to cancel.`,
          onComplete: () => {
            void captureMemeStripStep();
          },
        });
      }, MEME_INTERMISSION_MS);
    } catch (err) {
      clearCountdownTimer();
      clearMemeIntermissionTimer();
      const capturedCount = activeSession.capturedShots.length;
      if (capturedCount > 0) {
        // Preserve already-captured shots on mid-strip meme load failure instead of wiping the strip
        const pausedSession = { ...activeSession, phase: 'paused' };
        memeStripSessionRef.current = pausedSession;
        if (isMountedRef.current) {
          setMemeStripSession(pausedSession);
          setActiveCountdown(null);
          setBoothNotice({
            tone: 'error',
            kind: 'capture',
            text: `${err?.message || 'Unable to load next reference meme.'} Tap Continue Strip to retry or Keep ${capturedCount} ${capturedCount === 1 ? 'Shot' : 'Shots'}.`,
          });
        }
      } else {
        memeStripSessionRef.current = null;
        if (isMountedRef.current) {
          setMemeStripSession(null);
          setActiveCountdown(null);
          setBoothNotice({
            tone: 'error',
            kind: 'capture',
            text:
              err?.message ||
              'Unable to capture Meme Challenge strip. Wait a moment and try again.',
          });
        }
      }
    } finally {
      isCapturingRef.current = false;
    }
  }

  function handleResumeStrip() {
    const activeSession = memeStripSessionRef.current;
    if (!activeSession) {
      return;
    }
    clearCountdownTimer();
    clearMemeIntermissionTimer();
    setConfirmingStripCancel(false);
    const nextIndex = activeSession.currentIndex;
    const totalShots = activeSession.queue.length;
    const nextMeme = activeSession.queue[nextIndex] ?? selectedMeme ?? SYSTEM_PHOTO_MEMES[0];
    const countdownSession = {
      ...activeSession,
      phase: 'countdown',
    };
    memeStripSessionRef.current = countdownSession;
    setMemeStripSession(countdownSession);

    const nextSeconds = countdownSec > 0 ? countdownSec : 3;
    startCountdownSequence({
      seconds: nextSeconds,
      announcement: `Shot ${nextIndex + 1} of ${totalShots}: ${nextMeme.title}. Capturing in ${nextSeconds} seconds. Press Escape to cancel.`,
      onComplete: () => {
        void captureMemeStripStep();
      },
    });
  }

  async function handleFinishPartialStrip() {
    const activeSession = memeStripSessionRef.current;
    if (!activeSession || activeSession.capturedShots.length === 0 || isCapturingRef.current) {
      return;
    }
    clearCountdownTimer();
    clearMemeIntermissionTimer();
    setConfirmingStripCancel(false);
    setActiveCountdown(null);
    isCapturingRef.current = true;
    try {
      await finalizeMemeCapture(activeSession.capturedShots, { triggerFlash: false });
    } catch (err) {
      if (isMountedRef.current) {
        setBoothNotice({
          tone: 'error',
          kind: 'capture',
          text: err?.message || 'Unable to assemble captured meme shots.',
        });
      }
    } finally {
      isCapturingRef.current = false;
    }
  }

  function handleStartSingleShotRetake(shotIndex) {
    if (isPersistBusy || !Array.isArray(capturedMemeShots)) {
      return;
    }
    if (shotIndex < 0 || shotIndex >= capturedMemeShots.length) {
      return;
    }
    setConfirmingRetake(false);
    setBoothNotice(null);
    setRetakingShotIndex(shotIndex);
    const resumedWarm = resumeWarmStreamForCapture();
    focusShutterOnReadyRef.current = true;
    isReviewingRef.current = false;
    if (resumedWarm) {
      setCameraStatus('ready');
    } else {
      setCameraStatus('loading');
      setCameraReconnectToken((prev) => prev + 1);
    }
    setCountdownAnnouncement(
      `Retaking shot ${shotIndex + 1} of ${capturedMemeShots.length}: ${capturedMemeShots[shotIndex]?.meme?.title || 'Meme'
      }.`
    );
  }

  function handleCancelSingleShotRetake() {
    clearCountdownTimer();
    clearMemeIntermissionTimer();
    setActiveCountdown(null);
    setRetakingShotIndex(null);
    pauseActiveStreamForReview();
    focusReviewOnCaptureRef.current = true;
    setCountdownAnnouncement('Returned to meme strip review.');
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

      setCapturedMemeShots(null);
      setRetakingShotIndex(null);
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
        isMemeChallenge: false,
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
    if (!isCaptureRenderStaleCheck(captured)) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        if (captured.isMemeChallenge && Array.isArray(capturedMemeShots) && capturedMemeShots.length > 0) {
          const resolvedLayout = resolveLayoutForShotCount(memeLayout, capturedMemeShots.length);
          const composed = await composeMemeChallengeToBlob({
            shots: capturedMemeShots,
            layout: resolvedLayout,
            frameTheme: memeFrameTheme,
            playersMode: memePlayersMode,
            presetId,
            intensity,
            showCaptions: showMemeCaptions,
            mimeType: captured.mimeType,
            filename: captured.filename,
            outputCanvas: canvasRef.current,
          });
          if (cancelled || !isMountedRef.current) {
            return;
          }
          revokeActivePreviewUrl();
          let previewUrl = captured.previewUrl;
          if (typeof URL.createObjectURL === 'function') {
            previewUrl = URL.createObjectURL(composed.blob);
            activePreviewUrlRef.current = previewUrl;
          }
          setCaptured((prev) =>
            prev
              ? {
                ...prev,
                blob: composed.blob,
                width: composed.width,
                height: composed.height,
                filename: composed.filename,
                mimeType: composed.mimeType,
                previewUrl,
                renderedPresetId: presetId,
                renderedIntensity: intensity,
                renderedLayout: resolvedLayout,
                renderedFrameTheme: memeFrameTheme,
                renderedShowCaptions: showMemeCaptions,
              }
              : prev
          );
          return;
        }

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
  }, [
    captured,
    capturedMemeShots,
    isCaptureRenderStaleCheck,
    presetId,
    intensity,
    memeLayout,
    memeFrameTheme,
    showMemeCaptions,
    memePlayersMode,
  ]);

  useEffect(() => {
    if (
      !isComparingOriginal ||
      !isReviewing ||
      !captured?.isMemeChallenge ||
      !Array.isArray(capturedMemeShots) ||
      capturedMemeShots.length === 0 ||
      presetId === 'original'
    ) {
      return undefined;
    }

    const resolvedLayout = resolveLayoutForShotCount(memeLayout, capturedMemeShots.length);
    const cacheKey = `${resolvedLayout}|${memeFrameTheme}|${showMemeCaptions ? 1 : 0}|${memePlayersMode}|${capturedMemeShots.length}`;
    if (unfilteredMemePreviewRef.current.key === cacheKey && unfilteredMemePreviewRef.current.url) {
      setUnfilteredMemePreviewUrl(unfilteredMemePreviewRef.current.url);
      return undefined;
    }

    let cancelled = false;
    void (async () => {
      try {
        const scratchCanvas = document.createElement('canvas');
        const composed = await composeMemeChallengeToBlob({
          shots: capturedMemeShots,
          layout: resolvedLayout,
          frameTheme: memeFrameTheme,
          playersMode: memePlayersMode,
          presetId: 'original',
          intensity: 0,
          showCaptions: showMemeCaptions,
          mimeType: captured.mimeType,
          filename: captured.filename,
          outputCanvas: scratchCanvas,
        });
        if (cancelled || !isMountedRef.current) {
          return;
        }
        if (unfilteredMemePreviewRef.current.url && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(unfilteredMemePreviewRef.current.url);
        }
        const nextUrl =
          typeof URL.createObjectURL === 'function'
            ? URL.createObjectURL(composed.blob)
            : 'blob:photobooth-meme-unfiltered-preview';
        unfilteredMemePreviewRef.current = { key: cacheKey, url: nextUrl };
        setUnfilteredMemePreviewUrl(nextUrl);
      } catch {
        // Keep current filtered composite preview if unfiltered compare render fails.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isComparingOriginal,
    isReviewing,
    captured?.isMemeChallenge,
    captured?.mimeType,
    captured?.filename,
    capturedMemeShots,
    presetId,
    memeLayout,
    memeFrameTheme,
    showMemeCaptions,
    memePlayersMode,
  ]);

  async function resolveFreshCaptureForExport() {
    if (!captured) {
      return null;
    }
    if (!isCaptureRenderStaleCheck(captured)) {
      return captured;
    }

    if (captured.isMemeChallenge && Array.isArray(capturedMemeShots) && capturedMemeShots.length > 0) {
      const resolvedLayout = resolveLayoutForShotCount(memeLayout, capturedMemeShots.length);
      const composed = await composeMemeChallengeToBlob({
        shots: capturedMemeShots,
        layout: resolvedLayout,
        frameTheme: memeFrameTheme,
        playersMode: memePlayersMode,
        presetId,
        intensity,
        showCaptions: showMemeCaptions,
        mimeType: captured.mimeType,
        filename: captured.filename,
        outputCanvas: canvasRef.current,
      });
      revokeActivePreviewUrl();
      let previewUrl = captured.previewUrl;
      if (typeof URL.createObjectURL === 'function') {
        previewUrl = URL.createObjectURL(composed.blob);
        activePreviewUrlRef.current = previewUrl;
      }
      const updated = {
        ...captured,
        blob: composed.blob,
        width: composed.width,
        height: composed.height,
        filename: composed.filename,
        mimeType: composed.mimeType,
        previewUrl,
        renderedPresetId: presetId,
        renderedIntensity: intensity,
        renderedLayout: resolvedLayout,
        renderedFrameTheme: memeFrameTheme,
        renderedShowCaptions: showMemeCaptions,
      };
      if (isMountedRef.current) {
        setCaptured(updated);
      }
      return updated;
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
    if (
      cameraStatus !== 'ready' ||
      activeCountdown !== null ||
      isStripRunning ||
      isCapturingRef.current
    ) {
      return;
    }

    setBoothNotice(null);
    setCountdownAnnouncement('');

    const committedSpinTarget = isMemeMode
      ? clearRouletteSpinTimer({ commitTarget: true })
      : null;

    if (isMemeMode && memeShotCount > 1 && retakingShotIndex === null) {
      const effectiveSelected = committedSpinTarget ?? selectedMeme;
      const queue = buildMemeChallengeQueue({
        pool: activeMemeDeck,
        shotCount: memeShotCount,
        stripMode: memeStripMode,
        selectedMeme: effectiveSelected,
      });
      if (queue.length === 0) {
        setBoothNotice({
          tone: 'error',
          kind: 'capture',
          text: 'Add or select at least one meme photo in your deck before starting a strip.',
        });
        return;
      }
      const session = {
        queue,
        capturedShots: [],
        currentIndex: 0,
        phase: 'countdown',
      };
      memeStripSessionRef.current = session;
      setMemeStripSession(session);
      const effectiveSeconds = countdownSec > 0 ? countdownSec : 3;
      startCountdownSequence({
        seconds: effectiveSeconds,
        announcement: `Shot 1 of ${queue.length}: ${queue[0].title}. Capturing in ${effectiveSeconds} seconds. Press Escape to cancel.`,
        onComplete: () => {
          void captureMemeStripStep();
        },
      });
      return;
    }

    if (isMemeMode && retakingShotIndex === null && !selectedMeme && activeMemeDeck.length === 0) {
      setBoothNotice({
        tone: 'error',
        kind: 'capture',
        text: 'Pick or upload at least one meme photo before capturing.',
      });
      return;
    }

    const runSingleCapture = isMemeMode ? performMemeSingleCapture : performCapture;
    if (countdownSec <= 0) {
      void runSingleCapture();
      return;
    }

    startCountdownSequence({
      seconds: countdownSec,
      announcement: `Capturing in ${countdownSec} ${countdownSec === 1 ? 'second' : 'seconds'}. Press Escape to cancel.`,
      onComplete: () => {
        void runSingleCapture();
      },
    });
  }

  const handleCaptureClickRef = useRef(handleCaptureClick);
  handleCaptureClickRef.current = handleCaptureClick;

  useEffect(() => {
    if (cameraStatus !== 'ready' || isReviewing || isCountdownActive || isStripRunning) {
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
      if (isSessionSetupOpen) {
        return;
      }
      event.preventDefault();
      handleCaptureClickRef.current?.();
    }

    window.addEventListener('keydown', handleSpaceCapture);
    return () => {
      window.removeEventListener('keydown', handleSpaceCapture);
    };
  }, [cameraStatus, isReviewing, isCountdownActive, isStripRunning, isSessionSetupOpen]);

  function resetCaptureAndResumeCamera() {
    clearCountdownTimer();
    clearMemeIntermissionTimer();
    clearShutterFlashTimer();
    setIsShutterFlashing(false);
    revokeActivePreviewUrl();
    revokeAuxiliaryMemeUrls();
    memeStripSessionRef.current = null;
    setMemeStripSession(null);
    setConfirmingStripCancel(false);
    setCapturedMemeShots(null);
    setRetakingShotIndex(null);
    const resumedWarm = resumeWarmStreamForCapture();
    focusShutterOnReadyRef.current = true;
    isReviewingRef.current = false;
    setCaptured(null);
    setSavedPhoto(null);
    setSavedMemeSignature(null);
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
    if (!isCaptureRenderStaleCheck(captured)) {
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
      const fresh = !isCaptureRenderStaleCheck(captured)
        ? captured
        : await resolveFreshCaptureForExport();
      if (!fresh) {
        return;
      }
      const result = await sharePhotoBlob({
        blob: fresh.blob,
        filename: fresh.filename,
        title: fresh.isMemeChallenge
          ? 'PhotoStudio Meme Challenge'
          : 'PhotoStudio Photo Booth Capture',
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

  async function persistCaptureToVault({ forceNewCopy = false } = {}) {
    if (!captured) {
      return null;
    }
    if (savedPhoto && !forceNewCopy) {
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
      if (fresh.isMemeChallenge) {
        setSavedMemeSignature(
          `${resolveLayoutForShotCount(memeLayout, fresh.shotCount || 1)}|${memeFrameTheme}|${showMemeCaptions ? 1 : 0}|${presetId}|${intensity}`
        );
      }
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
    await persistCaptureToVault({ forceNewCopy: Boolean(hasUnsavedMemeEditsAfterSave) });
  }

  async function handleEditInStudio() {
    if (!captured || typeof onOpenInEditor !== 'function' || isPersistBusy) {
      return;
    }
    if (savedPhoto && !hasUnsavedMemeEditsAfterSave) {
      onOpenInEditor(savedPhoto);
      return;
    }

    setEditorLaunchPending(true);
    try {
      const persisted = await persistCaptureToVault({
        forceNewCopy: Boolean(hasUnsavedMemeEditsAfterSave),
      });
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
      (!hasUnsavedMemeEditsAfterSave && savedAlbumIds.includes(selectedAlbumId)) ||
      albumAssignInFlightRef.current
    ) {
      return;
    }

    // If user tweaked layout/frame/filter after saving, save the updated copy first so the album gets the latest version
    if (hasUnsavedMemeEditsAfterSave) {
      await persistCaptureToVault({ forceNewCopy: true });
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
              text: `Created "${createdAlbum.title}", but could not add photo: ${assignErr?.message || 'Please try Add to Album.'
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
  const isFilterRenderStale = isCaptureRenderStaleCheck(captured);
  const captureSpecsLabel = captured
    ? `${captured.width} × ${captured.height} · ${isFilterRenderStale ? 'Updating…' : formatBytes(captured.blob.size)
    } · ${capturePresetSpec}`
    : '';
  const swatchPreviewIntensity = intensity > 0 ? intensity : 100;
  const stageStatusPill =
    memeStripSession?.phase === 'paused'
      ? `Paused · Shot ${memeStripSession.currentIndex + 1}/${memeStripSession.queue.length}`
      : memeStripSession?.phase === 'intermission'
        ? `Next: Shot ${memeStripSession.currentIndex + 1}/${memeStripSession.queue.length}`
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

  const deckScopeLabel =
    deckScope === 'uploads'
      ? 'Uploads'
      : deckScope === 'library'
        ? 'Library'
        : deckScope === 'custom'
          ? 'My Mix'
          : deckScope === 'album'
            ? selectedMemeAlbumTitle
              ? `Album: ${selectedMemeAlbumTitle}`
              : 'Album'
            : 'Built-in';

  const activeReferenceMeme =
    retakingShotIndex !== null && capturedMemeShots?.[retakingShotIndex]?.meme
      ? capturedMemeShots[retakingShotIndex].meme
      : memeStripSession?.queue?.[memeStripSession.currentIndex] ??
      selectedMeme ??
      activeMemeDeck[0] ??
      null;

  const showMemeSplitStage = isMemeMode && !isReviewing && cameraStatus !== 'error';
  const showDuoOverlayGuide =
    showMemeSplitStage && memePlayersMode === 'duo' && showDuoGuide && cameraStatus === 'ready';
  const sessionSetupSummary = `${memePlayersMode === 'duo' ? 'Duo' : 'Solo'} · ${memeShotCount === 1 ? '1 Shot' : `${memeShotCount}-Strip`
    }${memeShotCount > 1 ? ` · ${memeStripMode === 'roulette' ? 'Roulette' : 'Same'}` : ''}`;

  const shutterAriaLabel = isCountdownActive
    ? `Capturing in ${activeCountdown}...`
    : isStripRunning
      ? memeStripSession?.phase === 'paused'
        ? 'Strip paused'
        : 'Preparing next shot...'
      : isMemeMode
        ? retakingShotIndex !== null
          ? `Capture Retake Shot #${retakingShotIndex + 1}`
          : memeShotCount > 1
            ? `Start ${memeShotCount}-Shot Strip`
            : 'Capture Meme Shot'
        : 'Capture Photo';

  const shutterCaptionText = isCountdownActive
    ? `Capturing in ${activeCountdown}s`
    : isStripRunning
      ? memeStripSession?.phase === 'paused'
        ? 'Paused'
        : 'Next pose…'
      : isMemeMode
        ? retakingShotIndex !== null
          ? `Retake #${retakingShotIndex + 1}`
          : memeShotCount > 1
            ? `Start ${memeShotCount}-Strip`
            : 'Capture'
        : 'Capture';

  const mobileShutterCaptionText =
    !isCountdownActive && !isStripRunning && isMemeMode && retakingShotIndex === null && memeShotCount > 1
      ? `${memeShotCount}-Strip`
      : shutterCaptionText;

  const showMemePickerInSidebar = isMemeMode && !isReviewing && memeSidebarTab === 'challenge';
  const showMemeReviewTabsInSidebar = Boolean(
    isReviewing && captured?.isMemeChallenge && Array.isArray(capturedMemeShots)
  );
  const showMemeReviewCustomizeInSidebar =
    showMemeReviewTabsInSidebar && memeReviewSidebarTab === 'customize';
  const showClassicSavedFilterSummary = Boolean(savedPhoto && !captured?.isMemeChallenge);
  const isCaptureHudActive = Boolean(
    !isReviewing &&
    (isCountdownActive ||
      memeStripSession?.phase === 'intermission' ||
      memeStripSession?.phase === 'paused')
  );

  function handleCycleMobileTimer() {
    if (areCameraControlsLocked) {
      return;
    }
    const allowed = BOOTH_COUNTDOWN_SECONDS.filter(
      (sec) => !(isMemeMode && memeShotCount > 1 && retakingShotIndex === null && sec === 0)
    );
    if (allowed.length === 0) {
      return;
    }
    const currentIdx = allowed.indexOf(countdownSec);
    const nextSec = allowed[(currentIdx + 1) % allowed.length];
    setCountdownSec(nextSec);
  }

  const viewfinderElement = (
    <div
      ref={viewfinderRef}
      className={`relative w-full overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#1E1E20] ${!isReviewing && cameraStatus === 'error'
        ? 'min-h-[340px]'
        : isReviewing && captured?.isMemeChallenge
          ? 'flex min-h-[280px] max-h-[64dvh] items-center justify-center p-3'
          : showMemeSplitStage
            ? 'aspect-[3/4] min-h-[300px] max-h-[54dvh] sm:aspect-[4/3] sm:min-h-[240px] sm:max-h-[48dvh] lg:max-h-[calc(100dvh-350px)]'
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
        className={`h-full w-full object-cover object-center ${isReviewing || cameraStatus !== 'ready' ? 'hidden' : 'block'
          }`}
      />

      <canvas ref={rawCanvasRef} className="hidden" aria-hidden="true" />
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      {isReviewing && captured ? (
        <img
          src={
            captured.isMemeChallenge && isComparingOriginal && unfilteredMemePreviewUrl
              ? unfilteredMemePreviewUrl
              : captured.previewUrl
          }
          alt={
            captured.isMemeChallenge
              ? 'Meme Challenge capture preview'
              : 'Photo Booth capture preview'
          }
          style={{ filter: captured.isMemeChallenge ? 'none' : displayedCssFilter }}
          className={
            captured.isMemeChallenge
              ? 'max-h-[58dvh] w-full rounded-[16px] bg-[#1E1E20] object-contain object-center'
              : 'h-full w-full bg-[#1E1E20] object-cover object-center'
          }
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
            className="relative mt-4 flex max-w-md flex-col items-center gap-3 rounded-[20px] border border-[#C43670] bg-[#FBF4EB] px-6 pt-10 pb-5 text-center"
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

      {showDuoOverlayGuide ? (
        <div
          aria-hidden="true"
          data-duo-framing-guide="true"
          className="pointer-events-none absolute inset-0 z-10"
        >
          <div className="absolute inset-y-4 left-1/2 w-0 -translate-x-1/2 border-l-2 border-dashed border-[#F3CC97]/90" />
          <span className="absolute bottom-3 left-3 rounded-full border-2 border-[#C43670] bg-[#FBD9E5]/95 px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
            P1
          </span>
          <span className="absolute right-3 bottom-3 rounded-full border-2 border-[#C43670] bg-[#F3CC97]/95 px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
            P2
          </span>
        </div>
      ) : null}

      {showFiltersPanel && !isCountdownActive && !isStripRunning && cameraStatus === 'ready' ? (
        <span
          data-active-filter-pill="true"
          className={`pointer-events-none absolute top-3 left-3 z-10 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D] ${showMemeSplitStage ? 'hidden sm:inline-flex' : 'inline-flex'
            }`}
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
        className={`pointer-events-none absolute inset-0 bg-[#FBF4EB] transition-opacity duration-150 ease-out motion-reduce:hidden ${isShutterFlashing ? 'opacity-85' : 'opacity-0'
          }`}
      />

      {isCountdownActive ? (
        <div
          aria-hidden="true"
          data-viewfinder-countdown-ring="true"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-3"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB]/90 text-3xl font-extrabold tracking-wider text-[#C43670] tabular-nums sm:h-20 sm:w-20 sm:text-4xl">
            {activeCountdown}
          </span>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-3 text-[#6B1B3D] lg:space-y-4">
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {countdownAnnouncement}
      </div>

      <h2 className="sr-only">Photo Booth</h2>

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Photo Booth mode"
          className="inline-flex items-center gap-1 rounded-[16px] border-2 border-[#C43670] bg-[#FBD9E5] p-1"
        >
          <button
            type="button"
            disabled={isBoothModeLocked}
            aria-pressed={!isMemeMode}
            onClick={() => handleSwitchBoothMode('classic')}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${!isMemeMode
              ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
              : 'border-transparent hover:bg-[#FBC2D6] disabled:hover:bg-transparent'
              }`}
          >
            <Camera className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Classic Booth</span>
          </button>
          <button
            type="button"
            disabled={isBoothModeLocked}
            aria-pressed={isMemeMode}
            onClick={() => handleSwitchBoothMode('meme')}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${isMemeMode
              ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
              : 'border-transparent hover:bg-[#FBC2D6] disabled:hover:bg-transparent'
              }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Meme Challenge</span>
          </button>
        </div>

        {showMemeSplitStage ? (
          <div ref={sessionSetupContainerRef} data-meme-session-bar="true" className="flex items-center">
            <button
              ref={sessionSetupTriggerRef}
              type="button"
              data-meme-setup-trigger="true"
              disabled={areMemeSetupControlsLocked}
              aria-expanded={isSessionSetupOpen}
              aria-controls="meme-session-setup-popover"
              aria-haspopup="dialog"
              onClick={() => setIsSessionSetupOpen((prev) => !prev)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-[16px] border-2 border-[#C43670] px-3 py-1.5 text-xs font-extrabold tabular-nums text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX} ${isSessionSetupOpen
                  ? 'bg-[#F3CC97]'
                  : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                }`}
            >
              <Settings2 className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span className="sr-only">Session setup: </span>
              <span>
                <span className="hidden sm:inline">Setup · </span>
                {sessionSetupSummary}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[#6B1B3D] transition-transform duration-150 motion-reduce:transition-none ${isSessionSetupOpen ? 'rotate-180' : ''
                  }`}
                aria-hidden="true"
              />
            </button>

            {isSessionSetupOpen ? (
              <div
                id="meme-session-setup-popover"
                data-meme-setup-popover="true"
                role="dialog"
                aria-labelledby={sessionSetupHeadingId}
                className="absolute inset-x-0 top-full z-30 mt-2 space-y-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-3.5 shadow-[0_4px_0_#C43670] sm:inset-x-auto sm:right-0 sm:w-[340px]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#C43670]/25 pb-2">
                  <h2 id={sessionSetupHeadingId} className="text-base font-extrabold text-[#6B1B3D]">
                    Session Setup
                  </h2>
                  <button
                    ref={sessionSetupCloseBtnRef}
                    type="button"
                    aria-label="Close session setup"
                    onClick={() => {
                      setIsSessionSetupOpen(false);
                      window.requestAnimationFrame(() => {
                        sessionSetupTriggerRef.current?.focus?.();
                      });
                    }}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[14px] border border-[#9B5672] bg-[#FBF4EB] text-[#6B1B3D] hover:border-[#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-[#6B1B3D]">Players</p>
                  <div
                    role="group"
                    aria-label="Player mode"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {[
                      { id: 'solo', label: 'Solo (1)', Icon: User },
                      { id: 'duo', label: 'Duo (2)', Icon: Users },
                    ].map(({ id, label, Icon }) => {
                      const active = memePlayersMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={areMemeSetupControlsLocked}
                          aria-pressed={active}
                          onClick={() => handleMemePlayersModeChange(id)}
                          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${active
                              ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                              : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                            }`}
                        >
                          <Icon className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {memePlayersMode === 'duo' ? (
                    <button
                      type="button"
                      disabled={areMemeSetupControlsLocked}
                      aria-pressed={showDuoGuide}
                      onClick={() => setShowDuoGuide((prev) => !prev)}
                      className={`inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] border-2 border-[#C43670] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${showDuoGuide
                          ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                          : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                        }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Columns2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                        <span>Duo P1 | P2 Guide</span>
                      </span>
                      <span className="font-extrabold">{showDuoGuide ? 'On' : 'Off'}</span>
                    </button>
                  ) : null}
                </div>

                <div className="space-y-1.5 border-t border-[#C43670]/25 pt-2.5">
                  <p className="text-xs font-extrabold text-[#6B1B3D]">Shots</p>
                  <div
                    role="group"
                    aria-label="Shot count"
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {MEME_CHALLENGE_SHOT_COUNTS.map((count) => {
                      const active = memeShotCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          disabled={areMemeSetupControlsLocked}
                          aria-pressed={active}
                          onClick={() => handleMemeShotCountChange(count)}
                          className={`inline-flex min-h-11 items-center justify-center rounded-[14px] border-2 border-[#C43670] px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#6B1B3D] ${PRESS_FX} ${active
                              ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                              : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                            }`}
                        >
                          {count === 1 ? '1 Shot' : `${count}-Strip`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {memeShotCount > 1 ? (
                  <div className="space-y-1.5 border-t border-[#C43670]/25 pt-2.5">
                    <p className="text-xs font-extrabold text-[#6B1B3D]">Strip Order</p>
                    <div
                      role="group"
                      aria-label="Multi-shot meme selection"
                      className="grid grid-cols-2 gap-1.5"
                    >
                      {MEME_CHALLENGE_STRIP_MODES.map((mode) => {
                        const active = memeStripMode === mode;
                        const label = mode === 'roulette' ? 'Meme Roulette' : 'Same Meme';
                        return (
                          <button
                            key={mode}
                            type="button"
                            disabled={areMemeSetupControlsLocked}
                            aria-pressed={active}
                            onClick={() => setMemeStripMode(mode)}
                            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${active
                                ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                                : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                              }`}
                          >
                            {mode === 'roulette' ? (
                              <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                            ) : (
                              <Layers className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                            )}
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs font-semibold text-[#6B1B3D]">
                      Roulette rolls a fresh meme each shot; Same Meme keeps one pose.
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div
        className={`grid grid-cols-1 gap-4 ${showFiltersPanel
          ? 'lg:grid-cols-[minmax(0,1fr)_344px] lg:items-start lg:gap-5'
          : 'mx-auto max-w-4xl'
          }`}
      >
        <div className="min-w-0 space-y-3 lg:space-y-4">
          {showMemeSplitStage ? (
            <div
              data-meme-split-stage="true"
              className="flex flex-col gap-2.5 sm:grid sm:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] sm:items-stretch sm:gap-3.5 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]"
            >
              <MemeReferenceStage
                meme={activeReferenceMeme}
                playersMode={memePlayersMode}
                shotCount={memeShotCount}
                deckScope={deckScope}
                deckScopeLabel={deckScopeLabel}
                deckCount={activeMemeDeck.length}
                isSpinning={isSpinningMeme}
                stripPhase={memeStripSession?.phase ?? null}
                stripCurrentIndex={memeStripSession?.currentIndex ?? 0}
                stripCapturedCount={memeStripSession?.capturedShots?.length ?? 0}
                retakingShotIndex={retakingShotIndex}
                controlsLocked={areMemeSetupControlsLocked}
                isDrawerOpen={isMobileDeckOpen}
                onRandomMeme={handleRandomMeme}
                onOpenUploadTab={(event) => {
                  setMemeSidebarTab('challenge');
                  setMemeBrowseTab('uploads');
                  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                    window.requestAnimationFrame(() => {
                      document.querySelector('[data-meme-upload-trigger="true"]')?.focus?.();
                    });
                  } else {
                    openMobileDeck(event?.currentTarget ?? null);
                  }
                }}
                onUseBuiltinDeck={() => handleDeckScopeChange('builtin')}
              />
              {viewfinderElement}
            </div>
          ) : (
            viewfinderElement
          )}

          <div data-booth-controls-deck="true" className="min-w-0 space-y-2.5 sm:space-y-3">
            {isReviewing && captured ? (
              <div className="space-y-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C43670]/25 pb-2.5 text-xs">
                  <span
                    data-capture-specs="true"
                    className="font-extrabold tabular-nums text-[#6B1B3D]"
                  >
                    {captureSpecsLabel}
                  </span>
                  {savedPhoto ? (
                    <span className="inline-flex items-center gap-1 font-bold text-[#6B1B3D]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                      <span>
                        {hasUnsavedMemeEditsAfterSave
                          ? 'Saved · changes ready to download or save copy'
                          : 'Saved to library'}
                      </span>
                    </span>
                  ) : (
                    <span className="font-semibold text-[#6B1B3D]">
                      {captured.isMemeChallenge
                        ? 'Save, export, or refine in the panel beside your strip'
                        : 'Adjust filters before saving'}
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
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[14px] px-3 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60"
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
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[14px] px-3 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60"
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

                        {hasUnsavedMemeEditsAfterSave ? (
                          <button
                            type="button"
                            disabled={isPersistBusy}
                            onClick={() => void handleSaveToVault()}
                            className={PRIMARY_BTN}
                          >
                            <Save className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {saveStatus === 'saving' && !editorLaunchPending
                                ? 'Saving...'
                                : 'Save New Copy'}
                            </span>
                          </button>
                        ) : null}

                        {typeof onOpenInEditor === 'function' ? (
                          <button
                            ref={reviewPrimaryBtnRef}
                            type="button"
                            onClick={() => void handleEditInStudio()}
                            className={hasUnsavedMemeEditsAfterSave ? SECONDARY_BTN : PRIMARY_BTN}
                          >
                            <Sliders className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {hasUnsavedMemeEditsAfterSave
                                ? editorLaunchPending
                                  ? 'Saving & Opening...'
                                  : 'Save Copy & Edit'
                                : 'Edit in Studio'}
                            </span>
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
                        ? secondaryBtn('bg-[#F3CC97] hover:bg-[#FBC2D6] disabled:hover:bg-[#F3CC97]')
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
                    className="space-y-3 rounded-[16px] bg-[#FBF4EB] p-3"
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
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[14px] bg-[#FBD9E5] text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:opacity-60"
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
                          className="min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 sm:text-xs"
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
                          className="min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 sm:text-xs"
                        />
                      </div>
                    </div>

                    {createAlbumError ? (
                      <p
                        role="alert"
                        className="flex items-center gap-1.5 rounded-[14px] bg-[#FBC2D6] px-3 py-2 text-xs font-semibold text-[#6B1B3D]"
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
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB] ${PRESS_FX}`}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={createAlbumStatus === 'creating'}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`}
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
                    className="flex flex-wrap items-center justify-between gap-2.5 border-t-2 border-[#C43670]/25 pt-3 text-xs font-semibold text-[#6B1B3D]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <AlertCircle
                        className="h-4 w-4 shrink-0 text-[#6B1B3D]"
                        aria-hidden="true"
                      />
                      <span>
                        {hasUnsavedMemeEditsAfterSave
                          ? 'Discard your unsaved layout, frame, or filter edits?'
                          : 'Discard this unsaved photo? It has not been saved to your library yet.'}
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
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                      >
                        Keep Photo
                      </button>
                      <button
                        type="button"
                        onClick={resetCaptureAndResumeCamera}
                        className={DESTRUCTIVE_BTN}
                      >
                        Discard &amp; Retake
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                {isCaptureHudActive ? (
                  <div
                    data-countdown-hud="true"
                    className={`space-y-2.5 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-3 sm:p-3.5 ${showMemeSplitStage ? 'sticky bottom-2 z-20 lg:static lg:z-auto' : ''
                      }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#6B1B3D]">
                      <span className="inline-flex items-center gap-2 tabular-nums">
                        {memeStripSession ? (
                          <span className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5">
                            Shot {memeStripSession.currentIndex + 1} of{' '}
                            {memeStripSession.queue.length}
                          </span>
                        ) : null}
                        <span>
                          {isCountdownActive
                            ? `Capturing in ${activeCountdown}s`
                            : memeStripSession?.phase === 'paused'
                              ? 'Strip paused · ready when you are'
                              : `Shot ${memeStripSession?.capturedShots?.length ?? 0} captured! Next: ${activeReferenceMeme?.title ?? 'meme'}…`}
                        </span>
                      </span>
                    </div>

                    {confirmingStripCancel && memeStripSession?.capturedShots?.length > 0 ? (
                      <div
                        role="alert"
                        data-strip-cancel-confirm="true"
                        className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#C43670]/25 pt-2.5 text-xs font-bold text-[#6B1B3D]"
                      >
                        <span>
                          Discard {memeStripSession.capturedShots.length} captured{' '}
                          {memeStripSession.capturedShots.length === 1 ? 'shot' : 'shots'}?
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            ref={resumeStripBtnRef}
                            type="button"
                            onClick={handleResumeStrip}
                            className={secondaryBtn('bg-[#F3CC97] hover:bg-[#F283AF]')}
                          >
                            <Play className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                            <span>Resume Strip</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleFinishPartialStrip()}
                            className={SECONDARY_BTN}
                          >
                            <Check className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                            <span>
                              Keep {memeStripSession.capturedShots.length}{' '}
                              {memeStripSession.capturedShots.length === 1 ? 'Shot' : 'Shots'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={abortStripOrCountdownNow}
                            className={DESTRUCTIVE_BTN}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Discard Strip</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                          {memeStripSession?.phase === 'paused' ? (
                            <>
                              <button
                                ref={continueStripBtnRef}
                                type="button"
                                onClick={handleResumeStrip}
                                className={PRIMARY_BTN}
                              >
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Continue Strip</span>
                              </button>
                              {memeStripSession.capturedShots.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => void handleFinishPartialStrip()}
                                  className={SECONDARY_BTN}
                                >
                                  <Check className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                                  <span>
                                    Keep {memeStripSession.capturedShots.length}{' '}
                                    {memeStripSession.capturedShots.length === 1 ? 'Shot' : 'Shots'}
                                  </span>
                                </button>
                              ) : null}
                            </>
                          ) : memeStripSession ? (
                            <>
                              <button
                                type="button"
                                onClick={handlePauseStrip}
                                className={SECONDARY_BTN}
                              >
                                <Pause className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                                <span>Pause</span>
                              </button>
                              {memeStripSession.phase === 'intermission' ? (
                                <button
                                  type="button"
                                  onClick={handleResumeStrip}
                                  className={secondaryBtn('bg-[#F3CC97] hover:bg-[#F283AF]')}
                                >
                                  <Play className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                                  <span>Next Now</span>
                                </button>
                              ) : null}
                            </>
                          ) : null}
                        </div>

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
                            className="hidden rounded-full border border-[#C43670]/40 bg-[#FBD9E5] px-1.5 py-0.5 text-xs font-extrabold text-[#6B1B3D] [@media(hover:hover)_and_(pointer:fine)]:inline"
                          >
                            Esc
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}

                {isMemeMode && retakingShotIndex !== null && !isCaptureHudActive ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D]">
                    <span className="tabular-nums">
                      Re-shooting Shot #{retakingShotIndex + 1}
                      {activeReferenceMeme?.title ? ` · ${activeReferenceMeme.title}` : ''}
                    </span>
                    <button
                      type="button"
                      disabled={isCountdownActive}
                      onClick={handleCancelSingleShotRetake}
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                    >
                      <X className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                      <span>Back to Strip</span>
                    </button>
                  </div>
                ) : null}

                <div
                  data-live-controls-bar="true"
                  className={`items-center rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] ${showMemeSplitStage
                      ? `grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-1.5 px-2 py-2 sm:gap-4 sm:p-3.5 ${isCaptureHudActive
                        ? 'hidden sm:grid'
                        : 'sticky bottom-2 z-20 lg:static lg:z-auto'
                      }`
                      : 'grid grid-cols-1 gap-2.5 p-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4 sm:p-3.5'
                    }`}
                >
                  <div
                    className={`flex min-w-0 items-center gap-1 sm:flex-wrap sm:gap-2 ${showMemeSplitStage ? 'justify-start' : 'flex-wrap justify-center sm:justify-start'
                      }`}
                  >
                    {showMemeSplitStage && retakingShotIndex === null ? (
                      <button
                        ref={mobileDeckTriggerRef}
                        type="button"
                        disabled={areMemeSetupControlsLocked}
                        aria-expanded={isMobileDeckOpen}
                        aria-controls="meme-deck-drawer"
                        onClick={() => {
                          if (isMobileDeckOpen) {
                            closeMobileDeck({ restoreFocus: true });
                          } else {
                            openMobileDeck(mobileDeckTriggerRef.current);
                          }
                        }}
                        className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-1.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB] sm:px-3 lg:hidden ${PRESS_FX}`}
                      >
                        <Images className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                        <span>Deck</span>
                      </button>
                    ) : null}

                    {showMemeSplitStage ? (
                      <button
                        type="button"
                        disabled={areCameraControlsLocked}
                        aria-pressed={mirrored}
                        aria-label={mirrored ? 'Disable camera mirror' : 'Enable camera mirror'}
                        title={mirrored ? 'Mirror: On' : 'Mirror: Off'}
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
                        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#C43670] text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:hidden ${PRESS_FX} ${mirrored ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
                          }`}
                      >
                        <FlipHorizontal className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                      </button>
                    ) : null}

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
                        className={showMemeSplitStage ? `${SECONDARY_BTN} hidden sm:inline-flex` : SECONDARY_BTN}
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
                      className={`${mirrored
                          ? secondaryBtn('bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]')
                          : SECONDARY_BTN
                        } ${showMemeSplitStage ? 'hidden sm:inline-flex' : ''}`}
                    >
                      <FlipHorizontal className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                      <span>{mirrored ? 'Mirror: On' : 'Mirror: Off'}</span>
                    </button>
                  </div>

                  <div className="flex flex-col items-center justify-center gap-0.5">
                    <button
                      ref={shutterBtnRef}
                      type="button"
                      disabled={cameraStatus !== 'ready' || isCountdownActive || isStripRunning}
                      aria-keyshortcuts="Space"
                      aria-label={shutterAriaLabel}
                      onClick={handleCaptureClick}
                      className={`group relative inline-flex items-center justify-center rounded-full border-[3px] border-[#C43670] bg-[#FBF4EB] p-1.5 shadow-[0_3px_0_#C43670] ${showMemeSplitStage ? 'h-16 w-16 sm:h-[72px] sm:w-[72px]' : 'h-[72px] w-[72px]'
                        } ${PRESS_FX}`}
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
                    <span
                      className="whitespace-nowrap text-xs font-extrabold text-[#6B1B3D]"
                      aria-hidden="true"
                    >
                      {isCountdownActive || isStripRunning ? (
                        shutterCaptionText
                      ) : (
                        <>
                          <span className="sm:hidden">{mobileShutterCaptionText}</span>
                          <span className="hidden sm:inline">{shutterCaptionText}</span>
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

                  <div
                    className={`flex min-w-0 items-center gap-1 sm:gap-1.5 ${showMemeSplitStage ? 'justify-end' : 'justify-center sm:justify-end'
                      }`}
                  >
                    {showMemeSplitStage ? (
                      <>
                        <button
                          type="button"
                          disabled={areCameraControlsLocked}
                          aria-label={`Countdown timer: ${countdownSec === 0 ? 'Off' : `${countdownSec}s`}. Tap to cycle`}
                          onClick={handleCycleMobileTimer}
                          className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[14px] border-2 border-[#C43670] px-1.5 py-2 text-xs font-bold tabular-nums text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:hidden ${PRESS_FX} ${countdownSec > 0 ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
                            }`}
                        >
                          <Timer className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                          <span>{countdownSec === 0 ? 'Off' : `${countdownSec}s`}</span>
                        </button>
                        {showCameraSwitchButton ? (
                          <button
                            type="button"
                            disabled={areCameraControlsLocked}
                            aria-label="Flip camera lens"
                            title="Flip camera lens"
                            onClick={handleSwitchCamera}
                            className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] sm:hidden ${PRESS_FX}`}
                          >
                            <SwitchCamera className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                          </button>
                        ) : null}
                      </>
                    ) : null}

                    <div
                      role="group"
                      aria-label="Countdown timer"
                      className={`flex-wrap items-center justify-center gap-1 rounded-[16px] bg-[#FBF4EB] p-1 ${showMemeSplitStage ? 'hidden sm:inline-flex' : 'inline-flex'
                        }`}
                    >
                      {BOOTH_COUNTDOWN_SECONDS.map((sec) => {
                        const isStripOffBlocked =
                          isMemeMode && memeShotCount > 1 && retakingShotIndex === null && sec === 0;
                        const isTimerDisabled = areCameraControlsLocked || isStripOffBlocked;
                        return (
                          <button
                            key={sec}
                            type="button"
                            disabled={isTimerDisabled}
                            title={
                              isStripOffBlocked
                                ? 'Timer is required for multi-shot strips'
                                : undefined
                            }
                            aria-pressed={countdownSec === sec}
                            onClick={() => {
                              if (isTimerDisabled) {
                                return;
                              }
                              setCountdownSec(sec);
                            }}
                            className={`min-h-11 min-w-11 rounded-[14px] border-2 px-3 py-2 text-xs font-bold tabular-nums text-[#6B1B3D] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none ${countdownSec === sec
                              ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                              : 'border-transparent hover:bg-[#FBD9E5] disabled:hover:bg-transparent'
                              }`}
                          >
                            {sec === 0 ? 'Off' : `${sec}s`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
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
                className={`flex items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] py-1.5 pr-1.5 pl-3.5 text-xs font-semibold text-[#6B1B3D] ${boothNotice.tone === 'error'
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
                <div className="flex shrink-0 items-center gap-1">
                  {typeof boothNotice.onUndo === 'function' ? (
                    <button
                      type="button"
                      onClick={() => boothNotice.onUndo()}
                      className={`inline-flex min-h-11 items-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                    >
                      <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{boothNotice.undoLabel || 'Undo'}</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => setBoothNotice(null)}
                    className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[14px] text-[#6B1B3D] transition-colors hover:bg-[#F283AF]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {showFiltersPanel ? (
          <>
            {isMemeMode && !isReviewing && isMobileDeckOpen ? (
              <div
                data-mobile-deck-backdrop="true"
                aria-hidden="true"
                onClick={() => closeMobileDeck({ restoreFocus: true })}
                className="fixed inset-0 z-40 bg-[#1E1E20]/50 lg:hidden"
              />
            ) : null}
            <aside
              ref={mobileDeckDrawerRef}
              id={isMemeMode && !isReviewing ? 'meme-deck-drawer' : undefined}
              role={isMemeMode && !isReviewing && isMobileDeckOpen ? 'dialog' : undefined}
              aria-modal={isMemeMode && !isReviewing && isMobileDeckOpen ? 'true' : undefined}
              aria-labelledby={isMemeMode && !isReviewing && isMobileDeckOpen ? mobileDeckHeadingId : undefined}
              data-mobile-sheet-open={isMemeMode && !isReviewing ? String(isMobileDeckOpen) : undefined}
              aria-label={
                isMemeMode && !isReviewing && isMobileDeckOpen
                  ? undefined
                  : showMemePickerInSidebar
                    ? 'Meme Deck & Filters'
                    : showMemeReviewTabsInSidebar
                      ? 'Meme Strip Inspector'
                      : 'Photo Booth filters'
              }
              className={`min-w-0 border-2 border-[#C43670] bg-[#FBD9E5] lg:self-start ${isMemeMode && !isReviewing
                  ? isMobileDeckOpen
                    ? 'fixed inset-x-0 bottom-0 z-50 max-h-[84dvh] overflow-y-auto rounded-t-[24px] pb-[max(1rem,env(safe-area-inset-bottom))] lg:static lg:z-auto lg:max-h-none lg:overflow-hidden lg:rounded-[24px] lg:pb-0'
                    : 'hidden overflow-hidden rounded-[24px] lg:block'
                  : 'overflow-hidden rounded-[24px]'
                }`}
            >
              {isMemeMode && !isReviewing && isMobileDeckOpen ? (
                <div className="sticky top-0 z-20 flex items-center justify-between border-b-2 border-[#C43670]/25 bg-[#FBD9E5] px-3.5 py-2 lg:hidden">
                  <h2 id={mobileDeckHeadingId} className="text-base font-extrabold text-[#6B1B3D]">
                    Meme Deck &amp; Filters
                  </h2>
                  <button
                    ref={mobileDeckCloseBtnRef}
                    type="button"
                    onClick={() => closeMobileDeck({ restoreFocus: true })}
                    className={SECONDARY_BTN}
                  >
                    <X className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                    <span>Done</span>
                  </button>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-2 border-b-2 border-[#C43670]/30 bg-[#FBD9E5] px-3.5 py-2.5">
                {isMemeMode && !isReviewing ? (
                  <div
                    role="tablist"
                    aria-label="Meme Challenge sidebar"
                    onKeyDown={(event) =>
                      handleTablistKeyDown(
                        event,
                        ['challenge', 'filters'],
                        memeSidebarTab,
                        setMemeSidebarTab
                      )
                    }
                    className="grid w-full grid-cols-2 gap-1.5 rounded-[16px] bg-[#FBF4EB] p-1"
                  >
                    <button
                      id={`${sidebarTabsBaseId}-tab-challenge`}
                      data-tab-id="challenge"
                      type="button"
                      role="tab"
                      aria-selected={memeSidebarTab === 'challenge'}
                      aria-controls={`${sidebarTabsBaseId}-panel`}
                      tabIndex={memeSidebarTab === 'challenge' ? 0 : -1}
                      onClick={() => setMemeSidebarTab('challenge')}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 px-2.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${memeSidebarTab === 'challenge'
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-transparent hover:bg-[#FBD9E5]'
                        }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Meme Deck</span>
                    </button>
                    <button
                      id={`${sidebarTabsBaseId}-tab-filters`}
                      data-tab-id="filters"
                      type="button"
                      role="tab"
                      aria-selected={memeSidebarTab === 'filters'}
                      aria-controls={`${sidebarTabsBaseId}-panel`}
                      tabIndex={memeSidebarTab === 'filters' ? 0 : -1}
                      onClick={() => setMemeSidebarTab('filters')}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 px-2.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${memeSidebarTab === 'filters'
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-transparent hover:bg-[#FBD9E5]'
                        }`}
                    >
                      <Sliders className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Filters</span>
                    </button>
                  </div>
                ) : showMemeReviewTabsInSidebar ? (
                  <div
                    role="tablist"
                    aria-label="Meme review inspector"
                    onKeyDown={(event) =>
                      handleTablistKeyDown(
                        event,
                        ['customize', 'filters'],
                        memeReviewSidebarTab,
                        setMemeReviewSidebarTab
                      )
                    }
                    className="grid w-full grid-cols-2 gap-1.5 rounded-[16px] bg-[#FBF4EB] p-1"
                  >
                    <button
                      id={`${sidebarTabsBaseId}-tab-customize`}
                      data-tab-id="customize"
                      type="button"
                      role="tab"
                      aria-selected={memeReviewSidebarTab === 'customize'}
                      aria-controls={`${sidebarTabsBaseId}-panel`}
                      tabIndex={memeReviewSidebarTab === 'customize' ? 0 : -1}
                      onClick={() => setMemeReviewSidebarTab('customize')}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 px-2.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${memeReviewSidebarTab === 'customize'
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-transparent hover:bg-[#FBD9E5]'
                        }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Frame &amp; Layout</span>
                    </button>
                    <button
                      id={`${sidebarTabsBaseId}-tab-filters`}
                      data-tab-id="filters"
                      type="button"
                      role="tab"
                      aria-selected={memeReviewSidebarTab === 'filters'}
                      aria-controls={`${sidebarTabsBaseId}-panel`}
                      tabIndex={memeReviewSidebarTab === 'filters' ? 0 : -1}
                      onClick={() => setMemeReviewSidebarTab('filters')}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 px-2.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${memeReviewSidebarTab === 'filters'
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-transparent hover:bg-[#FBD9E5]'
                        }`}
                    >
                      <Sliders className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Filters</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 py-0.5">
                    {showClassicSavedFilterSummary ? (
                      <CheckCircle2 className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                    ) : (
                      <Sliders className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                    )}
                    <h2 className="text-base font-extrabold tracking-wide text-[#6B1B3D]">
                      {showClassicSavedFilterSummary
                        ? 'Saved Filter'
                        : isReviewing
                          ? 'Adjust Filter'
                          : 'Live Filters'}
                    </h2>
                  </div>
                )}
              </div>

              {showMemePickerInSidebar ? (
                <div
                  id={`${sidebarTabsBaseId}-panel`}
                  role="tabpanel"
                  aria-labelledby={`${sidebarTabsBaseId}-tab-challenge`}
                >
                  <MemePickerPanel
                    playersMode={memePlayersMode}
                    shotCount={memeShotCount}
                    stripMode={memeStripMode}
                    deckScope={deckScope}
                    browseTab={memeBrowseTab}
                    onBrowseTabChange={handleBrowseTabChange}
                    onActivateDeckScope={handleDeckScopeChange}
                    activeDeck={activeMemeDeck}
                    chosenMemeIds={chosenMemeIds}
                    onToggleChosenMeme={handleToggleChosenMeme}
                    onClearChosenMix={handleClearChosenMix}
                    selectedPackId={selectedMemePackId}
                    onSelectedPackIdChange={handleSelectedMemePackChange}
                    systemMemes={systemMemes}
                    selectedMeme={selectedMeme}
                    onSelectMeme={handleSelectMeme}
                    customMemes={customMemes}
                    onAddCustomMemes={handleAddCustomMemes}
                    onRemoveCustomMeme={handleRemoveCustomMeme}
                    onClearCustomMemes={handleClearCustomMemes}
                    albums={availableAlbums}
                    selectedMemeAlbumId={selectedMemeAlbumId}
                    onSelectMemeAlbum={handleSelectMemeAlbum}
                    albumMemes={albumMemePhotos}
                    onLibraryMemesLoaded={handleLibraryMemesLoaded}
                    libraryMemes={libraryMemes}
                    onSaveUploadsAsAlbum={handleSaveUploadsAsAlbum}
                    saveUploadsAlbumState={saveUploadsAlbumState}
                    controlsLocked={areMemeSetupControlsLocked}
                  />
                </div>
              ) : showMemeReviewCustomizeInSidebar ? (
                <div
                  id={`${sidebarTabsBaseId}-panel`}
                  role="tabpanel"
                  aria-labelledby={`${sidebarTabsBaseId}-tab-customize`}
                  className="p-3.5"
                >
                  <MemeReviewControls
                    shots={capturedMemeShots}
                    layout={resolveLayoutForShotCount(memeLayout, capturedMemeShots.length)}
                    onLayoutChange={setMemeLayout}
                    frameTheme={memeFrameTheme}
                    onFrameThemeChange={setMemeFrameTheme}
                    showCaptions={showMemeCaptions}
                    onShowCaptionsChange={setShowMemeCaptions}
                    onRetakeShot={handleStartSingleShotRetake}
                    disabled={isPersistBusy}
                  />
                </div>
              ) : showClassicSavedFilterSummary ? (
                <div data-saved-filter-summary="true" className="space-y-3 p-4">
                  <div className="flex items-center gap-3">
                    <span className="block h-12 w-16 shrink-0 overflow-hidden rounded-[16px] border-2 border-[#C43670] bg-[#1E1E20]">
                      <FilterSwatchPreview
                        presetId={presetId}
                        intensity={intensity}
                        previewUrl={captured?.swatchPreviewUrl ?? captured?.previewUrl ?? null}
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
                <div
                  id={
                    (isMemeMode && !isReviewing) || showMemeReviewTabsInSidebar
                      ? `${sidebarTabsBaseId}-panel`
                      : undefined
                  }
                  role={
                    (isMemeMode && !isReviewing) || showMemeReviewTabsInSidebar
                      ? 'tabpanel'
                      : undefined
                  }
                  aria-labelledby={
                    (isMemeMode && !isReviewing) || showMemeReviewTabsInSidebar
                      ? `${sidebarTabsBaseId}-tab-filters`
                      : undefined
                  }
                  className="space-y-3 p-3.5"
                >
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
                          className={`inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full border-2 border-[#C43670] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${isActiveGroup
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
                        className={`${activeMobileFilterGroupId === group.id ? 'block' : 'hidden'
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
                                className={`flex min-h-11 min-w-[88px] flex-col overflow-hidden rounded-[16px] border-2 border-[#C43670] text-left text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${isSelected
                                  ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                                  : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                                  }`}
                              >
                                <span className="relative block h-11 w-full border-b-2 border-[#C43670]/40 bg-[#1E1E20]">
                                  <FilterSwatchPreview
                                    presetId={preset.id}
                                    intensity={isSelected ? intensity : swatchPreviewIntensity}
                                    previewUrl={captured?.swatchPreviewUrl ?? captured?.previewUrl ?? null}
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
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[14px] px-2 text-xs font-extrabold text-[#6B1B3D] underline decoration-2 underline-offset-2 transition-colors hover:bg-[#FBC2D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:opacity-60"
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
                      className={`w-full touch-none justify-center select-none ${isComparingOriginal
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
          </>
        ) : null}
      </div>
    </div>
  );
}
