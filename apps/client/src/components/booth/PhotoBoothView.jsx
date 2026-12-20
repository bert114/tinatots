import {
  BOOTH_FILTER_PRESETS,
  MAX_BATCH_FILES,
  MEME_CHALLENGE_SHOT_COUNTS,
  MEME_CHALLENGE_STRIP_MODES,
} from '@photostudio/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  FolderPlus,
  HelpCircle,
  Images,
  Layers,
  Maximize2,
  Pause,
  PenLine,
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
import {
  formatQuickStartLabel,
  loadBoothSessionDraft,
  loadBoothSetupPreferences,
  saveBoothSessionDraft,
  saveBoothSetupPreferences,
} from '../../lib/booth-setup-storage';
import { useBoothAccessory } from '../../lib/use-booth-accessory';
import { triggerBlobDownload } from '../../lib/download';
import { isDevelopmentBuild } from '../../lib/environment';
import { formatBytes } from '../../lib/format';
import { changeSurface } from '../../lib/surface-motion';
import {
  composeMemeChallengeToBlob,
  getDefaultLayoutForShotCount,
  MEME_FRAME_THEME_CONFIGS,
  MEME_LAYOUT_LABELS,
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
  createLibraryMemeEntry,
  getDefaultSystemMemes,
  getMemePacksForPlayers,
  handleTablistKeyDown,
  loadMemeImage,
  loadSystemMemeManifest,
  pickRandomMeme,
  prepareMemeUploadsForLibrary,
  resolveActiveMemeDeck,
  SYSTEM_PHOTO_MEMES,
} from '../../lib/meme-presets';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';
import { sharePhotoBlob } from '../../lib/web-share';
import { BoothFullscreenCaptureStage } from './BoothFullscreenCaptureStage';
import { BoothHelpDialog } from './BoothHelpDialog';
import { BoothPropOptions } from './BoothPropOptions';
import { BoothSetupWizard } from './BoothSetupWizard';
import { MemePickerPanel } from './MemePickerPanel';
import {
  MemeRetakeShotsPanel,
  MemeReviewControls,
  MemeReviewPanelActions,
} from './MemeReviewControls';
import { TogetherHostLobby } from './TogetherHostLobby';

const SHUTTER_FLASH_MS = 150;
const POST_CAPTURE_RENDER_DEBOUNCE_MS = 100;
export const ROULETTE_SPIN_DELAYS_MS = [
  65, 70, 75, 85, 95, 105, 120, 135, 150, 170, 190, 215, 245, 280,
];
export const ROULETTE_SPIN_TOTAL_MS = ROULETTE_SPIN_DELAYS_MS.reduce(
  (total, delay) => total + delay,
  0
);
const SHUFFLE_SETTLE_MS = 280;

function shuffleArrayCopy(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildShuffleMixReel(pool, startingMeme, targetMeme, stepCount) {
  const validPool = Array.isArray(pool) ? pool.filter(Boolean) : [];
  if (validPool.length === 0 || stepCount <= 0) {
    return [];
  }

  let bag = [];
  const drawNext = (excludedIds) => {
    const refillBag = () => {
      bag = shuffleArrayCopy(validPool);
    };
    if (bag.length === 0) {
      refillBag();
    }
    let idx = bag.findIndex((item) => !excludedIds.has(item.id));
    if (idx === -1) {
      refillBag();
      idx = bag.findIndex((item) => !excludedIds.has(item.id));
    }
    if (idx !== -1) {
      const [picked] = bag.splice(idx, 1);
      return picked;
    }
    const fallback = validPool.find((item) => !excludedIds.has(item.id));
    return fallback ?? validPool[0];
  };

  const reel = [];
  let prev = startingMeme ?? null;

  for (let i = 0; i < stepCount; i += 1) {
    const isFinalPreview = i === stepCount - 1;
    const excluded = new Set();
    if (prev?.id) {
      excluded.add(prev.id);
    }
    if (isFinalPreview && targetMeme?.id) {
      excluded.add(targetMeme.id);
    }

    let current = drawNext(excluded);
    if (isFinalPreview && targetMeme?.id && current?.id === targetMeme.id && validPool.length >= 2) {
      current = validPool.find((item) => item.id !== targetMeme.id) ?? current;
    }

    const underlay =
      validPool.find((item) => item.id !== current?.id && item.id !== prev?.id) ??
      prev ??
      targetMeme ??
      current;

    reel.push({ current, previous: prev, underlay });
    prev = current;
  }

  return reel;
}

function preloadShuffleReelImages(reel, targetMeme) {
  if (typeof window === 'undefined' || typeof window.Image !== 'function') {
    return;
  }
  const seenUrls = new Set();
  const enqueue = (item) => {
    if (!item?.imageUrl || seenUrls.has(item.imageUrl)) {
      return;
    }
    seenUrls.add(item.imageUrl);
    const img = new window.Image();
    if (item.requiresCors) {
      img.crossOrigin = 'anonymous';
    }
    img.src = item.imageUrl;
  };
  for (const beat of reel) {
    enqueue(beat.current);
    enqueue(beat.previous);
    enqueue(beat.underlay);
  }
  enqueue(targetMeme);
}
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
        data-filter-swatch-img="true"
        style={{ filter: filterCss }}
        className="block h-full w-full object-cover object-[center_22%]"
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

function isTextEntryKeyTarget(target) {
  if (!(target instanceof Element)) {
    return false;
  }
  return Boolean(target.closest('input, select, textarea, [contenteditable="true"]'));
}

function formatFriendlyBoothError(err, fallback) {
  if (err?.code === 'NETWORK_ERROR') {
    return isDevelopmentBuild()
      ? err.message || fallback
      : 'Check your internet connection and try again.';
  }
  const raw = typeof err?.message === 'string' ? err.message.trim() : '';
  if (!raw) {
    return fallback;
  }
  if (
    /^(Network Error|Failed to fetch|Load failed|fetch failed)$/i.test(raw) ||
    /\b(ECONNABORTED|ECONNREFUSED|ENOTFOUND|ERR_NETWORK|ERR_INTERNET_DISCONNECTED)\b/i.test(raw) ||
    /^timeout of \d+ms exceeded/i.test(raw)
  ) {
    return 'Check your internet connection and try again.';
  }
  if (
    /^Request failed with status code \d+/i.test(raw) ||
    /^(TypeError|RangeError|SyntaxError|ReferenceError|DOMException|AggregateError|AbortError):/i.test(
      raw
    )
  ) {
    return fallback;
  }
  return raw;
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
  summary: "This browser can't open the camera here.",
  steps: 'Open PhotoStudio over HTTPS in a current browser, or upload a photo instead.',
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
        'Open your browser address bar settings (camera, lock, or Safari "aA" menu), allow camera access, then select Retry Camera.',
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
      summary: "We couldn't find a camera on this device.",
      steps: 'Plug in a webcam or upload a photo instead.',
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
      summary: 'Another app or browser tab is using your camera right now.',
      steps: 'Close other apps using the camera, then tap Retry Camera.',
    };
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'OverconstrainedError',
      title: 'Selected camera lens unavailable',
      summary: "This device couldn't start the requested camera lens.",
      steps: 'Tap Retry Camera to switch back to your default camera.',
    };
  }

  return {
    code: name || 'CameraError',
    title: 'Camera unavailable',
    summary: "PhotoStudio couldn't start your camera.",
    steps: 'Make sure your camera is plugged in and allowed in your browser, then tap Retry Camera.',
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
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

function secondaryBtn(tone = 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]') {
  return `inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${tone} ${PRESS_FX}`;
}

const SECONDARY_BTN = secondaryBtn();

const PRIMARY_BTN = `inline-flex min-h-11 items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-4 py-2.5 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`;

const DESTRUCTIVE_BTN = `inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:hover:bg-[#FBC2D6] ${PRESS_FX}`;

function quietSecondaryBtn(
  tone = 'border-[#9B5672]/35 bg-[#FBF4EB]/85 hover:border-[#C43670]/60 hover:bg-[#FBF4EB] disabled:hover:bg-[#FBF4EB]/85'
) {
  return `inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border px-3 py-2 text-xs font-semibold text-[#6B1B3D] ${tone} ${PRESS_FX}`;
}

const QUIET_SECONDARY_BTN = quietSecondaryBtn();

const GHOST_UTILITY_BTN = `inline-flex min-h-11 items-center gap-1.5 rounded-[12px] border border-transparent bg-transparent px-2.5 py-2 text-xs font-semibold text-[#6B1B3D] hover:bg-[#FBF4EB]/85 disabled:hover:bg-transparent ${PRESS_FX}`;

const MEME_ACTION_TILE_BTN = `inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-[14px] border border-[#C43670]/35 bg-[#FBF4EB] px-2 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_rgba(196,54,112,0.2)] hover:border-[#C43670] hover:bg-[#FBD9E5]/45 disabled:hover:border-[#C43670]/35 disabled:hover:bg-[#FBF4EB] ${PRESS_FX}`;

/** Captures a small JPEG data URL thumbnail of a user's shot canvas for the Retake a shot panel. */
function createShotThumbDataUrl(rawCanvas) {
  if (!rawCanvas || typeof document === 'undefined') {
    return null;
  }
  const srcW = Number(rawCanvas.width) || 0;
  const srcH = Number(rawCanvas.height) || 0;
  if (srcW <= 0 || srcH <= 0) {
    return null;
  }
  try {
    const maxDim = 144;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const thumb = document.createElement('canvas');
    thumb.width = Math.max(1, Math.round(srcW * scale));
    thumb.height = Math.max(1, Math.round(srcH * scale));
    const ctx = thumb.getContext?.('2d');
    if (!ctx || typeof ctx.drawImage !== 'function' || typeof thumb.toDataURL !== 'function') {
      return null;
    }
    ctx.drawImage(rawCanvas, 0, 0, thumb.width, thumb.height);
    const url = thumb.toDataURL('image/jpeg', 0.72);
    return typeof url === 'string' && url.startsWith('data:image/') ? url : null;
  } catch {
    return null;
  }
}

function isUploadedMemeId(id) {
  return typeof id === 'string' && id.startsWith('upload_');
}

function isLibraryMemeId(id) {
  return typeof id === 'string' && id.startsWith('library_');
}

function isPoseCompatibleWithPlayers(item, playersMode) {
  if (!item) {
    return false;
  }
  if (item.source !== 'system') {
    return true;
  }
  return item.players === playersMode || item.players === 'both';
}

function resolvePackId(packId, playersMode) {
  const packs = getMemePacksForPlayers(playersMode);
  return packId === 'all' || packs.some((pack) => pack.id === packId) ? packId : packs[0].id;
}

export function PhotoBoothView({
  albums = [],
  initialMode = 'classic',
  initialStage = 'setup',
  onModeChange,
  onSavedToLibrary,
  onOpenInEditor,
  onViewInLibrary,
  onExitBooth,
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
  const previewZoomHeadingId = useId();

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
  const drawerContainerRef = useRef(null);
  const drawerCloseBtnRef = useRef(null);
  const drawerReturnFocusRef = useRef(null);
  const poseTriggerRef = useRef(null);
  const filtersTriggerRef = useRef(null);
  const timerContainerRef = useRef(null);
  const timerTriggerRef = useRef(null);
  const sessionSetupContainerRef = useRef(null);
  const sessionSetupTriggerRef = useRef(null);
  const sessionSetupCloseBtnRef = useRef(null);
  const previewZoomDialogRef = useRef(null);
  const previewZoomTriggerRef = useRef(null);
  const previewZoomCloseBtnRef = useRef(null);
  const pendingUndoUploadRef = useRef(null);
  const setupEditSnapshotRef = useRef(null);
  const hasUserEditedQueueRef = useRef(false);
  const hasUserEditedSetupRef = useRef(false);
  const videoRef = useRef(null);
  const rawCanvasRef = useRef(null);
  const accessoryCompositeRef = useRef(null);
  const [accessory, setAccessory] = useState('off');
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const countdownTimerRef = useRef(null);
  const memeIntermissionTimerRef = useRef(null);
  const rouletteSpinTimerRef = useRef(null);
  const shuffleSettleTimerRef = useRef(null);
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
  const initialSetupPrefs = useMemo(() => loadBoothSetupPreferences(), []);
  const initialSessionDraft = useMemo(() => loadBoothSessionDraft(), []);
  const [pendingDraftQueueIds, setPendingDraftQueueIds] = useState(() =>
    initialSessionDraft?.queuedMemeIds?.length ? [...initialSessionDraft.queuedMemeIds] : []
  );
  const [manifestHydrated, setManifestHydrated] = useState(false);
  const prevInitialModeRef = useRef(initialMode);
  const [savedSetupPrefs, setSavedSetupPrefs] = useState(() => initialSetupPrefs);
  const [boothStage, setBoothStage] = useState(() =>
    initialStage === 'capture' ? 'capture' : 'setup'
  );
  const [setupInitialStepId, setSetupInitialStepId] = useState('mode');
  const [hasEnteredCaptureOnce, setHasEnteredCaptureOnce] = useState(
    () => initialStage === 'capture'
  );
  const [boothMode, setBoothMode] = useState(initialMode === 'meme' ? 'meme' : 'classic');
  const [isTogetherBoothOpen, setIsTogetherBoothOpen] = useState(
    () => initialMode === 'together' && initialStage !== 'capture'
  );
  const [systemMemes, setSystemMemes] = useState(() => getDefaultSystemMemes());
  const shouldRestoreMemeSetupDraft = initialMode === 'meme' && initialStage !== 'capture';
  const initialDraftPlayersMode =
    shouldRestoreMemeSetupDraft && initialSessionDraft?.playersMode
      ? initialSessionDraft.playersMode
      : 'solo';
  const initialDraftShotCount =
    shouldRestoreMemeSetupDraft && initialSessionDraft?.shotCount
      ? initialSessionDraft.shotCount
      : 1;
  const [memePlayersMode, setMemePlayersMode] = useState(initialDraftPlayersMode);
  const [showDuoGuide, setShowDuoGuide] = useState(() =>
    shouldRestoreMemeSetupDraft && typeof initialSessionDraft?.showDuoGuide === 'boolean'
      ? initialSessionDraft.showDuoGuide
      : true
  );
  const [memeShotCount, setMemeShotCount] = useState(initialDraftShotCount);
  const [memeStripMode, setMemeStripMode] = useState('roulette');
  const [deckScope, setDeckScope] = useState(() =>
    initialDeckPrefs.deckScope === 'album' ? 'builtin' : initialDeckPrefs.deckScope
  );
  const [memeBrowseTab, setMemeBrowseTab] = useState(() =>
    initialDeckPrefs.deckScope === 'album' ? 'library' : initialDeckPrefs.deckScope
  );
  const [chosenMemeIds, setChosenMemeIds] = useState(() => initialDeckPrefs.chosenMemeIds);
  const [selectedMemePackId, setSelectedMemePackId] = useState(() =>
    resolvePackId(shouldRestoreMemeSetupDraft ? initialSessionDraft?.selectedPackId : null, initialDraftPlayersMode)
  );
  const [customMemes, setCustomMemes] = useState([]);
  const [uploadsHydrated, setUploadsHydrated] = useState(false);
  const [libraryMemes, setLibraryMemes] = useState([]);
  const [selectedMemeAlbumId, setSelectedMemeAlbumId] = useState(
    () => initialSessionDraft?.selectedAlbumId || ''
  );
  const [selectedMemeAlbumTitle, setSelectedMemeAlbumTitle] = useState('');
  const [albumMemePhotos, setAlbumMemePhotos] = useState([]);
  const [selectedMeme, setSelectedMeme] = useState(() => {
    if (initialDeckPrefs.deckScope !== 'builtin') {
      return null;
    }
    return resolveActiveMemeDeck({
      playersMode: initialDraftPlayersMode,
      packId: selectedMemePackId,
      systemMemes,
    })[0] ?? null;
  });
  const [wizardPicSource, setWizardPicSource] = useState(() =>
    shouldRestoreMemeSetupDraft && initialSessionDraft?.picSource
      ? initialSessionDraft.picSource
      : initialSetupPrefs.picSource
  );
  const [plannedMemeQueue, setPlannedMemeQueue] = useState([]);
  const [focusedQueueSlot, setFocusedQueueSlot] = useState(0);
  const focusedQueueSlotRef = useRef(0);
  focusedQueueSlotRef.current = focusedQueueSlot;
  const [isSpinningMeme, setIsSpinningMeme] = useState(false);
  const [shuffleMixState, setShuffleMixState] = useState(null);
  const [isShuffleSettling, setIsShuffleSettling] = useState(false);
  const [activeCaptureDrawer, setActiveCaptureDrawer] = useState(null);
  const [isTimerPopoverOpen, setIsTimerPopoverOpen] = useState(false);
  const [isSessionSetupOpen, setIsSessionSetupOpen] = useState(false);
  const [isBoothHelpOpen, setIsBoothHelpOpen] = useState(false);
  const boothHelpReturnFocusRef = useRef(null);
  const [saveUploadsAlbumState, setSaveUploadsAlbumState] = useState({
    status: 'idle',
    message: '',
    progressText: '',
  });
  const [memeReviewSidebarTab, setMemeReviewSidebarTab] = useState(null);
  const [renderedMemeReviewTab, setRenderedMemeReviewTab] = useState(null);
  const [reviewStyleSnapshot, setReviewStyleSnapshot] = useState(null);
  const [mobileReviewSection, setMobileReviewSection] = useState(null);
  const [memeLayout, setMemeLayout] = useState('side_by_side');
  const [memeFrameTheme, setMemeFrameTheme] = useState('blush_stationery');
  const [showMemeCaptions, setShowMemeCaptions] = useState(true);
  const [capturedMemeShots, setCapturedMemeShots] = useState(null);
  const [memeStripSession, setMemeStripSession] = useState(null);
  const [confirmingStripCancel, setConfirmingStripCancel] = useState(false);
  const [retakingShotIndex, setRetakingShotIndex] = useState(null);
  const [savedMemeSignature, setSavedMemeSignature] = useState(null);
  const [unfilteredMemePreviewUrl, setUnfilteredMemePreviewUrl] = useState(null);
  const [unfilteredMemePreviewKey, setUnfilteredMemePreviewKey] = useState('');
  const [isPreparingCompare, setIsPreparingCompare] = useState(false);
  const [isRecompositing, setIsRecompositing] = useState(false);

  const [facingMode, setFacingMode] = useState('user');
  const [mirrored, setMirrored] = useState(true);
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const [activeDeviceId, setActiveDeviceId] = useState(null);
  const [videoInputs, setVideoInputs] = useState([]);
  const [countdownSec, setCountdownSec] = useState(() => {
    if (shouldRestoreMemeSetupDraft && typeof initialSessionDraft?.countdownSec === 'number') {
      return initialDraftShotCount > 1 && initialSessionDraft.countdownSec === 0
        ? 3
        : initialSessionDraft.countdownSec;
    }
    return shouldRestoreMemeSetupDraft && initialDraftShotCount > 1 ? 3 : 0;
  });
  const [activeCountdown, setActiveCountdown] = useState(null);
  const [countdownAnnouncement, setCountdownAnnouncement] = useState('');
  const [isShutterFlashing, setIsShutterFlashing] = useState(false);
  const [presetId, setPresetId] = useState('original');
  const [intensity, setIntensity] = useState(100);
  const [activeMobileFilterGroupId, setActiveMobileFilterGroupId] = useState('natural');
  const [isComparingOriginal, setIsComparingOriginal] = useState(false);
  const [isPreviewZoomOpen, setIsPreviewZoomOpen] = useState(false);
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [cameraReconnectToken, setCameraReconnectToken] = useState(0);
  const [cameraStatus, setCameraStatus] = useState(() =>
    initialStage === 'capture' ? 'loading' : 'idle'
  );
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
  const accessoryEffect = useBoothAccessory({
    enabled: !isMemeMode && !isReviewing && cameraStatus === 'ready',
    accessory, videoRef, viewfinderRef,
    cameraKey: `${selectedDeviceId}|${facingMode}|${cameraRetryKey}`,
  });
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
    setUnfilteredMemePreviewKey('');
    setIsPreparingCompare(false);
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
    if (shuffleSettleTimerRef.current) {
      clearTimeout(shuffleSettleTimerRef.current);
      shuffleSettleTimerRef.current = null;
    }
    const pending = pendingSpinTargetRef.current;
    pendingSpinTargetRef.current = null;
    setIsSpinningMeme(false);
    setShuffleMixState(null);
    setIsShuffleSettling(false);
    if (commitTarget && pending?.target) {
      const { target, slotIndex } = pending;
      setSelectedMeme(target);
      setPlannedMemeQueue((prev) => {
        if (prev.length === 0) {
          return prev;
        }
        const next = [...prev];
        const idx = Math.min(Math.max(0, slotIndex ?? focusedQueueSlotRef.current), next.length - 1);
        next[idx] = target;
        return next;
      });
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
      if (shuffleSettleTimerRef.current) {
        clearTimeout(shuffleSettleTimerRef.current);
        shuffleSettleTimerRef.current = null;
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
    void loadSystemMemeManifest()
      .then((loaded) => {
        if (active && isMountedRef.current && Array.isArray(loaded) && loaded.length > 0) {
          setSystemMemes(loaded);
        }
      })
      .finally(() => {
        if (active && isMountedRef.current) {
          setManifestHydrated(true);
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

  const pendingDraftHasLibrary = pendingDraftQueueIds.some(isLibraryMemeId);
  const pendingDraftHasUpload = pendingDraftQueueIds.some(isUploadedMemeId);
  const isMemeContextActive =
    isMemeMode ||
    (savedSetupPrefs.hasCompletedSetup && savedSetupPrefs.mode === 'meme') ||
    pendingDraftHasLibrary;
  const hasPhotosListApi = typeof api?.photos?.list === 'function';
  const shouldHoistLibraryQuery = Boolean(
    hasPhotosListApi &&
      isMemeContextActive &&
      (deckScope === 'library' ||
        wizardPicSource === 'library' ||
        (savedSetupPrefs.hasCompletedSetup && savedSetupPrefs.picSource === 'library') ||
        chosenMemeIds.some(isLibraryMemeId) ||
        pendingDraftHasLibrary)
  );
  const hoistedLibraryQuery = useQuery({
    queryKey: ['photos', 'meme-challenge-picker'],
    queryFn: () => api.photos.list({ limit: 36, trashed: false }),
    enabled: shouldHoistLibraryQuery,
    staleTime: 60_000,
    retry: false,
  });

  const hoistedLibraryEntries = useMemo(() => {
    const photos = hoistedLibraryQuery.data?.photos;
    return Array.isArray(photos) ? photos.map(createLibraryMemeEntry).filter(Boolean) : [];
  }, [hoistedLibraryQuery.data]);

  useEffect(() => {
    if (!Array.isArray(hoistedLibraryQuery.data?.photos)) {
      return;
    }
    setLibraryMemes((prev) => {
      const prevIds = prev.map((item) => item.id).join(',');
      const nextIds = hoistedLibraryEntries.map((item) => item.id).join(',');
      return prevIds === nextIds ? prev : hoistedLibraryEntries;
    });
  }, [hoistedLibraryQuery.data, hoistedLibraryEntries]);

  const shouldHoistAlbumQuery = Boolean(
    typeof api?.albums?.getById === 'function' &&
      selectedMemeAlbumId &&
      (pendingDraftHasLibrary ||
        (isMemeMode && deckScope === 'album') ||
        (isMemeContextActive && chosenMemeIds.some(isLibraryMemeId)))
  );
  const hoistedAlbumQuery = useQuery({
    queryKey: ['album', 'meme-challenge-deck', selectedMemeAlbumId],
    queryFn: () => api.albums.getById(selectedMemeAlbumId),
    enabled: shouldHoistAlbumQuery,
    staleTime: 60_000,
    retry: false,
  });

  const hoistedAlbumEntries = useMemo(() => {
    const photos = hoistedAlbumQuery.data?.photos;
    if (!Array.isArray(photos) || !selectedMemeAlbumId) {
      return [];
    }
    return photos
      .filter((photo) => !photo.isTrashed)
      .map(createLibraryMemeEntry)
      .filter(Boolean);
  }, [hoistedAlbumQuery.data, selectedMemeAlbumId]);

  useEffect(() => {
    if (!Array.isArray(hoistedAlbumQuery.data?.photos) || !selectedMemeAlbumId) {
      return;
    }
    setAlbumMemePhotos((prev) => {
      const prevIds = prev.map((item) => item.id).join(',');
      const nextIds = hoistedAlbumEntries.map((item) => item.id).join(',');
      return prevIds === nextIds ? prev : hoistedAlbumEntries;
    });
    const albumTitle = hoistedAlbumQuery.data?.album?.title || '';
    if (albumTitle) {
      setSelectedMemeAlbumTitle((prev) => (prev === albumTitle ? prev : albumTitle));
    }
  }, [hoistedAlbumQuery.data, hoistedAlbumEntries, selectedMemeAlbumId]);

  useEffect(() => {
    if (hasUserEditedQueueRef.current || pendingDraftQueueIds.length === 0) {
      return;
    }
    const lookup = new Map();
    for (const item of [
      ...systemMemes,
      ...customMemes,
      ...libraryMemes,
      ...hoistedLibraryEntries,
      ...albumMemePhotos,
      ...hoistedAlbumEntries,
    ]) {
      if (item?.id) {
        lookup.set(item.id, item);
      }
    }
    const resolved = pendingDraftQueueIds
      .map((id) => lookup.get(id))
      .filter((item) => isPoseCompatibleWithPlayers(item, memePlayersMode))
      .slice(0, memeShotCount);
    if (resolved.length > 0) {
      setPlannedMemeQueue((prev) => {
        const prevIds = prev.map((item) => item?.id).join(',');
        const nextIds = resolved.map((item) => item.id).join(',');
        return prevIds === nextIds ? prev : resolved;
      });
      setSelectedMeme((prev) =>
        prev && isPoseCompatibleWithPlayers(prev, memePlayersMode) ? prev : resolved[0]
      );
    }
    const unresolvedIds = pendingDraftQueueIds.filter((id) => !lookup.has(id));
    const waitingOnManifest =
      !manifestHydrated &&
      unresolvedIds.some((id) => !isUploadedMemeId(id) && !isLibraryMemeId(id));
    const waitingOnUploads = !uploadsHydrated && unresolvedIds.some(isUploadedMemeId);
    const hasUnresolvedLibrary = unresolvedIds.some(isLibraryMemeId);
    const waitingOnLibrary =
      hasUnresolvedLibrary &&
      shouldHoistLibraryQuery &&
      (hoistedLibraryQuery.isPending || hoistedLibraryQuery.isFetching);
    const waitingOnAlbum =
      hasUnresolvedLibrary &&
      shouldHoistAlbumQuery &&
      (hoistedAlbumQuery.isPending || hoistedAlbumQuery.isFetching);
    const waitingOnLibraryActivation =
      hasUnresolvedLibrary && !shouldHoistLibraryQuery && hasPhotosListApi;
    if (
      unresolvedIds.length === 0 ||
      (!waitingOnManifest &&
        !waitingOnUploads &&
        !waitingOnLibrary &&
        !waitingOnAlbum &&
        !waitingOnLibraryActivation)
    ) {
      setPendingDraftQueueIds([]);
    }
  }, [
    pendingDraftQueueIds,
    memePlayersMode,
    memeShotCount,
    systemMemes,
    customMemes,
    libraryMemes,
    hoistedLibraryEntries,
    albumMemePhotos,
    hoistedAlbumEntries,
    manifestHydrated,
    uploadsHydrated,
    shouldHoistLibraryQuery,
    hasPhotosListApi,
    hoistedLibraryQuery.isPending,
    hoistedLibraryQuery.isFetching,
    shouldHoistAlbumQuery,
    hoistedAlbumQuery.isPending,
    hoistedAlbumQuery.isFetching,
  ]);

  useEffect(() => {
    const hasMutatedStyleState =
      presetId !== 'original' ||
      intensity !== 100 ||
      memeFrameTheme !== 'blush_stationery' ||
      memeLayout !== 'side_by_side' ||
      !showMemeCaptions;
    const initialDraftAlbumId = initialSessionDraft?.selectedAlbumId || '';
    const hasMutatedSetupDraft =
      hasUserEditedQueueRef.current ||
      hasUserEditedSetupRef.current ||
      selectedMemeAlbumId !== initialDraftAlbumId;
    if (!hasEnteredCaptureOnce && !hasMutatedStyleState && !hasMutatedSetupDraft) {
      return;
    }
    const hasCustomDraftState =
      hasEnteredCaptureOnce ||
      hasUserEditedSetupRef.current ||
      plannedMemeQueue.length > 0 ||
      hasMutatedStyleState ||
      Boolean(selectedMemeAlbumId);
    if (!hasCustomDraftState) {
      return;
    }
    const preserveUnresolvedDraftIds =
      !hasUserEditedQueueRef.current &&
      pendingDraftQueueIds.length > 0 &&
      plannedMemeQueue.length < pendingDraftQueueIds.length;
    const preserveInitialStyles =
      !hasEnteredCaptureOnce && !hasMutatedStyleState && Boolean(initialSessionDraft);
    saveBoothSessionDraft({
      playersMode:
        boothMode === 'meme' ? memePlayersMode : initialSessionDraft?.playersMode ?? undefined,
      showDuoGuide:
        boothMode === 'meme' ? showDuoGuide : initialSessionDraft?.showDuoGuide ?? undefined,
      shotCount:
        boothMode === 'meme' ? memeShotCount : initialSessionDraft?.shotCount ?? undefined,
      countdownSec:
        boothMode === 'meme' ? countdownSec : initialSessionDraft?.countdownSec ?? undefined,
      picSource:
        boothMode === 'meme' ? wizardPicSource : initialSessionDraft?.picSource ?? undefined,
      selectedPackId:
        boothMode === 'meme' ? selectedMemePackId : initialSessionDraft?.selectedPackId ?? undefined,
      queuedMemeIds: preserveUnresolvedDraftIds
        ? pendingDraftQueueIds
        : plannedMemeQueue.map((item) => item?.id).filter(Boolean),
      presetId: preserveInitialStyles ? initialSessionDraft.presetId : presetId,
      intensity: preserveInitialStyles ? initialSessionDraft.intensity : intensity,
      frameTheme: preserveInitialStyles ? initialSessionDraft.frameTheme : memeFrameTheme,
      layout: preserveInitialStyles ? initialSessionDraft.layout : memeLayout,
      showCaptions: preserveInitialStyles ? initialSessionDraft.showCaptions : showMemeCaptions,
      selectedAlbumId: selectedMemeAlbumId,
    });
  }, [
    initialSessionDraft,
    hasEnteredCaptureOnce,
    boothMode,
    memePlayersMode,
    showDuoGuide,
    memeShotCount,
    countdownSec,
    wizardPicSource,
    selectedMemePackId,
    pendingDraftQueueIds,
    plannedMemeQueue,
    presetId,
    intensity,
    memeFrameTheme,
    memeLayout,
    showMemeCaptions,
    selectedMemeAlbumId,
  ]);

  useEffect(() => {
    saveDeckPreferences({
      deckScope: deckScope === 'album' ? 'builtin' : deckScope,
      chosenMemeIds,
    });
  }, [deckScope, chosenMemeIds]);

  useEffect(() => {
    if (prevInitialModeRef.current === initialMode) {
      return;
    }
    prevInitialModeRef.current = initialMode;
    if (initialMode === 'together' && !isBoothModeLocked) {
      setIsTogetherBoothOpen(true);
      return;
    }
    const normalized = initialMode === 'meme' ? 'meme' : 'classic';
    if (!isBoothModeLocked) {
      setIsTogetherBoothOpen(false);
      setBoothMode(normalized);
    }
  }, [initialMode, isBoothModeLocked]);

  useEffect(() => {
    if (!hasEnteredCaptureOnce || boothStage !== 'capture') {
      return;
    }
    const nextPrefs = {
      mode: boothMode,
      playersMode: memePlayersMode,
      showDuoGuide,
      shotCount: memeShotCount,
      picSource: deckScope === 'album' ? 'library' : deckScope,
      countdownSec,
      hasCompletedSetup: true,
    };
    setSavedSetupPrefs(nextPrefs);
    saveBoothSetupPreferences(nextPrefs);
  }, [
    hasEnteredCaptureOnce,
    boothStage,
    boothMode,
    memePlayersMode,
    showDuoGuide,
    memeShotCount,
    deckScope,
    countdownSec,
  ]);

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
      reviewPrimaryBtnRef.current?.focus?.({ preventScroll: true });
    }
  }, [isReviewing]);

  const openCaptureDrawer = useCallback((drawerKind, triggerEl = null) => {
    setIsSessionSetupOpen(false);
    setIsTimerPopoverOpen(false);
    const fallbackTrigger =
      drawerKind === 'filters' ? filtersTriggerRef.current : poseTriggerRef.current;
    const activeEl =
      triggerEl instanceof HTMLElement
        ? triggerEl
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : fallbackTrigger;
    drawerReturnFocusRef.current = activeEl;
    changeSurface('capture-drawer', () => setActiveCaptureDrawer(drawerKind), { source: activeEl });
  }, []);

  const closeCaptureDrawer = useCallback(({ restoreFocus = true } = {}) => {
    if (!restoreFocus) {
      drawerReturnFocusRef.current = null;
    }
    changeSurface('capture-drawer', () => setActiveCaptureDrawer(null), { backwards: true });
  }, []);

  const attachVideoRef = useCallback((node) => {
    videoRef.current = node;
    if (node && streamRef.current && node.srcObject !== streamRef.current) {
      node.srcObject = streamRef.current;
      void node.play?.()?.catch?.(() => { });
    }
  }, []);

  const isFullscreenCapture = boothStage === 'capture' && !isReviewing;

  useEffect(() => {
    if (!isFullscreenCapture || typeof document === 'undefined') {
      return undefined;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreenCapture]);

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
      setActiveCaptureDrawer(null);
      setIsTimerPopoverOpen(false);
      setIsSessionSetupOpen(false);
    }
  }, [isCountdownActive, isStripRunning, isReviewing]);

  useEffect(() => {
    if (!isMemeMode || cameraStatus === 'error') {
      setIsSessionSetupOpen(false);
      setActiveCaptureDrawer((prev) => (prev === 'deck' ? null : prev));
    }
    if (cameraStatus !== 'ready') {
      setActiveCaptureDrawer((prev) => (prev === 'filters' ? null : prev));
      setIsTimerPopoverOpen(false);
    }
  }, [isMemeMode, cameraStatus]);

  useDialogFocusTrap({
    isOpen: isSessionSetupOpen,
    dialogRef: sessionSetupContainerRef,
    initialFocusRef: sessionSetupCloseBtnRef,
    returnFocusRef: sessionSetupTriggerRef,
    onClose: () => setIsSessionSetupOpen(false),
  });

  useEffect(() => {
    if (!isReviewing && isPreviewZoomOpen) {
      setIsPreviewZoomOpen(false);
    }
  }, [isReviewing, isPreviewZoomOpen]);

  useDialogFocusTrap({
    isOpen: Boolean(isPreviewZoomOpen && isReviewing && captured),
    dialogRef: previewZoomDialogRef,
    initialFocusRef: previewZoomCloseBtnRef,
    returnFocusRef: previewZoomTriggerRef,
    onClose: () => changeSurface('zoom', () => setIsPreviewZoomOpen(false)),
  });

  useEffect(() => {
    if (!isPreviewZoomOpen || !isReviewing) {
      return undefined;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isPreviewZoomOpen, isReviewing]);

  useEffect(() => {
    if (!isSessionSetupOpen) {
      return undefined;
    }
    function handleOutsidePointerDown(event) {
      const dialogEl = sessionSetupContainerRef.current;
      if (!dialogEl || dialogEl.contains(event.target)) {
        return;
      }
      setIsSessionSetupOpen(false);
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [isSessionSetupOpen]);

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
    if (boothStage !== 'capture') {
      stopActiveStream();
      setCameraStatus('idle');
      return undefined;
    }
    if (isReviewingRef.current) {
      return undefined;
    }

    let cancelled = false;
    setCameraStatus('loading');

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
  }, [boothStage, facingMode, selectedDeviceId, cameraRetryKey, cameraReconnectToken, stopActiveStream]);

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
    if ((presetId === 'original' && accessory === 'off' && !captured?.cleanPreview) || (savedPhoto && !captured?.isMemeChallenge) || areFilterControlsLocked) {
      comparePointerIdRef.current = null;
      setIsComparingOriginal(false);
    }
  }, [presetId, accessory, captured?.cleanPreview, savedPhoto, captured?.isMemeChallenge, areFilterControlsLocked]);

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

  function handleCompleteGuidedSetup({
    mode: nextMode,
    playersMode: nextPlayers,
    showDuoGuide: nextGuide,
    shotCount: nextShotCount = memeShotCount,
    picSource: nextPicSource = wizardPicSource,
    deckScope: nextDeckScope = null,
    pickedPics: nextPickedPics = null,
    countdownSec: nextSec,
    layoutOverride = null,
    preservePendingDraftHydration = false,
  }) {
    const normalizedMode = nextMode === 'meme' ? 'meme' : 'classic';
    const normalizedPlayers = nextPlayers === 'duo' ? 'duo' : 'solo';
    const normalizedShotCount = Number(nextShotCount) || 1;
    const effectiveSec =
      normalizedMode === 'meme' && normalizedShotCount > 1 && nextSec === 0 ? 3 : nextSec;
    const normalizedPicSource =
      nextPicSource === 'album' ? 'library' : nextPicSource || 'builtin';
    const resolvedScope = nextDeckScope || normalizedPicSource;

    if (normalizedMode !== boothMode) {
      handleSwitchBoothMode(normalizedMode);
    }
    if (normalizedMode === 'meme') {
      if (normalizedPlayers !== memePlayersMode) {
        handleMemePlayersModeChange(normalizedPlayers);
      }
      setMemeShotCount(normalizedShotCount);
      setMemeLayout(
        layoutOverride
          ? resolveLayoutForShotCount(layoutOverride, normalizedShotCount)
          : getDefaultLayoutForShotCount(normalizedShotCount)
      );
      setWizardPicSource(normalizedPicSource);
      setDeckScope(resolvedScope);
      setMemeBrowseTab(resolvedScope === 'album' ? 'library' : resolvedScope);

      const cleanPicked = Array.isArray(nextPickedPics)
        ? nextPickedPics.filter(Boolean).slice(0, normalizedShotCount)
        : [];
      if (preservePendingDraftHydration) {
        hasUserEditedQueueRef.current = false;
      } else {
        hasUserEditedQueueRef.current = true;
        setPendingDraftQueueIds([]);
      }
      if (cleanPicked.length > 0) {
        setPlannedMemeQueue(cleanPicked);
        setFocusedQueueSlot(0);
        setSelectedMeme(cleanPicked[0]);
        if (normalizedShotCount > 1) {
          setMemeStripMode('roulette');
        }
      } else {
        setPlannedMemeQueue([]);
        setFocusedQueueSlot(0);
        if (resolvedScope !== 'builtin') {
          setSelectedMeme(null);
        }
      }
    }
    setShowDuoGuide(Boolean(nextGuide));
    setCountdownSec(effectiveSec);

    const nextPrefs = {
      mode: normalizedMode,
      playersMode: normalizedPlayers,
      showDuoGuide: Boolean(nextGuide),
      shotCount: normalizedMode === 'meme' ? normalizedShotCount : memeShotCount,
      picSource: normalizedPicSource,
      countdownSec: effectiveSec,
      hasCompletedSetup: true,
    };
    setSavedSetupPrefs(nextPrefs);
    saveBoothSetupPreferences(nextPrefs);
    setupEditSnapshotRef.current = null;

    setBoothNotice(null);
    setCameraError(null);
    setHasEnteredCaptureOnce(true);
    focusShutterOnReadyRef.current = true;
    setCameraStatus('loading');
    setBoothStage('capture');
  }

  function handleQuickStartFromSetup() {
    const canUseSavedSetup =
      savedSetupPrefs.hasCompletedSetup &&
      (boothMode !== 'meme' || savedSetupPrefs.mode === 'meme');
    if (canUseSavedSetup) {
      const draft = loadBoothSessionDraft();
      const targetMode = savedSetupPrefs.mode;
      const targetPlayers = savedSetupPrefs.playersMode;
      const targetGuide = savedSetupPrefs.showDuoGuide;
      const targetShotCount = savedSetupPrefs.shotCount || 1;
      const targetPicSource = savedSetupPrefs.picSource || 'builtin';
      const targetTimer =
        targetMode === 'meme' && targetShotCount > 1 && savedSetupPrefs.countdownSec === 0
          ? 3
          : savedSetupPrefs.countdownSec;
      let restoredQueue = plannedMemeQueue.filter((item) =>
        isPoseCompatibleWithPlayers(item, targetPlayers)
      );
      let shouldDeferDraftHydration = false;
      if (draft) {
        if (
          draft.presetId &&
          BOOTH_FILTER_PRESETS.some((preset) => preset.id === draft.presetId)
        ) {
          setPresetId(draft.presetId);
          setIntensity(draft.intensity);
        }
        if (targetMode === 'meme') {
          if (draft.frameTheme) {
            setMemeFrameTheme(draft.frameTheme);
          }
          setShowMemeCaptions(draft.showCaptions);
          if (draft.selectedAlbumId && selectedMemeAlbumId !== draft.selectedAlbumId) {
            setSelectedMemeAlbumId(draft.selectedAlbumId);
          }
          const targetDraftIds = draft.queuedMemeIds.slice(0, targetShotCount);
          if (restoredQueue.length < targetDraftIds.length && targetDraftIds.length > 0) {
            const lookup = new Map();
            for (const item of [
              ...systemMemes,
              ...customMemes,
              ...libraryMemes,
              ...hoistedLibraryEntries,
              ...albumMemePhotos,
              ...hoistedAlbumEntries,
              ...plannedMemeQueue,
            ]) {
              if (item?.id) {
                lookup.set(item.id, item);
              }
            }
            restoredQueue = targetDraftIds
              .map((id) => lookup.get(id))
              .filter((item) => isPoseCompatibleWithPlayers(item, targetPlayers));
            const unresolvedDraftIds = targetDraftIds.filter((id) => !lookup.has(id));
            const needsAsyncManifest =
              !manifestHydrated &&
              unresolvedDraftIds.some((id) => !isUploadedMemeId(id) && !isLibraryMemeId(id));
            const needsAsyncUploads =
              !uploadsHydrated && unresolvedDraftIds.some(isUploadedMemeId);
            const hasUnresolvedLibrary = unresolvedDraftIds.some(isLibraryMemeId);
            const needsAsyncLibrary =
              hasUnresolvedLibrary &&
              typeof api?.photos?.list === 'function' &&
              (!shouldHoistLibraryQuery ||
                hoistedLibraryQuery.isPending ||
                hoistedLibraryQuery.isFetching);
            const needsAsyncAlbum =
              hasUnresolvedLibrary &&
              typeof api?.albums?.getById === 'function' &&
              Boolean(draft.selectedAlbumId || selectedMemeAlbumId) &&
              (!shouldHoistAlbumQuery ||
                draft.selectedAlbumId !== selectedMemeAlbumId ||
                hoistedAlbumQuery.isPending ||
                hoistedAlbumQuery.isFetching);
            if (
              needsAsyncManifest ||
              needsAsyncUploads ||
              needsAsyncLibrary ||
              needsAsyncAlbum
            ) {
              shouldDeferDraftHydration = true;
              setPendingDraftQueueIds(targetDraftIds);
            }
          }
        }
      }
      handleCompleteGuidedSetup({
        mode: targetMode,
        playersMode: targetPlayers,
        showDuoGuide: targetGuide,
        shotCount: targetShotCount,
        picSource: targetPicSource,
        deckScope: targetPicSource,
        pickedPics: restoredQueue,
        countdownSec: targetTimer,
        layoutOverride: draft?.layout || null,
        preservePendingDraftHydration: shouldDeferDraftHydration,
      });
      if (targetMode === 'meme' && draft?.selectedPackId) {
        const packId = resolvePackId(draft.selectedPackId, targetPlayers);
        setSelectedMemePackId(packId);
        if (targetPicSource === 'builtin' && restoredQueue.length === 0) {
          setSelectedMeme(resolveActiveMemeDeck({ playersMode: targetPlayers, packId, systemMemes })[0] ?? null);
        }
      }
      return;
    }

    handleCompleteGuidedSetup({
      mode: boothMode,
      playersMode: memePlayersMode,
      showDuoGuide,
      shotCount: memeShotCount,
      picSource: wizardPicSource,
      deckScope: deckScope,
      pickedPics: plannedMemeQueue,
      countdownSec,
    });
  }

  function handleOpenEditSetup() {
    if (isBoothModeLocked) {
      return;
    }
    clearRouletteSpinTimer({ commitTarget: true });
    setupEditSnapshotRef.current = {
      boothMode,
      accessory,
      memePlayersMode,
      showDuoGuide,
      memeShotCount,
      selectedMemePackId,
      plannedMemeQueue: [...plannedMemeQueue],
      focusedQueueSlot,
      selectedMeme,
      countdownSec,
      wizardPicSource: deckScope === 'album' ? 'library' : deckScope,
      deckScope,
    };
    setIsSessionSetupOpen(false);
    setActiveCaptureDrawer(null);
    setIsTimerPopoverOpen(false);
    setIsBoothHelpOpen(false);
    setBoothNotice(null);
    setWizardPicSource(deckScope === 'album' ? 'library' : deckScope);
    setSetupInitialStepId('timer');
    stopActiveStream();
    setCameraStatus('idle');
    setBoothStage('setup');
  }

  function handleExitBoothToLibrary() {
    if (isBoothModeLocked) {
      return;
    }
    const exitHandler = onExitBooth ?? onViewInLibrary;
    if (typeof exitHandler !== 'function') {
      return;
    }
    clearRouletteSpinTimer({ commitTarget: true });
    setIsSessionSetupOpen(false);
    setActiveCaptureDrawer(null);
    setIsTimerPopoverOpen(false);
    setIsBoothHelpOpen(false);
    stopActiveStream();
    setCameraStatus('idle');
    exitHandler();
  }

  function handleResumeCameraFromSetup() {
    const snap = setupEditSnapshotRef.current;
    if (snap) {
      setupEditSnapshotRef.current = null;
      setBoothMode(snap.boothMode);
      setAccessory(snap.accessory);
      setMemePlayersMode(snap.memePlayersMode);
      setShowDuoGuide(snap.showDuoGuide);
      setMemeShotCount(snap.memeShotCount);
      setSelectedMemePackId(snap.selectedMemePackId);
      setPlannedMemeQueue(snap.plannedMemeQueue);
      setFocusedQueueSlot(snap.focusedQueueSlot);
      setSelectedMeme(snap.selectedMeme);
      setCountdownSec(snap.countdownSec);
      setWizardPicSource(snap.wizardPicSource);
      setDeckScope(snap.deckScope);
      setMemeBrowseTab(snap.deckScope === 'album' ? 'library' : snap.deckScope);
      if (snap.boothMode !== boothMode) {
        onModeChange?.(snap.boothMode);
      }
    }
    setBoothNotice(null);
    setCameraError(null);
    setHasEnteredCaptureOnce(true);
    focusShutterOnReadyRef.current = true;
    setCameraStatus('loading');
    setBoothStage('capture');
  }

  function handleWizardSelectPicSource(nextSource) {
    const normalized = nextSource === 'album' ? 'library' : nextSource || 'builtin';
    setWizardPicSource(normalized);
    setMemeBrowseTab(normalized);
  }

  function handleWizardSelectPickedPics(nextPics, effectiveScope = null) {
    hasUserEditedQueueRef.current = true;
    setPendingDraftQueueIds([]);
    const slots = Array.isArray(nextPics) ? nextPics : [];
    setPlannedMemeQueue(slots);
    const firstValid = slots.find(Boolean) ?? null;
    if (firstValid) {
      setSelectedMeme(firstValid);
    }
    if (effectiveScope) {
      setDeckScope(effectiveScope);
      setMemeBrowseTab(effectiveScope === 'album' ? 'library' : effectiveScope);
    }
  }

  function handleSelectQueueSlot(slotIndex) {
    if (areMemeSetupControlsLocked || plannedMemeQueue.length === 0) {
      return;
    }
    clearRouletteSpinTimer();
    const clamped = Math.min(Math.max(0, slotIndex), plannedMemeQueue.length - 1);
    setFocusedQueueSlot(clamped);
    if (plannedMemeQueue[clamped]) {
      setSelectedMeme(plannedMemeQueue[clamped]);
    }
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
    setPlannedMemeQueue((prev) => {
      if (prev.length === 0) {
        return prev;
      }
      const next = [...prev];
      const idx = Math.min(Math.max(0, focusedQueueSlotRef.current), next.length - 1);
      next[idx] = meme;
      return next;
    });
    if (sourceScope) {
      setDeckScope(sourceScope);
    }
  }

  function handleMemePlayersModeChange(nextPlayers) {
    if (areMemeSetupControlsLocked) {
      return;
    }
    const mode = nextPlayers === 'duo' ? 'duo' : 'solo';
    if (mode === memePlayersMode) {
      return;
    }
    clearRouletteSpinTimer();
    const prevPlayers = memePlayersMode;
    const prevPackId = selectedMemePackId;
    const prevQueue = plannedMemeQueue;
    const prevSelected = selectedMeme;
    const prevFocused = focusedQueueSlot;

    const nextPackId = resolvePackId(prevPackId, mode);
    hasUserEditedSetupRef.current = true;
    setMemePlayersMode(mode);
    setSelectedMemePackId(nextPackId);

    // Keep user uploads, library/album photos, and player-agnostic poses when switching Solo <-> Duo.
    const preservedQueue = prevQueue.filter((item) => isPoseCompatibleWithPlayers(item, mode));
    const removedCount = prevQueue.filter(Boolean).length - preservedQueue.length;
    if (removedCount > 0) {
      hasUserEditedQueueRef.current = true;
      setPendingDraftQueueIds([]);
    }
    setPlannedMemeQueue(preservedQueue);
    setFocusedQueueSlot(0);

    if (removedCount > 0) {
      const targetLabel = mode === 'duo' ? 'Duo' : 'Solo';
      const oldLabel = prevPlayers === 'duo' ? 'duo' : 'solo';
      const removedText = `${removedCount} ${oldLabel} built-in ${
        removedCount === 1 ? 'pose' : 'poses'
      }`;
      const keptText =
        preservedQueue.length > 0
          ? `Kept ${preservedQueue.length} ${
              preservedQueue.length === 1 ? 'photo' : 'photos'
            } and cleared ${removedText}.`
          : `Cleared ${removedText}.`;
      setBoothNotice({
        tone: 'info',
        kind: 'undo-players',
        text: `Switched to ${targetLabel}. ${keptText}`,
        undoLabel: 'Undo',
        onUndo: () => {
          setMemePlayersMode(prevPlayers);
          setSelectedMemePackId(prevPackId);
          setPlannedMemeQueue(prevQueue);
          setSelectedMeme(prevSelected);
          setFocusedQueueSlot(prevFocused);
          setBoothNotice(null);
          setCountdownAnnouncement(
            `Restored ${prevPlayers === 'duo' ? 'Duo' : 'Solo'} mode and previous poses.`
          );
        },
      });
    }

    if (preservedQueue[0]) {
      setSelectedMeme(preservedQueue[0]);
    } else if (deckScope === 'builtin') {
      const nextDeck = resolveActiveMemeDeck({
        deckScope: 'builtin',
        playersMode: mode,
        packId: nextPackId,
        systemMemes,
      });
      setSelectedMeme(nextDeck.find((item) => item.id === prevSelected?.id) ?? nextDeck[0] ?? null);
    }
    setCountdownAnnouncement(`Switched to ${mode === 'duo' ? 'Duo' : 'Solo'} mode.`);
  }

  function handleMemeShotCountChange(nextCount) {
    if (areMemeSetupControlsLocked) {
      return;
    }
    const normalizedCount = Number(nextCount) || 1;
    const prevShotCount = memeShotCount;
    const prevQueue = plannedMemeQueue;
    const prevFocused = focusedQueueSlot;
    const prevCountdown = countdownSec;
    const trimmedItems =
      prevQueue.length > normalizedCount
        ? prevQueue.slice(normalizedCount).filter(Boolean)
        : [];

    hasUserEditedSetupRef.current = true;
    setMemeShotCount(normalizedCount);
    setMemeLayout(getDefaultLayoutForShotCount(normalizedCount));
    if (prevQueue.length > normalizedCount) {
      hasUserEditedQueueRef.current = true;
      setPendingDraftQueueIds([]);
      setPlannedMemeQueue(prevQueue.slice(0, normalizedCount));
    }
    setFocusedQueueSlot((prev) => Math.min(prev, Math.max(0, normalizedCount - 1)));
    if (normalizedCount > 1 && countdownSec === 0) {
      setCountdownSec(3);
    }

    if (trimmedItems.length > 0) {
      const removedLabel = `${trimmedItems.length} extra ${
        trimmedItems.length === 1 ? 'pose' : 'poses'
      }`;
      setBoothNotice({
        tone: 'info',
        kind: 'undo-shot-count',
        text: `Switched to ${normalizedCount === 1 ? '1 Shot' : `${normalizedCount}-Strip`} and trimmed ${removedLabel}.`,
        undoLabel: 'Undo',
        onUndo: () => {
          setMemeShotCount(prevShotCount);
          setMemeLayout(getDefaultLayoutForShotCount(prevShotCount));
          setPlannedMemeQueue(prevQueue);
          setFocusedQueueSlot(prevFocused);
          setCountdownSec(prevCountdown);
          setBoothNotice(null);
          setCountdownAnnouncement(
            `Restored ${prevShotCount === 1 ? '1 Shot' : `${prevShotCount}-Strip`} and previous poses.`
          );
        },
      });
    }
  }

  function handleSelectedMemePackChange(nextPackId) {
    if (areMemeSetupControlsLocked) {
      return;
    }
    clearRouletteSpinTimer();
    hasUserEditedSetupRef.current = true;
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
    const currentVisibleMeme = activeReferenceMeme ?? selectedMeme;
    const targetSlotIndex = focusedQueueSlotRef.current;
    const rolled = pickRandomMeme(activeMemeDeck, currentVisibleMeme?.id);
    if (!rolled) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || activeMemeDeck.length <= 1) {
      setSelectedMeme(rolled);
      setPlannedMemeQueue((prev) => {
        if (prev.length === 0) {
          return prev;
        }
        const next = [...prev];
        const idx = Math.min(Math.max(0, targetSlotIndex), next.length - 1);
        next[idx] = rolled;
        return next;
      });
      setCountdownAnnouncement(`Shuffled pose: ${rolled.title}`);
      return;
    }

    const mixReel = buildShuffleMixReel(
      activeMemeDeck,
      currentVisibleMeme,
      rolled,
      ROULETTE_SPIN_DELAYS_MS.length
    );
    preloadShuffleReelImages(mixReel, rolled);

    pendingSpinTargetRef.current = { target: rolled, slotIndex: targetSlotIndex };
    setIsSpinningMeme(true);
    let stepIndex = 0;

    function runSpinStep() {
      if (!isMountedRef.current) {
        return;
      }
      if (stepIndex >= ROULETTE_SPIN_DELAYS_MS.length) {
        rouletteSpinTimerRef.current = null;
        pendingSpinTargetRef.current = null;
        setIsSpinningMeme(false);
        setShuffleMixState(null);
        setSelectedMeme(rolled);
        setPlannedMemeQueue((prev) => {
          if (prev.length === 0) {
            return prev;
          }
          const next = [...prev];
          const idx = Math.min(Math.max(0, targetSlotIndex), next.length - 1);
          next[idx] = rolled;
          return next;
        });
        setIsShuffleSettling(true);
        shuffleSettleTimerRef.current = setTimeout(() => {
          shuffleSettleTimerRef.current = null;
          if (isMountedRef.current) {
            setIsShuffleSettling(false);
          }
        }, SHUFFLE_SETTLE_MS);
        setCountdownAnnouncement(`Shuffled pose: ${rolled.title}`);
        return;
      }
      const beat = mixReel[stepIndex];
      const delay = ROULETTE_SPIN_DELAYS_MS[stepIndex];
      setShuffleMixState({
        step: stepIndex,
        stepDurationMs: delay,
        totalSteps: ROULETTE_SPIN_DELAYS_MS.length,
        current: beat.current,
        previous: beat.previous,
        underlay: beat.underlay,
      });
      stepIndex += 1;
      rouletteSpinTimerRef.current = setTimeout(runSpinStep, delay);
    }

    runSpinStep();
  }

  const UPLOAD_UNDO_TIMEOUT_MS = 15000;

  function schedulePendingUndoUploadTimer(delayMs) {
    const pending = pendingUndoUploadRef.current;
    if (!pending) {
      return;
    }
    if (pending.timerId !== null) {
      clearTimeout(pending.timerId);
    }
    pending.isPaused = false;
    pending.startedAt = Date.now();
    pending.remainingMs = delayMs;
    pending.timerId = setTimeout(() => {
      commitPendingUndoUpload();
      if (isMountedRef.current) {
        setBoothNotice((prev) => (prev?.kind === 'undo-upload' ? null : prev));
      }
    }, delayMs);
  }

  function pausePendingUndoUpload() {
    const pending = pendingUndoUploadRef.current;
    if (!pending || pending.isPaused || pending.timerId === null) {
      return;
    }
    clearTimeout(pending.timerId);
    pending.timerId = null;
    pending.isPaused = true;
    const elapsed = Date.now() - pending.startedAt;
    pending.remainingMs = Math.max(2000, pending.remainingMs - elapsed);
  }

  function resumePendingUndoUpload() {
    const pending = pendingUndoUploadRef.current;
    if (!pending || !pending.isPaused) {
      return;
    }
    schedulePendingUndoUploadTimer(pending.remainingMs);
  }

  function commitPendingUndoUpload() {
    if (!pendingUndoUploadRef.current) {
      return;
    }
    const { item, timerId } = pendingUndoUploadRef.current;
    if (timerId !== null) {
      clearTimeout(timerId);
    }
    pendingUndoUploadRef.current = null;
    if (item?.id) {
      void deletePersistedUploadedMeme(item.id);
      if (item.isObjectUrl && item.imageUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(item.imageUrl);
      }
    }
  }

  function handleDismissBoothNotice() {
    if (boothNotice?.kind === 'undo-upload') {
      commitPendingUndoUpload();
    }
    setBoothNotice(null);
  }

  function handleUndoRemovedUpload() {
    const pending = pendingUndoUploadRef.current;
    if (!pending) {
      return;
    }
    clearTimeout(pending.timerId);
    pendingUndoUploadRef.current = null;
    const { item, index, wasInChosenMix, wasSelected, prevPlannedQueue } = pending;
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
    if (Array.isArray(prevPlannedQueue) && prevPlannedQueue.some((entry) => entry?.id === item.id)) {
      setPlannedMemeQueue(prevPlannedQueue);
    }
    if (wasSelected) {
      setSelectedMeme(item);
    }
    setBoothNotice(null);
    setCountdownAnnouncement(`Restored "${item.title}" to Uploads.`);
  }

  function handleAddCustomMemes(entries, { activateScope = true } = {}) {
    const added = Array.isArray(entries) ? entries.filter(Boolean) : [];
    if (added.length === 0) {
      return;
    }
    clearRouletteSpinTimer();
    const nextUploads = [...added, ...customMemes];
    setCustomMemes(nextUploads);
    setMemeBrowseTab('uploads');
    setSaveUploadsAlbumState({ status: 'idle', message: '', progressText: '' });
    if (activateScope) {
      setDeckScope('uploads');
      setSelectedMeme(added[0]);
      setCountdownAnnouncement(
        `Added ${added.length} ${added.length === 1 ? 'meme photo' : 'meme photos'}. Active deck switched to Uploads.`
      );
    } else {
      setCountdownAnnouncement(
        `Added ${added.length} ${added.length === 1 ? 'meme photo' : 'meme photos'} to Uploads.`
      );
    }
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
    const prevPlannedQueue = plannedMemeQueue;
    const remainingCustom = customMemes.filter((item) => item.id !== memeId);
    const nextChosen = chosenMemeIds.filter((id) => id !== memeId);
    setCustomMemes(remainingCustom);
    setChosenMemeIds(nextChosen);
    setPlannedMemeQueue((prev) => prev.filter((item) => item?.id !== memeId));

    pendingUndoUploadRef.current = {
      item: target,
      index: targetIndex,
      wasInChosenMix,
      wasSelected,
      prevPlannedQueue,
      timerId: null,
      remainingMs: UPLOAD_UNDO_TIMEOUT_MS,
      startedAt: Date.now(),
      isPaused: false,
    };
    schedulePendingUndoUploadTimer(UPLOAD_UNDO_TIMEOUT_MS);

    setBoothNotice({
      tone: 'info',
      kind: 'undo-upload',
      text: `Removed "${target.title}" from Uploads.`,
      undoLabel: 'Undo',
      onUndo: handleUndoRemovedUpload,
      onPauseTimer: pausePendingUndoUpload,
      onResumeTimer: resumePendingUndoUpload,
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
    setPlannedMemeQueue((prev) => prev.filter((item) => !uploadIds.has(item?.id)));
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
    if (areMemeSetupControlsLocked || chosenMemeIds.length === 0) {
      return;
    }
    clearRouletteSpinTimer();
    const prevChosen = [...chosenMemeIds];
    const prevSelected = selectedMeme;
    setChosenMemeIds([]);
    if (deckScope === 'custom') {
      setSelectedMeme(null);
    }
    const countLabel = `${prevChosen.length} ${prevChosen.length === 1 ? 'favorite' : 'favorites'}`;
    setBoothNotice({
      tone: 'info',
      kind: 'undo-mix',
      text: `Cleared ${countLabel} from My Mix.`,
      undoLabel: 'Undo',
      onUndo: () => {
        setChosenMemeIds(prevChosen);
        if (deckScope === 'custom' && prevSelected) {
          setSelectedMeme(prevSelected);
        }
        setBoothNotice(null);
        setCountdownAnnouncement(`Restored ${countLabel} to My Mix.`);
      },
    });
  }

  const handleLibraryMemesLoaded = useCallback((entries) => {
    setLibraryMemes((prev) => {
      const prevIds = prev.map((item) => item.id).join(',');
      const nextIds = entries.map((item) => item.id).join(',');
      return prevIds === nextIds ? prev : entries;
    });
  }, []);

  useEffect(() => {
    if (deckScope === 'library' && libraryMemes.length > 0) {
      if (!selectedMeme || !libraryMemes.some((item) => item.id === selectedMeme.id)) {
        setSelectedMeme(libraryMemes[0]);
      }
      return;
    }
    if (deckScope === 'custom' && !selectedMeme && activeMemeDeck.length > 0) {
      setSelectedMeme(activeMemeDeck[0]);
    }
  }, [deckScope, libraryMemes, selectedMeme, activeMemeDeck]);

  const handleSelectMemeAlbum = useCallback((albumId, loadedEntries, albumTitle) => {
    setSelectedMemeAlbumId(albumId);
    if (albumTitle) {
      setSelectedMemeAlbumTitle(albumTitle);
    } else if (!albumId) {
      setSelectedMemeAlbumTitle('');
    }
    if (Array.isArray(loadedEntries)) {
      setAlbumMemePhotos(loadedEntries);
    } else if (!albumId) {
      setAlbumMemePhotos([]);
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
          message: warnings[0] || 'Upload photos before saving them as an album.',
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

      const baseMsg = `Saved ${completedIds.length} ${completedIds.length === 1 ? 'photo' : 'photos'} to album "${albumTitle}".`;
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
            ? `Uploaded ${completedIds.length} of ${totalPlanned || completedIds.length} photos to Library before failing: `
            : '';
        setSaveUploadsAlbumState({
          status: 'error',
          message: `${partialNote}${formatFriendlyBoothError(err, 'We couldn’t save these photos as an album.')}`,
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
    const enrichedShots = shots.map((shot) =>
      shot?.capturedThumbUrl
        ? shot
        : { ...shot, capturedThumbUrl: createShotThumbDataUrl(shot?.rawCanvas) }
    );
    const composed = await composeMemeChallengeToBlob({
      shots: enrichedShots,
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
    if (enrichedShots[0]?.rawCanvas && typeof URL.createObjectURL === 'function') {
      try {
        const swatchCanvas = document.createElement('canvas');
        const rawSwatch = await renderFilteredCanvasToBlob({
          sourceCanvas: enrichedShots[0].rawCanvas,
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
    setCapturedMemeShots(enrichedShots);
    setMemeLayout(resolvedLayout);
    setMemeReviewSidebarTab(null);
    setRenderedMemeReviewTab(null);
    setReviewStyleSnapshot(null);
    setMobileReviewSection(null);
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
          text: 'This browser saved the photo without the filter applied.',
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
          text: formatFriendlyBoothError(
            err,
            'Unable to capture Meme Challenge photo. Wait a moment and try again.'
          ),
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
            text: `${formatFriendlyBoothError(err, 'Unable to load next reference meme.')} Tap Continue Strip to retry or Keep ${capturedCount} ${capturedCount === 1 ? 'Shot' : 'Shots'}.`,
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
            text: formatFriendlyBoothError(
              err,
              'Unable to capture Meme Challenge strip. Wait a moment and try again.'
            ),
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
          text: formatFriendlyBoothError(err, "Couldn't build the photo strip. Try again."),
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

      // Snapshot inference and the photo must both use the same camera frame.
      let frozenFrame = null;
      if (accessory !== 'off' && (accessoryEffect.status === 'tracking' || accessoryEffect.status === 'searching')) {
        try {
          const frame = document.createElement('canvas');
          captureRawBoothFrame({ video: videoRef.current, rawCanvas: frame, mirrored: false });
          frozenFrame = frame;
        } catch {
          // Keep ordinary capture available if the optional snapshot surface fails.
        }
      }
      captureRawBoothFrame({
        video: frozenFrame ?? videoRef.current,
        rawCanvas: rawCanvasRef.current,
        mirrored,
        targetAspectRatio,
      });

      accessoryCompositeRef.current = null;
      let cleanPreview = null;
      if (frozenFrame) {
        try {
          accessoryCompositeRef.current = await accessoryEffect.composite(frozenFrame, rawCanvasRef.current, mirrored);
          if (accessoryCompositeRef.current) cleanPreview = rawCanvasRef.current.toDataURL('image/jpeg', .92);
        } catch { accessoryCompositeRef.current = null; }
      }
      const rawEncoded = await renderFilteredCanvasToBlob({
        sourceCanvas: accessoryCompositeRef.current ?? rawCanvasRef.current,
        outputCanvas: canvasRef.current,
        presetId: 'original',
        intensity: 100,
      });

      const initialExport =
        presetId === 'original' || intensity === 0
          ? rawEncoded
          : await renderFilteredCanvasToBlob({
            sourceCanvas: accessoryCompositeRef.current ?? rawCanvasRef.current,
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
            text: 'This browser saved the photo without the filter applied.',
          }
          : null
      );
      pauseActiveStreamForReview();
      triggerShutterFlash();
      focusReviewOnCaptureRef.current = true;
      setCountdownAnnouncement('Photo captured. Ready to review or save.');
      if (accessory !== 'off' && !accessoryCompositeRef.current) {
        setBoothNotice({ tone: 'info', kind: 'capture', text: 'No accessory applied. Retake to try again.' });
      }
      setCaptured({
        cleanPreview,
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
          text: formatFriendlyBoothError(
            err,
            'Unable to capture photo from camera. Wait a moment and try again.'
          ),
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
    setIsRecompositing(true);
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
          sourceCanvas: accessoryCompositeRef.current ?? rawCanvasRef.current,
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
            text: formatFriendlyBoothError(
              err,
              'Unable to apply filter to captured photo. Please try again.'
            ),
          });
        }
      } finally {
        if (!cancelled && isMountedRef.current) {
          setIsRecompositing(false);
        }
      }
    }, POST_CAPTURE_RENDER_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (isMountedRef.current) {
        setIsRecompositing(false);
      }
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
      setIsPreparingCompare(false);
      return undefined;
    }

    const resolvedLayout = resolveLayoutForShotCount(memeLayout, capturedMemeShots.length);
    const cacheKey = `${resolvedLayout}|${memeFrameTheme}|${showMemeCaptions ? 1 : 0}|${memePlayersMode}|${capturedMemeShots.length}`;
    if (unfilteredMemePreviewRef.current.key === cacheKey && unfilteredMemePreviewRef.current.url) {
      setUnfilteredMemePreviewUrl(unfilteredMemePreviewRef.current.url);
      setUnfilteredMemePreviewKey(cacheKey);
      setIsPreparingCompare(false);
      return undefined;
    }

    let cancelled = false;
    setIsPreparingCompare(true);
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
        setUnfilteredMemePreviewKey(cacheKey);
      } catch {
        // Keep current filtered composite preview if unfiltered compare render fails.
      } finally {
        if (!cancelled && isMountedRef.current) {
          setIsPreparingCompare(false);
        }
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
      sourceCanvas: accessoryCompositeRef.current ?? rawCanvasRef.current,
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

    const committedSlotIndex =
      pendingSpinTargetRef.current?.slotIndex ?? focusedQueueSlotRef.current;
    const committedSpinTarget = isMemeMode
      ? clearRouletteSpinTimer({ commitTarget: true })
      : null;

    if (isMemeMode && memeShotCount > 1 && retakingShotIndex === null) {
      const effectiveSelected = committedSpinTarget ?? selectedMeme;
      let effectivePinnedQueue = plannedMemeQueue;
      if (committedSpinTarget && plannedMemeQueue.length > 0) {
        effectivePinnedQueue = [...plannedMemeQueue];
        const idx = Math.min(
          Math.max(0, committedSlotIndex),
          effectivePinnedQueue.length - 1
        );
        effectivePinnedQueue[idx] = committedSpinTarget;
      }
      const queue = buildMemeChallengeQueue({
        pool: activeMemeDeck,
        shotCount: memeShotCount,
        stripMode: memeStripMode,
        selectedMeme: effectiveSelected,
        pinnedQueue: effectivePinnedQueue,
      });
      if (queue.length === 0) {
        setBoothNotice({
          tone: 'error',
          kind: 'capture',
          text: 'Pick or upload at least one photo before starting a strip.',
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
  const captureShortcutActionsRef = useRef({});
  captureShortcutActionsRef.current = {
    onRoll: handleRandomMeme,
    onToggleMirror: handleToggleMirror,
    onOpenFilters: () => openCaptureDrawer('filters', filtersTriggerRef.current),
    onOpenPose: () => openCaptureDrawer('deck', poseTriggerRef.current),
    onToggleTimer: () => {
      setActiveCaptureDrawer(null);
      setIsSessionSetupOpen(false);
      setIsTimerPopoverOpen((prev) => !prev);
    },
    onCancelRetake: handleCancelSingleShotRetake,
  };

  useEffect(() => {
    if (
      boothStage !== 'capture' ||
      cameraStatus !== 'ready' ||
      isReviewing ||
      isCountdownActive ||
      isStripRunning
    ) {
      return undefined;
    }

    function handleCaptureKeyDown(event) {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (
        document.querySelector(
          '[role="dialog"][aria-modal="true"]:not([data-fullscreen-capture-stage="true"]), [role="alertdialog"][aria-modal="true"]'
        )
      ) {
        return;
      }
      if (isSessionSetupOpen || isTimerPopoverOpen || activeCaptureDrawer !== null || isBoothHelpOpen) {
        return;
      }

      if (event.key === 'Escape' && retakingShotIndex !== null) {
        event.preventDefault();
        captureShortcutActionsRef.current.onCancelRetake?.();
        return;
      }

      if (event.code === 'Space' || event.key === ' ') {
        if (isInteractiveKeyTarget(event.target)) {
          return;
        }
        event.preventDefault();
        handleCaptureClickRef.current?.();
        return;
      }

      if (isTextEntryKeyTarget(event.target)) {
        return;
      }
      const key = String(event.key || '').toLowerCase();
      if (key === 'm') {
        event.preventDefault();
        captureShortcutActionsRef.current.onToggleMirror?.();
      } else if (key === 'f') {
        event.preventDefault();
        captureShortcutActionsRef.current.onOpenFilters?.();
      } else if (key === 't') {
        event.preventDefault();
        captureShortcutActionsRef.current.onToggleTimer?.();
      } else if (key === 'r' && isMemeMode && !areMemeSetupControlsLocked) {
        event.preventDefault();
        captureShortcutActionsRef.current.onRoll?.();
      } else if (key === 'p' && isMemeMode && !areMemeSetupControlsLocked) {
        event.preventDefault();
        captureShortcutActionsRef.current.onOpenPose?.();
      }
    }

    window.addEventListener('keydown', handleCaptureKeyDown);
    return () => {
      window.removeEventListener('keydown', handleCaptureKeyDown);
    };
  }, [
    boothStage,
    cameraStatus,
    isReviewing,
    isCountdownActive,
    isStripRunning,
    isSessionSetupOpen,
    isTimerPopoverOpen,
    activeCaptureDrawer,
    isBoothHelpOpen,
    isMemeMode,
    areMemeSetupControlsLocked,
    retakingShotIndex,
  ]);

  const reviewShortcutActionsRef = useRef({});
  reviewShortcutActionsRef.current = {
    onZoom: () => {
      if (captured) {
        changeSurface('zoom', () => setIsPreviewZoomOpen(true), {
          source: previewZoomTriggerRef.current,
        });
      }
    },
    onSave: () => {
      if (!isPersistBusy && (!savedPhoto || hasUnsavedMemeEditsAfterSave)) {
        void handleSaveToVault();
      }
    },
    onDownload: () => {
      if (!isPersistBusy && !exportBusy) {
        void handleDownload();
      }
    },
    onRetakeShot: (shotIndex) => {
      if (
        captured?.isMemeChallenge &&
        Array.isArray(capturedMemeShots) &&
        capturedMemeShots.length > 1 &&
        !isPersistBusy &&
        shotIndex >= 0 &&
        shotIndex < capturedMemeShots.length
      ) {
        handleStartSingleShotRetake(shotIndex);
      }
    },
  };

  useEffect(() => {
    if (!isReviewing || !captured) {
      return undefined;
    }

    function handleReviewKeyDown(event) {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (isPreviewZoomOpen || isBoothHelpOpen || confirmingRetake || isCreatingAlbum) {
        return;
      }
      if (
        document.querySelector(
          '[role="dialog"][aria-modal="true"]:not([data-fullscreen-capture-stage="true"]), [role="alertdialog"][aria-modal="true"]'
        )
      ) {
        return;
      }
      if (isTextEntryKeyTarget(event.target) || event.target?.tagName === 'SELECT') {
        return;
      }

      const key = String(event.key || '').toLowerCase();
      if (key === 'z') {
        event.preventDefault();
        reviewShortcutActionsRef.current.onZoom?.();
      } else if (key === 's') {
        event.preventDefault();
        reviewShortcutActionsRef.current.onSave?.();
      } else if (key === 'd') {
        event.preventDefault();
        reviewShortcutActionsRef.current.onDownload?.();
      } else if (key === '1' || key === '2' || key === '3' || key === '4') {
        if (
          captured?.isMemeChallenge &&
          Array.isArray(capturedMemeShots) &&
          capturedMemeShots.length > 1 &&
          Number(key) <= capturedMemeShots.length
        ) {
          event.preventDefault();
          reviewShortcutActionsRef.current.onRetakeShot?.(Number(key) - 1);
        }
      }
    }

    window.addEventListener('keydown', handleReviewKeyDown);
    return () => {
      window.removeEventListener('keydown', handleReviewKeyDown);
    };
  }, [
    isReviewing,
    captured,
    capturedMemeShots,
    isPreviewZoomOpen,
    isBoothHelpOpen,
    confirmingRetake,
    isCreatingAlbum,
  ]);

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
          text: formatFriendlyBoothError(err, 'Unable to prepare photo for download.'),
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
          text: formatFriendlyBoothError(err, 'Unable to prepare photo for sharing.'),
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
      setSavedAlbumIds([]);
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
          albumAssignFailedMessage = formatFriendlyBoothError(
            albumErr,
            'Unable to add saved photo to the selected album.'
          );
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
          text: formatFriendlyBoothError(err, 'Unable to save Photo Booth photo to your library.'),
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
          text: formatFriendlyBoothError(err, 'Unable to add photo to album.'),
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

      if (savedPhoto && !hasUnsavedMemeEditsAfterSave) {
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
              text: `Created "${createdAlbum.title}", but could not add photo: ${formatFriendlyBoothError(
                assignErr,
                'Please try Add to Album.'
              )}`,
            });
          }
        }
      } else if (savedPhoto && hasUnsavedMemeEditsAfterSave) {
        await queryClient.invalidateQueries({ queryKey: ['albums'] });
        if (isMountedRef.current) {
          setAlbumAssignStatus('idle');
          setBoothNotice({
            tone: 'info',
            kind: 'album',
            text: `Created "${createdAlbum.title}". Tap Save New Copy to add your edited photo.`,
          });
        }
      } else {
        await queryClient.invalidateQueries({ queryKey: ['albums'] });
        if (isMountedRef.current) {
          setAlbumAssignStatus('assigned');
          setBoothNotice({
            tone: 'info',
            kind: 'album',
            text: `Created "${createdAlbum.title}". Tap Save to Library to put your photo in it.`,
          });
        }
      }
    } catch (err) {
      if (isMountedRef.current) {
        setCreateAlbumStatus('error');
        setCreateAlbumError(
          formatFriendlyBoothError(err, 'Unable to create album. Please try again.')
        );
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
  const activeCompareCacheKey =
    captured?.isMemeChallenge && Array.isArray(capturedMemeShots) && capturedMemeShots.length > 0
      ? `${resolveLayoutForShotCount(memeLayout, capturedMemeShots.length)}|${memeFrameTheme}|${showMemeCaptions ? 1 : 0}|${memePlayersMode}|${capturedMemeShots.length}`
      : '';
  const hasFreshUnfilteredMemePreview = Boolean(
    captured?.isMemeChallenge &&
      unfilteredMemePreviewUrl &&
      unfilteredMemePreviewKey === activeCompareCacheKey
  );
  const isCompareLoading = Boolean(
    isComparingOriginal &&
      isReviewing &&
      captured?.isMemeChallenge &&
      presetId !== 'original' &&
      (isPreparingCompare || !hasFreshUnfilteredMemePreview)
  );
  const viewfinderFilterPillText = isComparingOriginal
    ? isCompareLoading
      ? 'Loading original…'
      : 'Original (Comparing)'
    : activeFilterSummary;
  const capturePresetSpec =
    presetId === 'original' ? activePreset.label : `${activePreset.label} ${intensity}%`;
  const isFilterRenderStale = isCaptureRenderStaleCheck(captured);
  const captureSpecsLabel = captured
    ? `${captured.width} × ${captured.height} · ${isFilterRenderStale ? 'Updating…' : formatBytes(captured.blob.size)
    } · ${capturePresetSpec}`
    : '';
  const swatchPreviewIntensity = intensity > 0 ? intensity : 100;
  const stageStatusPill = !isReviewing && cameraStatus === 'error' ? 'Camera offline' : null;
  const isDeckLoading = Boolean(
    isMemeMode &&
      ((deckScope === 'uploads' && !uploadsHydrated) ||
        (pendingDraftHasUpload && !uploadsHydrated && plannedMemeQueue.length === 0) ||
        (deckScope === 'custom' &&
          !uploadsHydrated &&
          chosenMemeIds.some(isUploadedMemeId)) ||
        ((deckScope === 'library' ||
          pendingDraftHasLibrary ||
          (deckScope === 'custom' && chosenMemeIds.some(isLibraryMemeId))) &&
          libraryMemes.length === 0 &&
          shouldHoistLibraryQuery &&
          (hoistedLibraryQuery.isLoading || hoistedLibraryQuery.isFetching)) ||
        ((deckScope === 'album' || pendingDraftHasLibrary) &&
          albumMemePhotos.length === 0 &&
          shouldHoistAlbumQuery &&
          (hoistedAlbumQuery.isLoading || hoistedAlbumQuery.isFetching)))
  );
  const showCameraSwitchButton = videoInputCount === null || videoInputCount >= 2;
  const selectedAlbumObj = selectedAlbumId
    ? availableAlbums.find((album) => album.id === selectedAlbumId) ?? null
    : null;
  const isSelectedAlbumAlreadyAdded = Boolean(
    savedPhoto &&
      !hasUnsavedMemeEditsAfterSave &&
      selectedAlbumId &&
      savedAlbumIds.includes(selectedAlbumId)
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

  const liveQueuePreview =
    memeStripSession?.queue?.length > 0
      ? memeStripSession.queue
      : plannedMemeQueue.filter(Boolean).length > 0 && memeStripMode !== 'same_meme'
        ? plannedMemeQueue.filter(Boolean).slice(0, memeShotCount)
        : [];

  const activeReferenceMeme =
    isSpinningMeme && shuffleMixState?.current
      ? shuffleMixState.current
      : retakingShotIndex !== null && capturedMemeShots?.[retakingShotIndex]?.meme
        ? capturedMemeShots[retakingShotIndex].meme
        : memeStripSession?.queue?.[memeStripSession.currentIndex] ??
        (liveQueuePreview.length > 0
          ? liveQueuePreview[Math.min(focusedQueueSlot, liveQueuePreview.length - 1)]
          : null) ??
        selectedMeme ??
        activeMemeDeck[0] ??
        null;

  const showMemeSplitStage = isMemeMode && !isReviewing && cameraStatus !== 'error';
  const showDuoOverlayGuide =
    showMemeSplitStage && memePlayersMode === 'duo' && showDuoGuide && cameraStatus === 'ready';
  const hasPinnedMemeQueue = plannedMemeQueue.filter(Boolean).length > 0;
  const sessionSetupSummary = `${memePlayersMode === 'duo' ? 'Duo' : 'Solo'} · ${
    memeShotCount === 1 ? '1 Shot' : `${memeShotCount}-Strip`
  }${
    memeShotCount > 1
      ? ` · ${
          memeStripMode === 'roulette'
            ? hasPinnedMemeQueue
              ? 'In order'
              : 'Shuffle each shot'
            : 'Same pose'
        }`
      : ''
  }`;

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

  const showMemeReviewTabsInSidebar = Boolean(
    isReviewing && captured?.isMemeChallenge && Array.isArray(capturedMemeShots)
  );
  const showMemeReviewCustomizeInSidebar =
    showMemeReviewTabsInSidebar && memeReviewSidebarTab === 'customize';
  const showMemeReviewFiltersInSidebar =
    showMemeReviewTabsInSidebar && memeReviewSidebarTab === 'filters';
  const isMemeReviewPanelOpen =
    showMemeReviewCustomizeInSidebar || showMemeReviewFiltersInSidebar;
  const showClassicSavedFilterSummary = Boolean(savedPhoto && !captured?.isMemeChallenge);
  const isMemeReview = Boolean(captured?.isMemeChallenge);
  const resolvedMemeLayout =
    isMemeReview && Array.isArray(capturedMemeShots)
      ? resolveLayoutForShotCount(memeLayout, capturedMemeShots.length)
      : memeLayout;
  const activeMemeLayoutLabel = MEME_LAYOUT_LABELS[resolvedMemeLayout] || 'Strip';
  const activeMemeFrameLabel =
    MEME_FRAME_THEME_CONFIGS[memeFrameTheme]?.label || 'Blush Stationery';
  const isMobileAlbumExpanded = mobileReviewSection === 'album' || isCreatingAlbum;
  const hasMultiShotRetake = Boolean(
    isMemeReview && Array.isArray(capturedMemeShots) && capturedMemeShots.length > 1
  );
  const memeReviewHeadingText =
    savedPhoto && !hasUnsavedMemeEditsAfterSave
      ? 'Saved to Your Library!'
      : (captured?.shotCount || 1) > 1
        ? 'Your Meme Strip Is Ready!'
        : 'Your Meme Photo Is Ready!';
  function snapshotReviewStyle() {
    return {
      layout: memeLayout,
      frameTheme: memeFrameTheme,
      showCaptions: showMemeCaptions,
      presetId,
      intensity,
    };
  }

  function handleSelectMemeReviewTab(nextTab) {
    if (nextTab === memeReviewSidebarTab) {
      changeSurface(
        'review-drawer',
        () => {
          setReviewStyleSnapshot(null);
          setMemeReviewSidebarTab(null);
          setMobileReviewSection((prev) =>
            prev === 'customize' || prev === 'filters' ? null : prev
          );
        },
        { backwards: true }
      );
      return;
    }
    const wasClosed = memeReviewSidebarTab === null;
    changeSurface(
      wasClosed ? 'review-drawer' : 'review-tab',
      () => {
        if (wasClosed) {
          setReviewStyleSnapshot(snapshotReviewStyle());
        }
        setRenderedMemeReviewTab(nextTab);
        setMemeReviewSidebarTab(nextTab);
      },
      { backwards: !wasClosed && nextTab === 'customize' }
    );
  }

  function handleCancelMemeReviewPanel() {
    const snap = reviewStyleSnapshot;
    changeSurface(
      'review-drawer',
      () => {
        if (snap) {
          setMemeLayout(snap.layout);
          setMemeFrameTheme(snap.frameTheme);
          setShowMemeCaptions(snap.showCaptions);
          setPresetId(snap.presetId);
          setIntensity(snap.intensity);
          setIsComparingOriginal(false);
        }
        setReviewStyleSnapshot(null);
        setMemeReviewSidebarTab(null);
        setMobileReviewSection((prev) =>
          prev === 'customize' || prev === 'filters' ? null : prev
        );
      },
      { backwards: true }
    );
  }

  function handleDoneMemeReviewPanel() {
    changeSurface(
      'review-drawer',
      () => {
        setReviewStyleSnapshot(null);
        setMemeReviewSidebarTab(null);
        setMobileReviewSection((prev) =>
          prev === 'customize' || prev === 'filters' ? null : prev
        );
      },
      { backwards: true }
    );
  }

  function toggleMobileReviewSection(sectionId) {
    const isClosing = mobileReviewSection === sectionId;
    if (isClosing) {
      changeSurface(
        'disclosure',
        () => {
          setMobileReviewSection((prev) => {
            if (prev === 'customize' || prev === 'filters') {
              setReviewStyleSnapshot(null);
            }
            return prev === sectionId ? null : prev;
          });
        },
        { backwards: true, selector: `#${sidebarTabsBaseId}-mobile-${sectionId}` }
      );
      return;
    }
    setMobileReviewSection((prev) => {
      if (sectionId === 'customize' || sectionId === 'filters') {
        if (!reviewStyleSnapshot) {
          setReviewStyleSnapshot(snapshotReviewStyle());
        }
        setMemeReviewSidebarTab(null);
      } else if (prev === 'customize' || prev === 'filters') {
        setReviewStyleSnapshot(null);
      }
      return sectionId;
    });
  }

  const reviewNoticeElement = boothNotice ? (
    <div
      data-booth-notice="true"
      role={boothNotice.tone === 'error' ? 'alert' : 'status'}
      className={`flex items-center justify-between gap-2 rounded-[16px] border-[#C43670] text-xs font-semibold text-[#6B1B3D] ${
        isMemeReview ? 'border-[1.5px] py-0 pr-0 pl-3' : 'border-2 py-1.5 pr-1.5 pl-3.5'
      } ${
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
      <div className="flex shrink-0 items-center gap-1">
        {typeof boothNotice.onUndo === 'function' ? (
          <button
            type="button"
            onClick={() => boothNotice.onUndo()}
            className={`inline-flex min-h-11 items-center gap-1 rounded-[16px] border border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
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
  ) : null;
  const isCaptureHudActive = Boolean(
    !isReviewing &&
    (isCountdownActive ||
      memeStripSession?.phase === 'intermission' ||
      memeStripSession?.phase === 'paused')
  );

  function handleToggleMirror() {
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
  }

  function handleSelectTimerFromPopover(sec) {
    const isStripOffBlocked =
      isMemeMode && memeShotCount > 1 && retakingShotIndex === null && sec === 0;
    if (areCameraControlsLocked || isStripOffBlocked) {
      return;
    }
    setCountdownSec(sec);
    setCountdownAnnouncement(
      sec === 0 ? 'Countdown timer turned off.' : `Countdown timer set to ${sec} seconds.`
    );
    setIsTimerPopoverOpen(false);
  }

  const liveCameraElement = (
    <div
      ref={viewfinderRef}
      className="relative h-full w-full overflow-hidden bg-[#1E1E20]"
    >
      <video
        ref={attachVideoRef}
        autoPlay
        playsInline
        muted
        aria-label="Live camera preview"
        style={{
          filter: displayedCssFilter,
          transform: mirrored ? 'scaleX(-1)' : 'none',
        }}
        className={`h-full w-full object-cover object-center ${
          cameraStatus !== 'ready' ? 'hidden' : 'block'
        }`}
      />

      {!isMemeMode && accessory !== 'off' ? (
        <>
          <canvas key={accessoryEffect.canvasKey} ref={accessoryEffect.canvasRef} aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
            style={{ filter: displayedCssFilter, transform: mirrored ? 'scaleX(-1)' : 'none', visibility: isComparingOriginal || accessoryEffect.status !== 'tracking' ? 'hidden' : 'visible' }} />
          {cameraStatus === 'ready' ? (
            <span
              role="status"
              className="pointer-events-none absolute bottom-[calc(8rem+env(safe-area-inset-bottom))] left-3 max-w-[calc(100%-1.5rem)] rounded-full bg-[#FBF4EB] px-3 py-2 text-xs font-bold text-[#6B1B3D] md:bottom-24"
            >
              {accessoryEffect.status === 'loading'
                ? 'Loading accessory...'
                : accessoryEffect.status === 'tracking'
                  ? 'Accessory ready'
                  : accessoryEffect.status === 'unsupported'
                    ? 'Accessories are unavailable in this browser. You can still take photos.'
                    : accessoryEffect.status === 'error'
                      ? 'Accessory unavailable. Retry in Filters & Props.'
                      : 'Move your face into view.'}
            </span>
          ) : null}
        </>
      ) : null}
      {cameraStatus === 'loading' ? (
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
        <div className="flex h-full items-center justify-center overflow-y-auto p-4 pt-16">
          <div
            role="alert"
            className="relative mt-4 flex max-w-md flex-col items-center gap-3 rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB] px-6 pt-10 pb-5 text-center"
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
                  onClick={() => {
                    if (retakingShotIndex !== null && hasUnsavedCapture) {
                      setRetakingShotIndex(null);
                    }
                    onUploadInstead();
                  }}
                  className={SECONDARY_BTN}
                >
                  <Upload className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                  <span>Leave Booth &amp; Upload Photo</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {showMemeSplitStage && cameraStatus === 'ready' && !isCountdownActive ? (
        <div
          aria-hidden="true"
          data-camera-frame-marks="true"
          className="pointer-events-none absolute inset-x-4 top-16 bottom-24 z-[5] hidden md:block"
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            focusable="false"
            className="h-full w-full"
          >
            <path
              d="M1 8 V2 Q1 1 2 1 H8 M92 1 H98 Q99 1 99 2 V8 M1 92 V98 Q1 99 2 99 H8 M92 99 H98 Q99 99 99 98 V92"
              fill="none"
              stroke="#FBF4EB"
              strokeOpacity="0.55"
              strokeWidth="2"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      ) : null}

      {showDuoOverlayGuide ? (
        <div
          aria-hidden="true"
          data-duo-framing-guide="true"
          className="pointer-events-none absolute inset-0 z-10"
        >
          <div className="absolute top-[calc(var(--camera-top-controls-inset,4.75rem)+0.25rem)] bottom-4 left-1/2 w-0 -translate-x-1/2 border-l-2 border-dashed border-[#F3CC97]/85" />
          <span
            data-duo-badge="p1"
            className="absolute top-[calc(var(--camera-top-controls-inset,4.75rem)+0.5rem)] left-3 rounded-full border border-[#C43670]/80 bg-[#FBD9E5]/95 px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]"
          >
            P1
          </span>
          <span
            data-duo-badge="p2"
            className="absolute top-[calc(var(--camera-top-controls-inset,4.75rem)+0.5rem)] right-3 rounded-full border border-[#C43670]/80 bg-[#F3CC97]/95 px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]"
          >
            P2
          </span>
        </div>
      ) : null}

      {isCountdownActive ? (
        <div
          aria-hidden="true"
          data-viewfinder-countdown-ring="true"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-3"
        >
          <span className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-5xl font-extrabold tracking-wider text-[#C43670] tabular-nums sm:h-28 sm:w-28">
            {activeCountdown}
          </span>
        </div>
      ) : null}
    </div>
  );

  const isPreviewBusy = Boolean(isFilterRenderStale || isRecompositing);
  const showReviewFilterPill = Boolean(
    showFiltersPanel && (presetId !== 'original' || isComparingOriginal)
  );

  const reviewViewfinderElement = (
    <div
      data-review-preview-frame="true"
      aria-busy={isPreviewBusy}
      className={`relative flex w-full items-center justify-center overflow-hidden ${
        captured?.isMemeChallenge
          ? 'max-h-[34dvh] min-h-[140px] bg-transparent px-1 pt-0.5 pb-1 [@media(max-width:1023px)_and_(max-height:640px)]:max-h-[28dvh] lg:h-full lg:max-h-none lg:min-h-0 lg:flex-1 lg:px-2 lg:py-1'
          : 'max-h-[48dvh] min-h-[180px] rounded-[24px] border-2 border-[#C43670] bg-[#1E1E20] p-1.5 sm:p-2 lg:max-h-[calc(100dvh-336px)] lg:min-h-[240px] lg:p-3 [@media(max-height:640px)]:max-h-[38dvh]'
      }`}
    >
      {captured ? (
        <div
          className={
            captured.isMemeChallenge
              ? 'booth-review-reveal flex h-full w-full min-h-0 min-w-0 items-center justify-center'
              : 'contents'
          }
        >
          <img
            src={
              captured.isMemeChallenge && isComparingOriginal && hasFreshUnfilteredMemePreview
                ? unfilteredMemePreviewUrl
                : isComparingOriginal && captured.cleanPreview ? captured.cleanPreview : captured.previewUrl
            }
            alt={
              captured.isMemeChallenge
                ? 'Meme Challenge capture preview'
                : 'Photo Booth capture preview'
            }
            data-comparing={isComparingOriginal ? 'true' : undefined}
            style={{ filter: captured.isMemeChallenge ? 'none' : displayedCssFilter }}
            className={
              captured.isMemeChallenge
                ? `h-auto max-h-[31dvh] w-auto max-w-full rounded-[8px] object-contain object-center shadow-[0_3px_0_rgba(196,54,112,0.22)] transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none [@media(max-width:1023px)_and_(max-height:640px)]:max-h-[25dvh] lg:max-h-full lg:max-w-full ${
                    isPreviewBusy ? 'opacity-80' : 'opacity-100'
                  }`
                : 'h-auto max-h-[45dvh] w-auto max-w-full rounded-[16px] bg-[#1E1E20] object-contain object-center [@media(max-height:640px)]:max-h-[35dvh] lg:max-h-[calc(100dvh-364px)]'
            }
          />
        </div>
      ) : null}

      {showReviewFilterPill && !captured?.isMemeChallenge ? (
        <span
          data-active-filter-pill="true"
          className="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
        >
          <Sliders className="h-3 w-3 text-[#C43670]" aria-hidden="true" />
          <span>{viewfinderFilterPillText}</span>
        </span>
      ) : null}

      {isPreviewBusy ? (
        <span
          role="status"
          data-recompositing-indicator="true"
          className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1 text-xs font-extrabold text-[#6B1B3D]"
        >
          Updating preview…
        </span>
      ) : null}

      {captured && !captured.isMemeChallenge ? (
        <button
          ref={previewZoomTriggerRef}
          type="button"
          data-review-zoom-trigger="true"
          aria-haspopup="dialog"
          aria-expanded={isPreviewZoomOpen}
          aria-controls="booth-review-zoom-dialog"
          aria-label="Zoom — view full-size preview"
          onClick={() => changeSurface('zoom', () => setIsPreviewZoomOpen(true))}
          className="absolute right-2.5 bottom-2.5 z-10 inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-[#C43670]/75 bg-[#FBF4EB]/95 px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#F3CC97] active:translate-y-[1px] motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBF4EB] focus-visible:ring-2 focus-visible:ring-[#C43670]"
        >
          <Maximize2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
          <span>Zoom</span>
        </button>
      ) : null}
    </div>
  );

  const sessionSetupTriggerElement = (
    <button
      ref={sessionSetupTriggerRef}
      type="button"
      data-meme-setup-trigger="true"
      disabled={areMemeSetupControlsLocked}
      aria-expanded={isSessionSetupOpen}
      aria-controls="meme-session-setup-popover"
      aria-haspopup="dialog"
      aria-label={`More — Session setup: ${sessionSetupSummary}`}
      title={`More options & help (${sessionSetupSummary})`}
      onClick={() => {
        setActiveCaptureDrawer(null);
        setIsTimerPopoverOpen(false);
        setIsSessionSetupOpen((prev) => !prev);
      }}
      className={`inline-flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1 text-xs leading-none font-bold text-[#6B1B3D] xl:flex-row xl:gap-1.5 xl:rounded-full xl:px-3 xl:py-1.5 ${PRESS_FX} focus-visible:outline-[#FBF4EB] focus-visible:ring-2 focus-visible:ring-[#C43670] ${
        isSessionSetupOpen
          ? 'border-[#C43670]/75 bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]'
          : 'border-transparent bg-transparent hover:bg-[#FBD9E5]/80 disabled:hover:bg-transparent'
      }`}
    >
      <Settings2 className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
      <span>More</span>
      <ChevronDown
        className={`hidden h-3 w-3 shrink-0 text-[#C43670] transition-transform duration-150 xl:inline ${
          isSessionSetupOpen ? 'rotate-180' : ''
        }`}
        aria-hidden="true"
      />
    </button>
  );

  const sessionSetupOverlayElement = isSessionSetupOpen ? (
    <>
      <div
        data-session-setup-backdrop="true"
        aria-hidden="true"
        onClick={() => setIsSessionSetupOpen(false)}
        className="fixed inset-0 z-40 bg-transparent"
      />
      <div
        ref={sessionSetupContainerRef}
        id="meme-session-setup-popover"
        data-meme-setup-popover="true"
        role="dialog"
        aria-modal="true"
        aria-labelledby={sessionSetupHeadingId}
        className="fixed inset-x-0 top-0 z-50 max-h-[50dvh] space-y-3 overflow-y-auto rounded-b-[24px] border-2 border-[#C43670] bg-[#FBD9E5] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 shadow-[0_2px_0_#C43670] md:inset-x-auto md:top-16 md:right-4 md:max-h-[70dvh] md:w-[340px] md:rounded-[20px] md:pt-4"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#C43670]/25 pb-2">
          <div className="min-w-0">
            <h2 id={sessionSetupHeadingId} className="text-sm font-extrabold text-[#6B1B3D]">
              Session Options
            </h2>
            <p className="truncate text-xs font-semibold tabular-nums text-[#6B1B3D]">
              {sessionSetupSummary}
            </p>
          </div>
          <button
            ref={sessionSetupCloseBtnRef}
            type="button"
            aria-label="Done, close session options"
            onClick={() => setIsSessionSetupOpen(false)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-[#C43670]/70 bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Done</span>
          </button>
        </div>

        {boothNotice ? (
          <div
            data-booth-notice="true"
            role={boothNotice.tone === 'error' ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#C43670]/70 py-1.5 pr-1.5 pl-3 text-xs font-semibold text-[#6B1B3D] ${
              boothNotice.tone === 'error' ? 'bg-[#FBC2D6]' : 'bg-[#F3CC97]'
            }`}
          >
            <span className="min-w-0 flex-1 break-words">{boothNotice.text}</span>
            <div className="flex shrink-0 items-center gap-1">
              {typeof boothNotice.onUndo === 'function' ? (
                <button
                  type="button"
                  onClick={() => boothNotice.onUndo()}
                  className={`inline-flex min-h-11 items-center gap-1 rounded-full border border-[#C43670]/70 bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                >
                  <Undo2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>{boothNotice.undoLabel || 'Undo'}</span>
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setBoothNotice(null)}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#FBF4EB]/70 ${PRESS_FX}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <p className="text-xs font-extrabold text-[#6B1B3D]">Players</p>
          <div role="group" aria-label="Player mode" className="grid grid-cols-2 gap-1.5">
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
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                    active
                      ? 'border-[#C43670] bg-[#F3CC97]'
                      : 'border-[#9B5672]/55 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>{label}</span>
                  {active ? (
                    <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                  ) : null}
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
              className={`inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] border px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                showDuoGuide
                  ? 'border-[#C43670] bg-[#F3CC97]'
                  : 'border-[#9B5672]/55 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Columns2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Duo P1 | P2 Guide</span>
              </span>
              <span className="inline-flex items-center gap-1 font-extrabold">
                {showDuoGuide ? (
                  <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                ) : null}
                <span>{showDuoGuide ? 'On' : 'Off'}</span>
              </span>
            </button>
          ) : null}
        </div>

        <div className="space-y-1.5 border-t border-[#C43670]/25 pt-2.5">
          <p className="text-xs font-extrabold text-[#6B1B3D]">Shots</p>
          <div role="group" aria-label="Shot count" className="grid grid-cols-3 gap-1.5">
            {MEME_CHALLENGE_SHOT_COUNTS.map((count) => {
              const active = memeShotCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  disabled={areMemeSetupControlsLocked}
                  aria-pressed={active}
                  onClick={() => handleMemeShotCountChange(count)}
                  className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-[14px] border px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#6B1B3D] ${PRESS_FX} ${
                    active
                      ? 'border-[#C43670] bg-[#F3CC97]'
                      : 'border-[#9B5672]/55 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                  }`}
                >
                  {active ? (
                    <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                  ) : null}
                  <span>{count === 1 ? '1 Shot' : `${count}-Strip`}</span>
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
              aria-label="Strip pose order"
              className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
            >
              {MEME_CHALLENGE_STRIP_MODES.map((mode) => {
                const active = memeStripMode === mode;
                const label =
                  mode === 'roulette'
                    ? hasPinnedMemeQueue
                      ? 'In order'
                      : 'Shuffle each shot'
                    : 'Same pose';
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={areMemeSetupControlsLocked}
                    aria-pressed={active}
                    onClick={() => setMemeStripMode(mode)}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                      active
                        ? 'border-[#C43670] bg-[#F3CC97]'
                        : 'border-[#9B5672]/55 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                    }`}
                  >
                    {mode === 'roulette' ? (
                      <Shuffle className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                    ) : (
                      <Layers className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                    )}
                    <span className="leading-tight">{label}</span>
                    {active ? (
                      <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="text-xs font-semibold text-[#6B1B3D]">
              {hasPinnedMemeQueue
                ? 'Your chosen poses run in order, and any empty slots shuffle. Same pose repeats one pose for the whole strip.'
                : 'Shuffle each shot picks a new pose for every shot. Same pose repeats one pose for the whole strip.'}
            </p>
          </div>
        ) : null}

        <div className="border-t border-[#C43670]/25 pt-2.5">
          <button
            type="button"
            data-booth-help-trigger="true"
            disabled={isCountdownActive || isStripRunning}
            aria-haspopup="dialog"
            aria-expanded={isBoothHelpOpen}
            aria-label="Help: booth guide and keyboard shortcuts"
            onClick={() => {
              setIsSessionSetupOpen(false);
              openBoothHelp(sessionSetupTriggerRef.current);
            }}
            className={`inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] border border-[#9B5672]/55 bg-[#FBF4EB] px-3 py-2 text-xs font-bold text-[#6B1B3D] hover:border-[#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
          >
            <span className="inline-flex items-center gap-2">
              <HelpCircle className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>Booth Guide &amp; Shortcuts</span>
            </span>
            <span className="text-xs font-semibold text-[#9B5672]">Open</span>
          </button>
        </div>
      </div>
    </>
  ) : null;

  const countdownHudElement = (
    <div
      data-countdown-hud="true"
      className="space-y-2.5 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-3 shadow-[0_2px_0_#C43670] sm:p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#6B1B3D]">
        <span className="inline-flex items-center gap-2 tabular-nums">
          {memeStripSession ? (
            <span className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5">
              Shot {memeStripSession.currentIndex + 1} of {memeStripSession.queue.length}
            </span>
          ) : null}
          <span>
            {isCountdownActive
              ? `Capturing in ${activeCountdown}s`
              : memeStripSession?.phase === 'paused'
                ? 'Strip paused.'
                : `Got shot ${memeStripSession?.capturedShots?.length ?? 0}. Next: ${activeReferenceMeme?.title ?? 'pose'}`}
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
              className="hidden rounded-full border-2 border-[#C43670]/40 bg-[#FBD9E5] px-1.5 py-0.5 text-xs font-extrabold text-[#6B1B3D] [@media(hover:hover)_and_(pointer:fine)]:inline"
            >
              Esc
            </span>
          </button>
        </div>
      )}
    </div>
  );

  const memePickerElement = (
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
  );

  const openBoothHelp = useCallback((triggerEl) => {
    boothHelpReturnFocusRef.current =
      triggerEl instanceof HTMLElement
        ? triggerEl
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    setActiveCaptureDrawer(null);
    setIsTimerPopoverOpen(false);
    setIsSessionSetupOpen(false);
    setIsBoothHelpOpen(true);
  }, []);

  const canCompareInReview = Boolean(
    captured &&
      showFiltersPanel &&
      (presetId !== 'original' || (!captured.isMemeChallenge && Boolean(captured.cleanPreview)))
  );

  function renderCompareOriginalButton({
    disabled = areFilterControlsLocked,
    compact = false,
    className = '',
  } = {}) {
    return (
      <button
        type="button"
        data-compare-original="true"
        disabled={disabled}
        aria-pressed={isComparingOriginal}
        title={
          disabled && isReviewing && !canCompareInReview
            ? 'Apply a filter to compare with the original'
            : undefined
        }
        onPointerDown={(event) => {
          if (disabled || comparePointerIdRef.current !== null) {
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
            (event.pointerId !== undefined && comparePointerIdRef.current !== event.pointerId)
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
          if (!disabled && (event.key === ' ' || event.key === 'Enter')) {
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
        className={`touch-none justify-center select-none ${
          compact
            ? `inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#C43670]/45 px-2.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_rgba(196,54,112,0.2)] ${PRESS_FX} ${
                isComparingOriginal
                  ? 'border-[#C43670] bg-[#F3CC97]'
                  : 'bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
              }`
            : isComparingOriginal
              ? secondaryBtn('bg-[#F3CC97] disabled:hover:bg-[#F3CC97]')
              : SECONDARY_BTN
        } ${className}`}
      >
        <Eye className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
        <span>
          {isComparingOriginal
            ? isCompareLoading
              ? 'Loading original…'
              : 'Showing original'
            : 'Hold to compare'}
        </span>
      </button>
    );
  }

  const activeAccessoryLabel =
    accessory === 'sunglasses' ? 'Sunglasses' : accessory === 'cowboy-hat' ? 'Cowboy Hat' : null;
  const isClassicLiveFiltersPanel = !isMemeMode && !isReviewing;

  const filtersControlsContent = (
    <div
      id={showMemeReviewTabsInSidebar ? `${sidebarTabsBaseId}-panel` : undefined}
      role={showMemeReviewTabsInSidebar ? 'tabpanel' : undefined}
      aria-labelledby={showMemeReviewTabsInSidebar ? `${sidebarTabsBaseId}-tab-filters` : undefined}
      className="space-y-4 p-3.5"
    >
      {isClassicLiveFiltersPanel ? (
        <fieldset
          data-booth-props-section="true"
          className="space-y-2.5 rounded-[18px] border-2 border-[#C43670] bg-[#FBF4EB] p-3"
        >
          <legend className="sr-only">Props</legend>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#6B1B3D]">Props</h3>
              <p className="text-xs font-semibold text-[#9B5672]">
                Add accessories like hats and sunglasses.
              </p>
            </div>
            <span className="shrink-0 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
              {activeAccessoryLabel ?? 'Off'}
            </span>
          </div>

          <BoothPropOptions
            accessory={accessory}
            onChange={setAccessory}
            disabled={areFilterControlsLocked}
          />

          {accessory !== 'off' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[#FBD9E5] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D]">
              <span>
                {accessoryEffect.status === 'loading'
                  ? 'Loading prop…'
                  : accessoryEffect.status === 'tracking'
                    ? 'Face-tracking active'
                    : accessoryEffect.status === 'unsupported'
                      ? 'Props are unavailable in this browser.'
                      : accessoryEffect.status === 'error'
                        ? 'Could not load prop.'
                        : 'Center your face in view'}
              </span>
              {accessoryEffect.status === 'error' ? (
                <button
                  type="button"
                  onClick={accessoryEffect.retry}
                  className="inline-flex min-h-8 items-center rounded-lg px-2 text-xs font-extrabold text-[#6B1B3D] underline decoration-2 underline-offset-2 hover:bg-[#F3CC97]"
                >
                  Retry accessory
                </button>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}

      <div data-booth-filters-section="true" className="space-y-3">
        {isClassicLiveFiltersPanel ? (
          <div className="flex items-start justify-between gap-2 px-0.5">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#6B1B3D]">Filters</h3>
              <p className="text-xs font-semibold text-[#9B5672]">
                Change the photo&apos;s appearance.
              </p>
            </div>
            <span className="shrink-0 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]">
              {activeFilterSummary}
            </span>
          </div>
        ) : null}

        <div
          role="group"
          aria-label="Filter categories"
          className="flex items-center gap-1.5 overflow-x-auto px-0.5 py-1.5 lg:hidden"
        >
        {BOOTH_FILTER_GROUPS.map((group) => {
          const isActiveGroup = activeMobileFilterGroupId === group.id;
          return (
            <button
              key={group.id}
              type="button"
              aria-pressed={isActiveGroup}
              onClick={() => setActiveMobileFilterGroupId(group.id)}
              className={
                isMemeReview
                  ? `inline-flex min-h-11 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold text-[#6B1B3D] ${PRESS_FX} ${
                      isActiveGroup
                        ? 'border-[#C43670] bg-[#FBD9E5]/60 font-bold'
                        : 'border-[#9B5672]/30 bg-[#FBF4EB] hover:border-[#C43670]/55 hover:bg-[#FBD9E5]/40'
                    }`
                  : `inline-flex min-h-11 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border-2 px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                      isActiveGroup
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                    }`
              }
            >
              {isActiveGroup ? (
                <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
              ) : null}
              <span>{group.label}</span>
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
            <h3
              className={
                isMemeReview
                  ? 'hidden text-xs font-semibold text-[#9B5672] lg:block'
                  : 'hidden text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase lg:block'
              }
            >
              {group.label}
            </h3>
            <div
              data-filter-preset-grid="true"
              className={`grid grid-cols-2 gap-2 sm:grid-cols-4 ${
                isReviewing ? 'lg:grid-cols-2' : 'md:grid-cols-2'
              }`}
            >
              {group.presets.map((preset) => {
                const isSelected = presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={areFilterControlsLocked}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectPreset(preset.id)}
                    className={
                      isMemeReview
                        ? `flex min-h-11 min-w-0 flex-col overflow-hidden rounded-[12px] text-left text-xs text-[#6B1B3D] ${PRESS_FX} ${
                            isSelected
                              ? 'border-[1.5px] border-[#C43670] bg-[#FBF4EB] font-bold shadow-[0_1px_0_rgba(196,54,112,0.3)]'
                              : 'border border-[#9B5672]/22 bg-[#FBF4EB]/65 font-medium hover:border-[#9B5672]/50 hover:bg-[#FBF4EB] disabled:hover:bg-[#FBF4EB]/65'
                          }`
                        : `flex min-h-11 min-w-0 flex-col overflow-hidden rounded-[16px] border-2 text-left text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                            isSelected
                              ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                              : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                          }`
                    }
                  >
                    <span
                      className={`relative block h-14 w-full bg-[#1E1E20] sm:h-12 ${
                        isMemeReview ? 'border-b border-[#9B5672]/20' : 'border-b-2 border-[#C43670]/40'
                      }`}
                    >
                      <FilterSwatchPreview
                        presetId={preset.id}
                        intensity={isSelected ? intensity : swatchPreviewIntensity}
                        previewUrl={captured?.swatchPreviewUrl ?? captured?.previewUrl ?? null}
                      />
                      {isSelected ? (
                        <span
                          data-selected-check="true"
                          aria-hidden="true"
                          className={`absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FBF4EB] text-[#6B1B3D] ${
                            isMemeReview ? 'border border-[#C43670]' : 'border-2 border-[#C43670]'
                          }`}
                        >
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`block w-full px-2 py-1.5 text-center text-xs leading-tight text-[#6B1B3D] lg:text-left ${
                        isMemeReview ? (isSelected ? 'font-bold' : 'font-medium') : 'font-bold'
                      }`}
                    >
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      </div>

      {(isReviewing && presetId !== 'original') ||
      (!isReviewing &&
        (presetId !== 'original' || (!isMemeMode && (accessory !== 'off' || captured?.cleanPreview)))) ? (
        <div
          data-filter-intensity-section="true"
          className={`space-y-2 pt-3 ${
            isMemeReview ? 'border-t border-[#9B5672]/20' : 'border-t-2 border-[#C43670]/25'
          }`}
        >
          {presetId !== 'original' ? (
            <>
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
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[14px] px-2 text-xs font-extrabold text-[#6B1B3D] underline decoration-2 underline-offset-2 transition-colors hover:bg-[#FBC2D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:opacity-55"
                    >
                      Reset
                    </button>
                  ) : null}
                  <span className="font-extrabold tabular-nums text-[#6B1B3D]">{intensity}%</span>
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
                className="min-h-11 w-full cursor-pointer accent-[#C43670] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55"
              />
            </>
          ) : null}
          {!isReviewing ? renderCompareOriginalButton({ className: 'w-full' }) : null}
        </div>
      ) : null}
    </div>
  );

  const quickStartLabel = formatQuickStartLabel(savedSetupPrefs, boothMode);

  return (
    <div className="space-y-3 text-[#6B1B3D] lg:space-y-4">
      <canvas ref={rawCanvasRef} className="hidden" aria-hidden="true" />
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
      <div
        aria-hidden="true"
        data-shutter-flash={isShutterFlashing ? 'active' : 'idle'}
        className={`pointer-events-none fixed inset-0 z-[60] bg-[#FBF4EB] transition-opacity duration-150 ease-out motion-reduce:hidden ${
          isShutterFlashing ? 'opacity-85' : 'opacity-0'
        }`}
      />

      {boothStage === 'setup' ? (
        isTogetherBoothOpen ? (
          <TogetherHostLobby
            onBack={() => {
              setIsTogetherBoothOpen(false);
              onModeChange?.(boothMode);
            }}
          />
        ) : (
        <>
          <div aria-live="polite" aria-atomic="true" className="sr-only">
            {countdownAnnouncement}
          </div>
          <BoothSetupWizard
            mode={boothMode}
            accessory={accessory}
            onAccessoryChange={setAccessory}
            playersMode={memePlayersMode}
            showDuoGuide={showDuoGuide}
            shotCount={memeShotCount}
            picSource={wizardPicSource}
            pickedPics={plannedMemeQueue}
            countdownSec={countdownSec}
            initialStepId={setupInitialStepId}
            systemMemes={systemMemes}
            selectedPackId={selectedMemePackId}
            onSelectedPackIdChange={handleSelectedMemePackChange}
            customMemes={customMemes}
            onAddCustomMemes={handleAddCustomMemes}
            onRemoveCustomMeme={handleRemoveCustomMeme}
            onClearCustomMemes={handleClearCustomMemes}
            onSaveUploadsAsAlbum={handleSaveUploadsAsAlbum}
            saveUploadsAlbumState={saveUploadsAlbumState}
            albums={availableAlbums}
            selectedMemeAlbumId={selectedMemeAlbumId}
            onSelectMemeAlbum={handleSelectMemeAlbum}
            albumMemes={albumMemePhotos}
            libraryMemes={libraryMemes}
            onLibraryMemesLoaded={handleLibraryMemesLoaded}
            chosenMemeIds={chosenMemeIds}
            onToggleChosenMeme={handleToggleChosenMeme}
            onClearChosenMix={handleClearChosenMix}
            quickStartLabel={quickStartLabel}
            isEditingExistingSession={hasEnteredCaptureOnce}
            setupNotice={boothNotice}
            onDismissSetupNotice={handleDismissBoothNotice}
            onSelectMode={handleSwitchBoothMode}
            onSelectPlayersMode={handleMemePlayersModeChange}
            onSelectDuoGuide={(nextGuide) => {
              hasUserEditedSetupRef.current = true;
              setShowDuoGuide(Boolean(nextGuide));
            }}
            onSelectShotCount={handleMemeShotCountChange}
            onSelectPicSource={(nextSource) => {
              hasUserEditedSetupRef.current = true;
              handleWizardSelectPicSource(nextSource);
            }}
            onSelectPickedPics={handleWizardSelectPickedPics}
            onSelectCountdown={(nextSec) => {
              hasUserEditedSetupRef.current = true;
              setCountdownSec(nextSec);
            }}
            onCompleteSetup={handleCompleteGuidedSetup}
            onQuickStart={handleQuickStartFromSetup}
            onResumeCamera={hasEnteredCaptureOnce ? handleResumeCameraFromSetup : undefined}
            onOpenTogetherBooth={() => {
              setIsTogetherBoothOpen(true);
              onModeChange?.('together');
            }}
          />
        </>
        )
      ) : !isReviewing ? (
        <BoothFullscreenCaptureStage
          isMemeMode={isMemeMode}
          memePlayersMode={memePlayersMode}
          memeStripMode={memeStripMode}
          showMemeSplitStage={showMemeSplitStage}
          cameraStatus={cameraStatus}
          stageStatusPill={stageStatusPill}
          isDeckLoading={isDeckLoading}
          isCountdownActive={isCountdownActive}
          activeCountdown={activeCountdown}
          isStripRunning={isStripRunning}
          isCaptureHudActive={isCaptureHudActive}
          isBoothModeLocked={isBoothModeLocked}
          areCameraControlsLocked={areCameraControlsLocked}
          areMemeSetupControlsLocked={areMemeSetupControlsLocked}
          countdownSec={countdownSec}
          mirrored={mirrored}
          showCameraSwitchButton={showCameraSwitchButton}
          cameraSwitchLabel={cameraSwitchLabel}
          nextWebcamDeviceLabel={nextWebcamDevice?.label ?? null}
          presetId={presetId}
          viewfinderFilterPillText={viewfinderFilterPillText}
          activeAccessoryLabel={activeAccessoryLabel}
          memeShotCount={memeShotCount}
          deckScope={deckScope}
          deckScopeLabel={deckScopeLabel}
          activeMemeDeck={activeMemeDeck}
          activeReferenceMeme={activeReferenceMeme}
          isSpinningMeme={isSpinningMeme}
          shuffleMix={shuffleMixState}
          isShuffleSettling={isShuffleSettling}
          memeStripSession={memeStripSession}
          retakingShotIndex={retakingShotIndex}
          liveQueuePreview={liveQueuePreview}
          focusedQueueSlot={focusedQueueSlot}
          shutterBtnRef={shutterBtnRef}
          shutterAriaLabel={shutterAriaLabel}
          shutterCaptionText={shutterCaptionText}
          activeCaptureDrawer={activeCaptureDrawer}
          drawerContainerRef={drawerContainerRef}
          drawerCloseBtnRef={drawerCloseBtnRef}
          drawerReturnFocusRef={drawerReturnFocusRef}
          poseTriggerRef={poseTriggerRef}
          filtersTriggerRef={filtersTriggerRef}
          isTimerPopoverOpen={isTimerPopoverOpen}
          isSessionSetupOpen={isSessionSetupOpen}
          isHelpOpen={isBoothHelpOpen}
          timerContainerRef={timerContainerRef}
          timerTriggerRef={timerTriggerRef}
          boothNotice={boothNotice}
          countdownAnnouncement={countdownAnnouncement}
          viewfinderElement={liveCameraElement}
          countdownHudElement={countdownHudElement}
          sessionSetupTriggerElement={sessionSetupTriggerElement}
          sessionSetupOverlayElement={sessionSetupOverlayElement}
          filtersPanelElement={filtersControlsContent}
          memePickerElement={memePickerElement}
          onEditSetup={handleOpenEditSetup}
          onExitBooth={
            typeof (onExitBooth ?? onViewInLibrary) === 'function'
              ? handleExitBoothToLibrary
              : undefined
          }
          onOpenDrawer={(kind, triggerEl) => {
            if (activeCaptureDrawer === kind) {
              closeCaptureDrawer({ restoreFocus: true });
            } else {
              openCaptureDrawer(kind, triggerEl);
            }
          }}
          onCloseDrawer={closeCaptureDrawer}
          onToggleTimerPopover={() => {
            setActiveCaptureDrawer(null);
            setIsSessionSetupOpen(false);
            setIsTimerPopoverOpen((prev) => !prev);
          }}
          onCloseTimerPopover={() => setIsTimerPopoverOpen(false)}
          onSelectTimer={handleSelectTimerFromPopover}
          onToggleMirror={handleToggleMirror}
          onSwitchCamera={handleSwitchCamera}
          onCaptureClick={handleCaptureClick}
          onRandomMeme={handleRandomMeme}
          onSelectQuickPose={(pose) => handleSelectMeme(pose)}
          onSelectQueueSlot={handleSelectQueueSlot}
          onCancelSingleShotRetake={handleCancelSingleShotRetake}
          onOpenUploadTab={(event) => {
            setMemeBrowseTab('uploads');
            openCaptureDrawer('deck', event?.currentTarget ?? null);
          }}
          onUseBuiltinDeck={() => handleDeckScopeChange('builtin')}
          onDismissNotice={handleDismissBoothNotice}
          onOpenHelp={openBoothHelp}
        />
      ) : (
        <>
          <div aria-live="polite" aria-atomic="true" className="sr-only">
            {countdownAnnouncement}
          </div>

          <h2 className="sr-only">Photo Booth</h2>

          <div
            data-review-layout="true"
            className={`grid grid-cols-1 ${
              showFiltersPanel
                ? isMemeReview
                  ? 'gap-0 rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] shadow-[0_4px_0_#C43670] lg:h-[calc(100dvh-var(--app-header-height,68px)-48px)] lg:max-h-[860px] lg:min-h-[420px] lg:grid-cols-[minmax(0,1fr)_minmax(360px,410px)] lg:items-stretch lg:overflow-hidden'
                  : 'gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(350px,420px)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-5'
                : 'mx-auto max-w-4xl gap-3 sm:gap-4'
            }`}
          >
            {/* Left Photo Stage Column (fills viewport-locked Folio on desktop; sticky on mobile) */}
            <div
              className={
                isMemeReview && showFiltersPanel
                  ? 'min-w-0 rounded-t-[22px] bg-[#FBF4EB] lg:col-start-1 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:rounded-l-[22px] lg:rounded-tr-none lg:border-r lg:border-[#C43670]/25'
                  : 'contents'
              }
            >
              {/* Sticky Mobile Preview / Full-Height Desktop Stage + Quiet Stage Specs */}
              <div
                data-review-preview-sticky="true"
                className={`sticky top-[var(--app-header-height,66px)] z-[15] min-w-0 sm:top-[var(--app-header-height,82px)] [@media(max-height:540px)]:static [@media(max-height:540px)]:pt-0 ${
                  isMemeReview
                    ? 'space-y-1.5 rounded-t-[22px] border-b border-[#C43670]/20 bg-[#FBF4EB] px-3 pt-2 pb-1.5 lg:static lg:z-auto lg:flex lg:h-full lg:min-h-0 lg:flex-1 lg:flex-col lg:space-y-1.5 lg:rounded-none lg:rounded-tl-[22px] lg:border-b-0 lg:bg-transparent lg:px-3 lg:pt-2.5 lg:pb-2'
                    : 'space-y-2 bg-[#FBF4EB] pt-2 pb-1 lg:static lg:z-auto lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:space-y-3 lg:bg-transparent lg:pt-0 lg:pb-0'
                }`}
              >
                {reviewViewfinderElement}

                {isMemeReview && captured ? (
                  <div
                    data-review-stage-meta="true"
                    className="flex shrink-0 flex-wrap items-center justify-between gap-2 pt-0.5 pl-1 text-[11px] font-medium tabular-nums text-[#9B5672]"
                  >
                    <span data-capture-specs="true">{captureSpecsLabel}</span>
                    <div className="inline-flex items-center gap-1.5">
                      {showFiltersPanel && canCompareInReview ? (
                        <span
                          data-review-compare-bar="true"
                          data-review-reveal="true"
                          className="inline-flex"
                        >
                          {renderCompareOriginalButton({
                            disabled: areFilterControlsLocked || !canCompareInReview,
                            compact: true,
                            className: 'shrink-0',
                          })}
                        </span>
                      ) : null}
                      <button
                        ref={previewZoomTriggerRef}
                        type="button"
                        data-review-zoom-trigger="true"
                        aria-haspopup="dialog"
                        aria-expanded={isPreviewZoomOpen}
                        aria-controls="booth-review-zoom-dialog"
                        aria-label="Zoom — view full-size preview"
                        onClick={() => changeSurface('zoom', () => setIsPreviewZoomOpen(true))}
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#6B1B3D] hover:bg-[#FBD9E5]/65 ${PRESS_FX}`}
                      >
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Zoom</span>
                      </button>
                    </div>
                  </div>
                ) : null}

                {!isMemeReview && captured && showFiltersPanel ? (
                  <div
                    data-review-compare-bar="true"
                    className={
                      isMemeReview
                        ? 'flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#9B5672]/30 bg-[#FBD9E5]/55 px-3 py-1.5 text-xs'
                        : 'flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[#C43670]/70 bg-[#FBD9E5] px-3 py-2 text-xs'
                    }
                  >
                    <span className="min-w-0 font-bold text-[#6B1B3D]">
                      {isComparingOriginal
                        ? 'Showing original capture'
                        : presetId !== 'original'
                          ? activeFilterSummary
                          : !captured.isMemeChallenge && captured.cleanPreview
                            ? 'Prop applied · Compare with clean original'
                            : 'Apply a filter to compare with original'}
                    </span>
                    {renderCompareOriginalButton({
                      disabled: areFilterControlsLocked || !canCompareInReview,
                      className: 'shrink-0',
                    })}
                  </div>
                ) : null}

                {!isMemeReview ? reviewNoticeElement : null}
              </div>
            </div>

            {/* Right Review Column Wrapper (internally scrollable joined Folio rail on desktop) */}
            <div
              data-review-sidebar={isMemeReview ? 'true' : undefined}
              className={
                isMemeReview
                  ? 'flex min-w-0 flex-col rounded-b-[22px] bg-[#FBD9E5]/25 overflow-x-clip lg:col-start-2 lg:my-0.5 lg:mr-1 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:rounded-r-[20px] lg:rounded-bl-none'
                  : 'contents'
              }
            >
              {/* Action & Album Deck */}
              <div
                data-booth-controls-deck="true"
                className={
                  isMemeReview
                    ? isMemeReviewPanelOpen
                      ? 'min-w-0 shrink-0 lg:hidden'
                      : 'min-w-0 shrink-0'
                    : 'min-w-0 space-y-2.5 sm:space-y-3 lg:col-start-2 lg:row-start-1'
                }
              >
                {captured ? (
                  <div
                    data-review-primary-card={isMemeReview ? 'true' : undefined}
                    className={
                      isMemeReview
                        ? 'relative z-[2] space-y-2.5 border-b-2 border-[#C43670]/45 bg-[#FBD9E5] p-3.5 shadow-[0_3px_0_rgba(196,54,112,0.16)] sm:px-4 sm:py-3.5 lg:rounded-tr-[20px]'
                        : 'space-y-3 rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] p-3.5'
                    }
                  >
                    <div
                      className={`flex justify-between gap-2 text-xs ${
                        isMemeReview
                          ? 'items-center'
                          : 'flex-wrap items-center border-b border-[#C43670]/25 pb-2.5'
                      }`}
                    >
                      {isMemeReview ? (
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <h2
                            data-review-reveal-heading="true"
                            className="bs-font-display text-base leading-tight font-bold tracking-tight text-[#6B1B3D] sm:text-lg"
                          >
                            {memeReviewHeadingText}
                          </h2>
                          {savedPhoto ? (
                            <span
                              key={hasUnsavedMemeEditsAfterSave ? 'dirty' : 'saved'}
                              data-review-saved-cue="true"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B1B3D]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                              <span>
                                {hasUnsavedMemeEditsAfterSave
                                  ? 'New edits unsaved'
                                  : 'Saved to library'}
                              </span>
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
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
                                  ? 'Saved. You have new edits to download or save as a copy.'
                                  : 'Saved to library'}
                              </span>
                            </span>
                          ) : null}
                        </div>
                      )}
                      <button
                        type="button"
                        data-booth-help-trigger="true"
                        aria-haspopup="dialog"
                        aria-expanded={isBoothHelpOpen}
                        aria-label="Help: booth guide"
                        title="Photo Booth Guide"
                        onClick={(event) => openBoothHelp(event.currentTarget)}
                        className={
                          isMemeReview
                            ? `inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#FBF4EB]/80 ${PRESS_FX}`
                            : `inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`
                        }
                      >
                        <HelpCircle
                          className={
                            isMemeReview
                              ? 'h-4 w-4 text-[#6B1B3D]'
                              : 'h-4 w-4 text-[#C43670]'
                          }
                          aria-hidden="true"
                        />
                        {!isMemeReview ? <span>Help</span> : null}
                      </button>
                    </div>

                  {/* Primary Save & Album Row (mobile Meme Review elevates Save + Retake and collapses Album; desktop preserves inline layout) */}
                  <div
                    data-review-primary-row="true"
                    className={isMemeReview ? 'flex flex-col gap-2' : 'space-y-2.5'}
                  >
                    <div
                      className={
                        isMemeReview
                          ? 'flex flex-col gap-2'
                          : 'flex flex-wrap items-end gap-2'
                      }
                    >
                      <div
                        className={
                          isMemeReview
                            ? 'order-2 space-y-2 lg:order-2'
                            : 'min-w-0 flex-1'
                        }
                      >
                        {isMemeReview ? (
                          <button
                            type="button"
                            data-mobile-review-disclosure="album"
                            aria-label="Album options"
                            aria-expanded={isMobileAlbumExpanded}
                            aria-controls={`${sidebarTabsBaseId}-mobile-album`}
                            onClick={() => {
                              if (isCreatingAlbum) {
                                changeSurface(
                                  'disclosure',
                                  () => {
                                    setIsCreatingAlbum(false);
                                    setCreateAlbumError('');
                                    setMobileReviewSection(null);
                                  },
                                  { backwards: true, selector: `#${sidebarTabsBaseId}-mobile-album` }
                                );
                              } else {
                                toggleMobileReviewSection('album');
                              }
                            }}
                            className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] border px-3 py-1.5 text-left text-xs font-semibold text-[#6B1B3D] shadow-[0_2px_0_rgba(196,54,112,0.18)] ${PRESS_FX} ${
                              isMobileAlbumExpanded
                                ? 'border-[#C43670] bg-[#F3CC97]/55'
                                : 'border-[#C43670]/45 bg-[#FBF4EB] hover:border-[#C43670]'
                            }`}
                          >
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <FolderPlus
                                className="h-4 w-4 shrink-0 text-[#C43670]"
                                aria-hidden="true"
                              />
                              <span className="shrink-0 text-[#9B5672]">Album</span>
                              <span className="truncate font-bold text-[#6B1B3D]">
                                {selectedAlbumObj ? selectedAlbumObj.title : 'Library Only'}
                              </span>
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[#6B1B3D] transition-transform duration-150 ${
                                isMobileAlbumExpanded ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        ) : null}

                        <div
                          id={isMemeReview ? `${sidebarTabsBaseId}-mobile-album` : undefined}
                          className={
                            isMemeReview
                              ? isMobileAlbumExpanded
                                ? 'space-y-2.5 pt-1.5'
                                : 'hidden space-y-2.5'
                              : undefined
                          }
                        >
                          <div
                            data-review-album-controls="true"
                            className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
                          >
                            {availableAlbums.length > 0 ? (
                              <div className="min-w-[140px] flex-1 space-y-1">
                                <label
                                  htmlFor={albumSelectId}
                                  className={
                                    isMemeReview
                                      ? 'block text-xs font-semibold text-[#6B1B3D]'
                                      : 'block text-xs font-extrabold text-[#6B1B3D]'
                                  }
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
                                  className={
                                    isMemeReview
                                      ? 'min-h-11 w-full truncate rounded-[12px] border border-[#9B5672]/35 bg-[#FBF4EB] px-3 py-2 text-base font-medium text-[#6B1B3D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 sm:text-xs'
                                      : 'min-h-11 w-full truncate rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] shadow-[0_2px_0_#C43670] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 sm:text-xs'
                                  }
                                >
                                  <option value="">Library Only</option>
                                  {availableAlbums.map((album) => (
                                    <option key={album.id} value={album.id}>
                                      {album.title}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <span
                                className={
                                  isMemeReview
                                    ? 'inline-flex min-h-11 items-center rounded-[12px] border border-[#9B5672]/30 bg-[#FBF4EB]/85 px-3 text-xs font-medium text-[#6B1B3D]'
                                    : 'inline-flex min-h-11 items-center rounded-[16px] border-2 border-[#C43670]/45 bg-[#FBF4EB] px-3 text-xs font-bold text-[#6B1B3D]'
                                }
                              >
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
                                isMemeReview
                                  ? isCreatingAlbum
                                    ? quietSecondaryBtn(
                                        'border-[#C43670]/55 bg-[#F3CC97] hover:bg-[#FBC2D6] disabled:hover:bg-[#F3CC97]'
                                      )
                                    : GHOST_UTILITY_BTN
                                  : isCreatingAlbum
                                    ? secondaryBtn(
                                        'bg-[#F3CC97] hover:bg-[#FBC2D6] disabled:hover:bg-[#F3CC97]'
                                      )
                                    : SECONDARY_BTN
                              }
                            >
                              <FolderPlus className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                              <span>New Album</span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                                  isMemeReview ? 'text-[#6B1B3D]' : 'text-[#C43670]'
                                } ${
                                  isCreatingAlbum ? 'rotate-180' : ''
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>

                          {isMemeReview &&
                          !hasUnsavedMemeEditsAfterSave &&
                          availableAlbums.length > 0 &&
                          (canAssignSavedPhotoToAlbum || isSelectedAlbumAlreadyAdded) ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {canAssignSavedPhotoToAlbum ? (
                                <button
                                  type="button"
                                  disabled={isPersistBusy || albumAssignStatus === 'assigning'}
                                  onClick={() => void handleAssignSavedPhotoToAlbum()}
                                  className={SECONDARY_BTN}
                                >
                                  <FolderPlus
                                    className="h-3.5 w-3.5 text-[#6B1B3D]"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {hasUnsavedMemeEditsAfterSave
                                      ? saveStatus === 'saving'
                                        ? 'Saving Copy…'
                                        : 'Save Copy to Album'
                                      : albumAssignStatus === 'assigning'
                                        ? 'Adding...'
                                        : 'Add to Album'}
                                  </span>
                                </button>
                              ) : (
                                <span className="inline-flex min-h-11 items-center gap-1 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-xs font-bold text-[#6B1B3D]">
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 text-[#6B1B3D]"
                                    aria-hidden="true"
                                  />
                                  <span>In Album</span>
                                </span>
                              )}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div
                        className={
                          isMemeReview
                            ? 'order-1 flex flex-wrap items-center gap-2 lg:order-1'
                            : 'contents'
                        }
                      >
                        {!savedPhoto ? (
                          <button
                            ref={reviewPrimaryBtnRef}
                            type="button"
                            disabled={isPersistBusy}
                            onClick={() => void handleSaveToVault()}
                            className={`${PRIMARY_BTN} max-w-full flex-1 justify-center ${
                              isMemeReview ? 'shadow-[0_3px_0_#6B1B3D]' : 'sm:flex-initial'
                            }`}
                          >
                            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {saveStatus === 'saving' && !editorLaunchPending
                                ? 'Saving...'
                                : selectedAlbumObj
                                  ? `Save to Library · ${selectedAlbumObj.title}`
                                  : 'Save to Library'}
                            </span>
                          </button>
                        ) : hasUnsavedMemeEditsAfterSave ? (
                          <button
                            ref={reviewPrimaryBtnRef}
                            type="button"
                            disabled={isPersistBusy}
                            onClick={() => void handleSaveToVault()}
                            className={`${PRIMARY_BTN} max-w-full flex-1 justify-center ${
                              isMemeReview ? 'shadow-[0_3px_0_#6B1B3D]' : 'sm:flex-initial'
                            }`}
                          >
                            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {saveStatus === 'saving' && !editorLaunchPending
                                ? 'Saving...'
                                : selectedAlbumObj
                                  ? `Save New Copy · ${selectedAlbumObj.title}`
                                  : 'Save New Copy'}
                            </span>
                          </button>
                        ) : typeof onViewInLibrary === 'function' ? (
                          <button
                            ref={reviewPrimaryBtnRef}
                            type="button"
                            onClick={() => onViewInLibrary(savedPhoto)}
                            className={`${PRIMARY_BTN} flex-1 justify-center ${
                              isMemeReview ? 'shadow-[0_3px_0_#6B1B3D]' : 'sm:flex-initial'
                            }`}
                          >
                            <Images className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>View in Library</span>
                          </button>
                        ) : typeof onOpenInEditor === 'function' ? (
                          <button
                            ref={reviewPrimaryBtnRef}
                            type="button"
                            onClick={() => void handleEditInStudio()}
                            className={`${PRIMARY_BTN} flex-1 justify-center ${
                              isMemeReview ? 'shadow-[0_3px_0_#6B1B3D]' : 'sm:flex-initial'
                            }`}
                          >
                            <Sliders className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Edit in Studio</span>
                          </button>
                        ) : null}

                        {isMemeReview ? (
                          <button
                            ref={retakeBtnRef}
                            type="button"
                            disabled={isPersistBusy}
                            onClick={handleRetakeClick}
                            className={`${QUIET_SECONDARY_BTN} shrink-0`}
                          >
                            {savedPhoto ? (
                              <>
                                <Camera className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                                <span>Take Another</span>
                              </>
                            ) : (
                              <>
                                <RotateCcw
                                  className="h-3.5 w-3.5 text-[#6B1B3D]"
                                  aria-hidden="true"
                                />
                                <span>
                                  {(captured.shotCount || 1) > 1 ? 'Retake All' : 'Retake'}
                                </span>
                              </>
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {!isMemeReview &&
                    availableAlbums.length > 0 &&
                    (canAssignSavedPhotoToAlbum || isSelectedAlbumAlreadyAdded) ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {canAssignSavedPhotoToAlbum ? (
                          <button
                            type="button"
                            disabled={isPersistBusy || albumAssignStatus === 'assigning'}
                            onClick={() => void handleAssignSavedPhotoToAlbum()}
                            className={SECONDARY_BTN}
                          >
                            <FolderPlus className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                            <span>
                              {hasUnsavedMemeEditsAfterSave
                                ? saveStatus === 'saving'
                                  ? 'Saving Copy…'
                                  : 'Save Copy to Album'
                                : albumAssignStatus === 'assigning'
                                  ? 'Adding...'
                                  : 'Add to Album'}
                            </span>
                          </button>
                        ) : (
                          <span className="inline-flex min-h-11 items-center gap-1 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-xs font-bold text-[#6B1B3D]">
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-[#6B1B3D]"
                              aria-hidden="true"
                            />
                            <span>In Album</span>
                          </span>
                        )}
                      </div>
                    ) : null}

                    {isCreatingAlbum ? (
                      <form
                        role="region"
                        aria-label="Create new album"
                        noValidate
                        onSubmit={(event) => void handleCreateInlineAlbum(event)}
                        data-review-reveal="true"
                        className="space-y-3 rounded-[16px] bg-[#FBF4EB] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold text-[#6B1B3D]">New album</p>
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
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[14px] bg-[#FBD9E5] text-[#6B1B3D] transition-colors hover:bg-[#FBC2D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:opacity-55"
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
                              className="min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] placeholder:text-[#9B5672] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 sm:text-xs"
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
                              className="min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 sm:text-xs"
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
                  </div>

                  {/* Export & Secondary Actions Row */}
                  <div
                    data-review-secondary-row="true"
                    className={
                      isMemeReview
                        ? `grid gap-1.5 pt-0.5 ${
                            savedPhoto && hasUnsavedMemeEditsAfterSave && typeof onViewInLibrary === 'function'
                              ? 'grid-cols-2'
                              : typeof onOpenInEditor === 'function' &&
                                  (savedPhoto === null ||
                                    hasUnsavedMemeEditsAfterSave ||
                                    typeof onViewInLibrary === 'function')
                                ? 'grid-cols-3'
                                : 'grid-cols-2'
                          }`
                        : 'flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#C43670]/20 pt-2.5'
                    }
                  >
                    <div className={isMemeReview ? 'contents' : 'flex flex-wrap items-center gap-2'}>
                      {!isMemeReview ? (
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
                      ) : null}

                      <div
                        role="group"
                        aria-label="Export photo"
                        className={
                          isMemeReview
                            ? 'contents'
                            : 'inline-flex items-center rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] p-0.5 shadow-[0_2px_0_#C43670]'
                        }
                      >
                        <button
                          type="button"
                          disabled={isPersistBusy || Boolean(exportBusy)}
                          onClick={() => void handleDownload()}
                          className={
                            isMemeReview
                              ? MEME_ACTION_TILE_BTN
                              : 'inline-flex min-h-11 items-center gap-1.5 rounded-[14px] px-3 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55'
                          }
                        >
                          <Download className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                          <span className="truncate">{exportBusy === 'download' ? 'Saving…' : 'Download'}</span>
                        </button>
                        <span
                          aria-hidden="true"
                          className={
                            isMemeReview
                              ? 'hidden'
                              : 'h-5 w-0.5 shrink-0 rounded-full bg-[#C43670]/30'
                          }
                        />
                        <button
                          type="button"
                          disabled={isPersistBusy || Boolean(exportBusy)}
                          onClick={() => void handleShare()}
                          className={
                            isMemeReview
                              ? MEME_ACTION_TILE_BTN
                              : 'inline-flex min-h-11 items-center gap-1.5 rounded-[14px] px-3 py-2 text-xs font-bold text-[#6B1B3D] transition-colors hover:bg-[#FBD9E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55'
                          }
                        >
                          <Share2 className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                          <span className="truncate">{exportBusy === 'share' ? 'Sharing…' : 'Share'}</span>
                        </button>
                      </div>
                    </div>

                    <div className={isMemeReview ? 'contents' : 'flex flex-wrap items-center gap-2'}>
                      {savedPhoto && hasUnsavedMemeEditsAfterSave && typeof onViewInLibrary === 'function' ? (
                        <button
                          type="button"
                          onClick={() => onViewInLibrary(savedPhoto)}
                          className={isMemeReview ? MEME_ACTION_TILE_BTN : SECONDARY_BTN}
                        >
                          <Images className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                          <span className="truncate">View in Library</span>
                        </button>
                      ) : null}

                      {typeof onOpenInEditor === 'function' &&
                      (savedPhoto === null ||
                        hasUnsavedMemeEditsAfterSave ||
                        typeof onViewInLibrary === 'function') ? (
                        <button
                          type="button"
                          disabled={isPersistBusy}
                          title={
                            savedPhoto
                              ? hasUnsavedMemeEditsAfterSave
                                ? 'Save Copy & Edit in Studio'
                                : 'Edit in Studio'
                              : 'Save & Edit in Studio'
                          }
                          onClick={() => void handleEditInStudio()}
                          className={isMemeReview ? MEME_ACTION_TILE_BTN : SECONDARY_BTN}
                        >
                          {isMemeReview ? (
                            <PenLine className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                          ) : (
                            <Sliders className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                          )}
                          <span className="truncate">
                            {isMemeReview
                              ? editorLaunchPending
                                ? 'Opening…'
                                : 'Full Editor'
                              : savedPhoto
                                ? hasUnsavedMemeEditsAfterSave
                                  ? editorLaunchPending
                                    ? 'Saving & Opening...'
                                    : 'Save Copy & Edit'
                                  : 'Edit in Studio'
                                : editorLaunchPending
                                  ? 'Saving & Opening...'
                                  : 'Save & Edit in Studio'}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {confirmingRetake && hasUnsavedCapture ? (
                    <div
                      role="alert"
                      data-review-reveal="true"
                      className="flex flex-wrap items-center justify-between gap-2.5 border-t-2 border-[#C43670]/25 pt-3 text-xs font-semibold text-[#6B1B3D]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <AlertCircle
                          className="h-4 w-4 shrink-0 text-[#6B1B3D]"
                          aria-hidden="true"
                        />
                        <span>
                          {hasUnsavedMemeEditsAfterSave
                            ? 'Discard your unsaved edits?'
                            : captured.isMemeChallenge && (captured.shotCount || 1) > 1
                              ? `Discard all ${captured.shotCount} shots? They haven't been saved to your library yet.`
                              : "Discard this photo? It hasn't been saved to your library yet."}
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
              ) : null}

              {!isMemeReview ? (
                <p
                  data-privacy-cue="true"
                  className="flex items-center justify-center gap-1.5 px-1 text-center text-xs font-semibold text-[#6B1B3D] sm:justify-start"
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                  <span>Camera stays on your device. Downloads strip GPS.</span>
                </p>
              ) : null}
            </div>

            {/* Unified Recessed Lower Drawer for Meme Review (notices, shot retakes, customize & filters) */}
            <div
              data-review-recessed-panel={isMemeReview ? 'true' : undefined}
              className={
                isMemeReview
                  ? `flex min-w-0 flex-1 flex-col shadow-[inset_0_3px_0_rgba(155,86,114,0.16)] ${
                      isMemeReviewPanelOpen ? 'lg:h-full lg:min-h-0' : 'pb-2 lg:pb-3'
                    }`
                  : 'contents'
              }
            >
            {isMemeReview && reviewNoticeElement ? (
              <div className={`px-3.5 pt-2.5 ${isMemeReviewPanelOpen ? 'lg:hidden' : ''}`}>
                {reviewNoticeElement}
              </div>
            ) : null}

            {/* Dedicated Multi-Shot Retake Section (integrated compartment in recessed lower drawer) */}
            {hasMultiShotRetake ? (
              <section
                data-review-shots-panel="true"
                aria-label="Retake individual shots"
                className={`overflow-hidden border-b border-[#C43670]/15 ${
                  isMemeReviewPanelOpen ? 'lg:hidden' : ''
                }`}
              >
                <button
                  type="button"
                  data-mobile-review-disclosure="shots"
                  aria-label="Retake a shot options"
                  aria-expanded={mobileReviewSection === 'shots'}
                  aria-controls={`${sidebarTabsBaseId}-mobile-shots`}
                  onClick={() => toggleMobileReviewSection('shots')}
                  className={`flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-[#6B1B3D] transition-colors lg:hidden ${
                    mobileReviewSection === 'shots'
                      ? 'bg-[#FBD9E5]/45'
                      : 'bg-transparent hover:bg-[#FBD9E5]/45'
                  } focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C43670]`}
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <RotateCcw className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
                    <span>Retake a shot</span>
                  </span>
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <span className="text-xs font-medium tabular-nums text-[#9B5672]">
                      {capturedMemeShots.length} shots
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#6B1B3D] transition-transform duration-150 ${
                        mobileReviewSection === 'shots' ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                <div className="hidden items-center justify-between gap-2 px-4 pt-2.5 pb-1 lg:flex">
                  <h3 className="text-xs font-semibold text-[#9B5672]">
                    Retake a shot
                  </h3>
                  <span className="text-xs font-medium tabular-nums text-[#9B5672]">
                    {capturedMemeShots.length} shots
                  </span>
                </div>

                <div
                  id={`${sidebarTabsBaseId}-mobile-shots`}
                  className={`${
                    mobileReviewSection === 'shots'
                      ? 'block border-t border-[#C43670]/15 p-3'
                      : 'hidden'
                  } lg:block lg:border-t-0 lg:px-2.5 lg:pb-2`}
                >
                  <MemeRetakeShotsPanel
                    shots={capturedMemeShots}
                    onRetakeShot={handleStartSingleShotRetake}
                    disabled={isPersistBusy}
                  />
                </div>
              </section>
            ) : null}

            {showFiltersPanel ? (
              <aside
                aria-label={
                  showMemeReviewTabsInSidebar ? 'Meme Strip Inspector' : 'Photo Booth filters'
                }
                className={
                  isMemeReview
                    ? 'flex min-w-0 flex-1 flex-col lg:min-h-0'
                    : 'flex min-w-0 flex-col overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] lg:sticky lg:top-[calc(var(--app-header-height,82px)+12px)] lg:col-start-2 lg:row-start-2 lg:max-h-[calc(100dvh-var(--app-header-height,82px)-24px)] lg:self-start'
                }
              >
                <div
                  data-review-tabs-bar={showMemeReviewTabsInSidebar ? '' : undefined}
                  className={
                    showMemeReviewTabsInSidebar
                      ? `hidden shrink-0 flex-col gap-2 bg-transparent px-3.5 lg:flex ${
                          isMemeReviewPanelOpen ? 'py-2' : 'pt-3 pb-2'
                        }`
                      : 'flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#C43670]/30 bg-[#FBD9E5] px-3.5 py-2.5'
                  }
                >
                  {showMemeReviewTabsInSidebar ? (
                    <>
                      {!isMemeReviewPanelOpen && !hasMultiShotRetake ? (
                        <p className="px-0.5 text-[11px] font-bold tracking-wide text-[#9B5672]">
                          Style &amp; Look
                        </p>
                      ) : null}
                      <div
                        role="tablist"
                        aria-label="Meme review inspector"
                        onKeyDown={(event) =>
                          handleTablistKeyDown(
                            event,
                            ['customize', 'filters'],
                            memeReviewSidebarTab ?? 'customize',
                            handleSelectMemeReviewTab
                          )
                        }
                        className={`grid w-full ${
                          !isMemeReviewPanelOpen && !hasMultiShotRetake
                            ? 'grid-cols-1 gap-2'
                            : 'grid-cols-2 gap-1.5'
                        }`}
                      >
                        <button
                          id={`${sidebarTabsBaseId}-tab-customize`}
                          data-tab-id="customize"
                          type="button"
                          role="tab"
                          aria-label="Frame & Layout"
                          aria-selected={memeReviewSidebarTab === 'customize'}
                          aria-expanded={memeReviewSidebarTab === 'customize'}
                          aria-controls={`${sidebarTabsBaseId}-panel`}
                          tabIndex={
                            memeReviewSidebarTab === 'customize' || memeReviewSidebarTab === null
                              ? 0
                              : -1
                          }
                          onClick={() => handleSelectMemeReviewTab('customize')}
                          className={`inline-flex min-h-11 items-center justify-between gap-2 rounded-[14px] border text-left text-xs ${PRESS_FX} ${
                            !isMemeReviewPanelOpen && !hasMultiShotRetake ? 'px-3 py-2.5' : 'px-3 py-1.5'
                          } ${
                            memeReviewSidebarTab === 'customize'
                              ? 'border-[#C43670] bg-[#FBF4EB] font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670]'
                              : 'border-[#C43670]/35 bg-[#FBF4EB] font-semibold text-[#6B1B3D] shadow-[0_2px_0_rgba(196,54,112,0.18)] hover:border-[#C43670] hover:bg-[#FBF4EB]'
                          }`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={
                                !isMemeReviewPanelOpen && !hasMultiShotRetake
                                  ? 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#FBD9E5] text-[#C43670]'
                                  : 'inline-flex shrink-0 items-center text-[#C43670]'
                              }
                            >
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-bold text-[#6B1B3D]">
                                Frame &amp; Layout
                              </span>
                              {!isMemeReviewPanelOpen && !hasMultiShotRetake ? (
                                <span
                                  aria-hidden="true"
                                  className="block truncate text-[11px] font-medium text-[#9B5672]"
                                >
                                  {activeMemeLayoutLabel} · {activeMemeFrameLabel}
                                </span>
                              ) : null}
                            </span>
                          </span>
                          {!isMemeReviewPanelOpen ? (
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-[#9B5672]"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className={`h-3.5 w-3.5 shrink-0 text-[#6B1B3D] transition-transform duration-150 motion-reduce:transition-none ${
                                memeReviewSidebarTab === 'customize' ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        <button
                          id={`${sidebarTabsBaseId}-tab-filters`}
                          data-tab-id="filters"
                          type="button"
                          role="tab"
                          aria-label="Filters"
                          aria-selected={memeReviewSidebarTab === 'filters'}
                          aria-expanded={memeReviewSidebarTab === 'filters'}
                          aria-controls={`${sidebarTabsBaseId}-panel`}
                          tabIndex={memeReviewSidebarTab === 'filters' ? 0 : -1}
                          onClick={() => handleSelectMemeReviewTab('filters')}
                          className={`inline-flex min-h-11 items-center justify-between gap-2 rounded-[14px] border text-left text-xs ${PRESS_FX} ${
                            !isMemeReviewPanelOpen && !hasMultiShotRetake ? 'px-3 py-2.5' : 'px-3 py-1.5'
                          } ${
                            memeReviewSidebarTab === 'filters'
                              ? 'border-[#C43670] bg-[#FBF4EB] font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670]'
                              : 'border-[#C43670]/35 bg-[#FBF4EB] font-semibold text-[#6B1B3D] shadow-[0_2px_0_rgba(196,54,112,0.18)] hover:border-[#C43670] hover:bg-[#FBF4EB]'
                          }`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={
                                !isMemeReviewPanelOpen && !hasMultiShotRetake
                                  ? 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#FBD9E5] text-[#C43670]'
                                  : 'inline-flex shrink-0 items-center text-[#C43670]'
                              }
                            >
                              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-bold text-[#6B1B3D]">
                                Filters
                              </span>
                              {!isMemeReviewPanelOpen && !hasMultiShotRetake ? (
                                <span
                                  aria-hidden="true"
                                  className="block truncate text-[11px] font-medium tabular-nums text-[#9B5672]"
                                >
                                  {activeFilterSummary}
                                </span>
                              ) : null}
                            </span>
                          </span>
                          {!isMemeReviewPanelOpen ? (
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-[#9B5672]"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className={`h-3.5 w-3.5 shrink-0 text-[#6B1B3D] transition-transform duration-150 motion-reduce:transition-none ${
                                memeReviewSidebarTab === 'filters' ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex w-full items-center justify-between gap-2 py-0.5">
                      <div className="flex items-center gap-2">
                        {showClassicSavedFilterSummary ? (
                          <CheckCircle2 className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                        ) : (
                          <Sliders className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                        )}
                        <h2 className="text-base font-extrabold tracking-wide text-[#6B1B3D]">
                          {showClassicSavedFilterSummary ? 'Saved Filter' : 'Photo Filters'}
                        </h2>
                      </div>
                      {!showClassicSavedFilterSummary ? (
                        <span className="rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]">
                          {activeFilterSummary}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                <div
                  data-review-inspector-scroll="true"
                  className={
                    isMemeReview
                      ? isMemeReviewPanelOpen
                        ? 'lg:flex lg:min-h-0 lg:flex-1 lg:flex-col'
                        : undefined
                      : 'lg:min-h-0 lg:flex-1 lg:overflow-y-auto'
                  }
                >
                  {showMemeReviewTabsInSidebar ? (
                    <div
                      className={`divide-y divide-[#C43670]/15 lg:divide-y-0 ${
                        isMemeReviewPanelOpen ? 'lg:flex lg:min-h-0 lg:flex-1 lg:flex-col' : ''
                      }`}
                    >
                      <div
                        data-review-panel-collapse={isMemeReviewPanelOpen ? 'open' : 'closed'}
                        aria-hidden={!isMemeReviewPanelOpen || undefined}
                        inert={!isMemeReviewPanelOpen || undefined}
                        className={
                          isMemeReviewPanelOpen
                            ? 'hidden lg:flex lg:min-h-0 lg:flex-1 lg:flex-col'
                            : 'hidden'
                        }
                      >
                        {isMemeReviewPanelOpen && renderedMemeReviewTab ? (
                          <div
                            id={`${sidebarTabsBaseId}-panel`}
                            data-review-panel-card=""
                            role="tabpanel"
                            aria-labelledby={
                              renderedMemeReviewTab === 'customize'
                                ? `${sidebarTabsBaseId}-tab-customize`
                                : `${sidebarTabsBaseId}-tab-filters`
                            }
                            className="mx-3.5 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[16px] border border-[#C43670]/30 bg-[#FBF4EB]/85"
                          >
                            <div
                              data-review-panel-body=""
                              className="min-h-0 flex-1 overflow-x-clip overflow-y-auto"
                            >
                              {renderedMemeReviewTab === 'customize' ? (
                                <div className="px-3.5 py-3">
                                  <MemeReviewControls
                                    shots={capturedMemeShots}
                                    playersMode={memePlayersMode}
                                    layout={resolvedMemeLayout}
                                    onLayoutChange={setMemeLayout}
                                    frameTheme={memeFrameTheme}
                                    onFrameThemeChange={setMemeFrameTheme}
                                    showCaptions={showMemeCaptions}
                                    onShowCaptionsChange={setShowMemeCaptions}
                                    disabled={isPersistBusy}
                                  />
                                </div>
                              ) : (
                                filtersControlsContent
                              )}
                            </div>
                            <div className="mt-auto shrink-0">
                              <MemeReviewPanelActions
                                onCancel={handleCancelMemeReviewPanel}
                                onDone={handleDoneMemeReviewPanel}
                                disabled={isPersistBusy}
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>

                      <div className="lg:hidden">
                        <button
                          type="button"
                          data-mobile-review-disclosure="customize"
                          aria-label="Frame & Layout options"
                          aria-expanded={mobileReviewSection === 'customize'}
                          aria-controls={`${sidebarTabsBaseId}-mobile-customize`}
                          onClick={() => toggleMobileReviewSection('customize')}
                          className={`flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-[#6B1B3D] transition-colors ${
                            mobileReviewSection === 'customize'
                              ? 'bg-[#FBD9E5]/45'
                              : 'bg-transparent hover:bg-[#FBD9E5]/45'
                          } focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C43670]`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <Sparkles
                              className="h-4 w-4 shrink-0 text-[#6B1B3D]"
                              aria-hidden="true"
                            />
                            <span>Frame &amp; Layout</span>
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span className="max-w-[145px] truncate text-xs font-medium text-[#9B5672]">
                              {activeMemeLayoutLabel} · {activeMemeFrameLabel}
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[#6B1B3D] transition-transform duration-150 ${
                                mobileReviewSection === 'customize' ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </span>
                        </button>

                        {mobileReviewSection === 'customize' ? (
                          <div
                            id={`${sidebarTabsBaseId}-mobile-customize`}
                            className="border-t border-[#9B5672]/20"
                          >
                            <div className="px-3.5 py-2.5">
                              <MemeReviewControls
                                shots={capturedMemeShots}
                                playersMode={memePlayersMode}
                                layout={resolvedMemeLayout}
                                onLayoutChange={setMemeLayout}
                                frameTheme={memeFrameTheme}
                                onFrameThemeChange={setMemeFrameTheme}
                                showCaptions={showMemeCaptions}
                                onShowCaptionsChange={setShowMemeCaptions}
                                disabled={isPersistBusy}
                              />
                            </div>
                            <MemeReviewPanelActions
                              onCancel={handleCancelMemeReviewPanel}
                              onDone={handleDoneMemeReviewPanel}
                              disabled={isPersistBusy}
                            />
                          </div>
                        ) : null}
                      </div>

                      <div className="lg:hidden">
                        <button
                          type="button"
                          data-mobile-review-disclosure="filters"
                          aria-label="Filter options"
                          aria-expanded={mobileReviewSection === 'filters'}
                          aria-controls={`${sidebarTabsBaseId}-mobile-filters`}
                          onClick={() => toggleMobileReviewSection('filters')}
                          className={`flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-[#6B1B3D] transition-colors ${
                            mobileReviewSection === 'filters'
                              ? 'bg-[#FBD9E5]/45'
                              : 'bg-transparent hover:bg-[#FBD9E5]/45'
                          } focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C43670]`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <Sliders
                              className="h-4 w-4 shrink-0 text-[#6B1B3D]"
                              aria-hidden="true"
                            />
                            <span>Filters</span>
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span className="max-w-[140px] truncate text-xs font-medium tabular-nums text-[#9B5672]">
                              {activeFilterSummary}
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[#6B1B3D] transition-transform duration-150 ${
                                mobileReviewSection === 'filters' ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </span>
                        </button>

                        {mobileReviewSection === 'filters' ? (
                          <div
                            id={`${sidebarTabsBaseId}-mobile-filters`}
                            className="border-t border-[#9B5672]/20"
                          >
                            {filtersControlsContent}
                            <MemeReviewPanelActions
                              onCancel={handleCancelMemeReviewPanel}
                              onDone={handleDoneMemeReviewPanel}
                              disabled={isPersistBusy}
                            />
                          </div>
                        ) : null}
                      </div>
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
                            Open Edit in Studio to resize or adjust this photo.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    filtersControlsContent
                  )}
                </div>

                {showMemeReviewTabsInSidebar && !isMemeReviewPanelOpen && !hasMultiShotRetake ? (
                  <p className="mt-auto hidden items-center gap-1.5 px-4 pt-3 text-[11px] font-medium text-[#9B5672] lg:flex">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#9B5672]" aria-hidden="true" />
                    <span>GPS stripped on download · Press Z to zoom</span>
                  </p>
                ) : null}
              </aside>
            ) : null}
            </div>
            </div>
          </div>
          {isPreviewZoomOpen && captured ? (
            <div
              ref={previewZoomDialogRef}
              id="booth-review-zoom-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby={previewZoomHeadingId}
              className="fixed inset-0 z-50 flex flex-col bg-[#1E1E20] text-[#FBF4EB]"
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-[#C43670] bg-[#1E1E20] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
                <div className="min-w-0">
                  <h2 id={previewZoomHeadingId} className="truncate text-sm font-extrabold text-[#FBF4EB]">
                    Full-Size Preview
                  </h2>
                  {captureSpecsLabel ? (
                    <p className="truncate text-xs font-semibold tabular-nums text-[#FBD9E5]">
                      {captureSpecsLabel}
                    </p>
                  ) : null}
                </div>
                <button
                  ref={previewZoomCloseBtnRef}
                  type="button"
                  aria-label="Close full-size preview"
                  onClick={() => changeSurface('zoom', () => setIsPreviewZoomOpen(false))}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#F3CC97] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBF4EB] focus-visible:ring-2 focus-visible:ring-[#C43670]"
                >
                  <X className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>
              <div
                data-review-zoom-stage="true"
                onClick={(event) => {
                  if (event.target === event.currentTarget) {
                    changeSurface('zoom', () => setIsPreviewZoomOpen(false));
                  }
                }}
                className="flex min-h-0 flex-1 items-start justify-center overflow-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
              >
                <img
                  src={
                    captured.isMemeChallenge && isComparingOriginal && hasFreshUnfilteredMemePreview
                      ? unfilteredMemePreviewUrl
                      : isComparingOriginal && captured.cleanPreview ? captured.cleanPreview : captured.previewUrl
                  }
                  alt={
                    captured.isMemeChallenge
                      ? 'Full-size Meme Challenge capture preview'
                      : 'Full-size Photo Booth capture preview'
                  }
                  style={{ filter: captured.isMemeChallenge ? 'none' : displayedCssFilter }}
                  className={
                    captured.isMemeChallenge && captured.height > captured.width * 1.35
                      ? 'mx-auto h-auto w-full max-w-2xl rounded-[16px] bg-[#1E1E20] object-contain'
                      : 'my-auto h-auto max-h-full w-auto max-w-full rounded-[16px] bg-[#1E1E20] object-contain'
                  }
                />
              </div>
            </div>
          ) : null}
        </>
      )}

      {boothStage !== 'setup' ? (
        <BoothHelpDialog
          isOpen={isBoothHelpOpen}
          stage={isReviewing ? 'review' : 'capture'}
          mode={isMemeMode ? 'meme' : 'classic'}
          shotCount={captured?.shotCount || 1}
          returnFocusRef={boothHelpReturnFocusRef}
          onClose={() => setIsBoothHelpOpen(false)}
        />
      ) : null}
    </div>
  );
}
