import {
  BOOTH_COUNTDOWN_SECONDS,
  MEME_CHALLENGE_PLAYERS,
  MEME_CHALLENGE_SHOT_COUNTS,
} from '@photostudio/shared';

const SETUP_PREFS_STORAGE_KEY = 'photostudio:booth-setup-prefs:v1';
const VALID_MODES = new Set(['classic', 'meme']);
const VALID_PLAYERS = new Set(MEME_CHALLENGE_PLAYERS);
const VALID_SHOT_COUNTS = new Set(MEME_CHALLENGE_SHOT_COUNTS);
const VALID_PIC_SOURCES = new Set(['builtin', 'library', 'uploads', 'custom']);
const VALID_TIMERS = new Set(BOOTH_COUNTDOWN_SECONDS);

export const DEFAULT_BOOTH_SETUP_PREFS = Object.freeze({
  mode: 'classic',
  playersMode: 'solo',
  showDuoGuide: true,
  shotCount: 1,
  picSource: 'builtin',
  countdownSec: 0,
  hasCompletedSetup: false,
});

/** Normalizes any partial/untrusted setup object into valid booth setup preferences. */
export function normalizeBoothSetupPreferences(input = {}) {
  const mode = VALID_MODES.has(input?.mode) ? input.mode : DEFAULT_BOOTH_SETUP_PREFS.mode;
  const playersMode = VALID_PLAYERS.has(input?.playersMode)
    ? input.playersMode
    : DEFAULT_BOOTH_SETUP_PREFS.playersMode;
  const showDuoGuide =
    typeof input?.showDuoGuide === 'boolean'
      ? input.showDuoGuide
      : DEFAULT_BOOTH_SETUP_PREFS.showDuoGuide;
  const parsedShotCount = Number(input?.shotCount);
  const shotCount = VALID_SHOT_COUNTS.has(parsedShotCount)
    ? parsedShotCount
    : DEFAULT_BOOTH_SETUP_PREFS.shotCount;
  const rawSource = input?.picSource === 'album' ? 'library' : input?.picSource;
  const picSource = VALID_PIC_SOURCES.has(rawSource)
    ? rawSource
    : DEFAULT_BOOTH_SETUP_PREFS.picSource;
  const parsedCountdown = Number(input?.countdownSec);
  const countdownSec = VALID_TIMERS.has(parsedCountdown)
    ? parsedCountdown
    : DEFAULT_BOOTH_SETUP_PREFS.countdownSec;
  const hasCompletedSetup = Boolean(input?.hasCompletedSetup);

  return {
    mode,
    playersMode,
    showDuoGuide,
    shotCount,
    picSource,
    countdownSec,
    hasCompletedSetup,
  };
}

/** Loads persisted Photo Booth guided setup preferences from localStorage. */
export function loadBoothSetupPreferences(storageImpl = globalThis.localStorage) {
  try {
    if (!storageImpl || typeof storageImpl.getItem !== 'function') {
      return { ...DEFAULT_BOOTH_SETUP_PREFS };
    }
    const raw = storageImpl.getItem(SETUP_PREFS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_BOOTH_SETUP_PREFS };
    }
    const parsed = JSON.parse(raw);
    return normalizeBoothSetupPreferences(parsed);
  } catch {
    return { ...DEFAULT_BOOTH_SETUP_PREFS };
  }
}

/** Saves Photo Booth guided setup preferences to localStorage. */
export function saveBoothSetupPreferences(prefs = {}, storageImpl = globalThis.localStorage) {
  try {
    if (!storageImpl || typeof storageImpl.setItem !== 'function') {
      return false;
    }
    const normalized = normalizeBoothSetupPreferences(prefs);
    storageImpl.setItem(SETUP_PREFS_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the ordered setup steps relevant to the active booth mode:
 * - Classic Booth: mode (1 step — inline timer + Open Camera on the starting page)
 * - Meme Challenge (Solo or Duo): mode -> poses -> timer (3 steps)
 */
export function getBoothSetupSteps({ mode = 'classic' } = {}) {
  if (mode !== 'meme') {
    return ['mode'];
  }
  return ['mode', 'poses', 'timer'];
}

/** Formats concise timer text for setup summary chips and Quick Start labels. */
export function formatBoothTimerLabel(countdownSec) {
  return Number(countdownSec) > 0 ? `${Number(countdownSec)}s` : 'Off';
}

/** Formats concise shot count text for setup summary chips and Quick Start labels. */
export function formatBoothShotCountLabel(shotCount) {
  const count = Number(shotCount) || 1;
  return count > 1 ? `${count}-Strip` : '1 Shot';
}

/**
 * Builds the concise Quick Start / Skip setup button label.
 * Returning users see their saved setup summary; first-time users (or Meme Challenge
 * users whose last saved setup was Classic Booth) see a clear Skip shortcut that keeps
 * them in the active mode.
 */
export function formatQuickStartLabel(prefs, activeMode = null) {
  const normalized = normalizeBoothSetupPreferences(prefs);
  if (!normalized.hasCompletedSetup) {
    return 'Open camera now';
  }
  if (activeMode === 'meme' && normalized.mode !== 'meme') {
    return 'Open camera now';
  }

  const timerLabel = formatBoothTimerLabel(normalized.countdownSec);
  if (normalized.mode === 'meme') {
    const playerLabel = normalized.playersMode === 'duo' ? 'Duo' : 'Solo';
    const shotLabel = formatBoothShotCountLabel(normalized.shotCount);
    return `Use last setup: ${playerLabel} ${shotLabel} (${timerLabel})`;
  }

  return `Use last setup: Classic (${timerLabel})`;
}

const SESSION_DRAFT_STORAGE_KEY = 'photostudio:booth-session-draft:v1';

/** Loads persisted session extras (setup choices, queued pose IDs, style prefs) for reload resilience & Use last setup. */
export function loadBoothSessionDraft(storageImpl = globalThis.localStorage) {
  try {
    if (!storageImpl || typeof storageImpl.getItem !== 'function') {
      return null;
    }
    const raw = storageImpl.getItem(SESSION_DRAFT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const parsedPlayersMode = VALID_PLAYERS.has(parsed.playersMode) ? parsed.playersMode : null;
    const parsedShowDuoGuide =
      typeof parsed.showDuoGuide === 'boolean' ? parsed.showDuoGuide : null;
    const parsedShotNum = Number(parsed.shotCount);
    const parsedShotCount = VALID_SHOT_COUNTS.has(parsedShotNum) ? parsedShotNum : null;
    const parsedCountdownNum = Number(parsed.countdownSec);
    const parsedCountdownSec =
      parsed.countdownSec !== null &&
      parsed.countdownSec !== undefined &&
      VALID_TIMERS.has(parsedCountdownNum)
        ? parsedCountdownNum
        : null;
    const rawSource = parsed.picSource === 'album' ? 'library' : parsed.picSource;
    const parsedPicSource = VALID_PIC_SOURCES.has(rawSource) ? rawSource : null;
    const parsedPackId =
      typeof parsed.selectedPackId === 'string' && parsed.selectedPackId.trim().length > 0
        ? parsed.selectedPackId.trim()
        : null;
    return {
      playersMode: parsedPlayersMode,
      showDuoGuide: parsedShowDuoGuide,
      shotCount: parsedShotCount,
      countdownSec: parsedCountdownSec,
      picSource: parsedPicSource,
      selectedPackId: parsedPackId,
      queuedMemeIds: Array.isArray(parsed.queuedMemeIds)
        ? parsed.queuedMemeIds.filter((id) => typeof id === 'string' && id.trim().length > 0).slice(0, 4)
        : [],
      presetId: typeof parsed.presetId === 'string' && parsed.presetId ? parsed.presetId : 'original',
      intensity: Number.isFinite(Number(parsed.intensity))
        ? Math.min(100, Math.max(0, Number(parsed.intensity)))
        : 100,
      frameTheme: typeof parsed.frameTheme === 'string' ? parsed.frameTheme : 'blush_stationery',
      layout: typeof parsed.layout === 'string' ? parsed.layout : 'side_by_side',
      showCaptions: typeof parsed.showCaptions === 'boolean' ? parsed.showCaptions : true,
      selectedAlbumId: typeof parsed.selectedAlbumId === 'string' ? parsed.selectedAlbumId : '',
    };
  } catch {
    return null;
  }
}

/** Saves optional booth session draft (setup choices, queued pose IDs & style preferences) safely to localStorage. */
export function saveBoothSessionDraft(draft = {}, storageImpl = globalThis.localStorage) {
  try {
    if (!storageImpl || typeof storageImpl.setItem !== 'function') {
      return false;
    }
    const payload = {
      queuedMemeIds: Array.isArray(draft.queuedMemeIds)
        ? draft.queuedMemeIds.filter((id) => typeof id === 'string' && id.trim().length > 0).slice(0, 4)
        : [],
      presetId: typeof draft.presetId === 'string' && draft.presetId ? draft.presetId : 'original',
      intensity: Number.isFinite(Number(draft.intensity))
        ? Math.min(100, Math.max(0, Number(draft.intensity)))
        : 100,
      frameTheme: typeof draft.frameTheme === 'string' ? draft.frameTheme : 'blush_stationery',
      layout: typeof draft.layout === 'string' ? draft.layout : 'side_by_side',
      showCaptions: typeof draft.showCaptions === 'boolean' ? draft.showCaptions : true,
      selectedAlbumId: typeof draft.selectedAlbumId === 'string' ? draft.selectedAlbumId : '',
    };
    if (VALID_PLAYERS.has(draft.playersMode)) {
      payload.playersMode = draft.playersMode;
    }
    if (typeof draft.showDuoGuide === 'boolean') {
      payload.showDuoGuide = draft.showDuoGuide;
    }
    const shotNum = Number(draft.shotCount);
    if (VALID_SHOT_COUNTS.has(shotNum)) {
      payload.shotCount = shotNum;
    }
    const countdownNum = Number(draft.countdownSec);
    if (
      draft.countdownSec !== null &&
      draft.countdownSec !== undefined &&
      VALID_TIMERS.has(countdownNum)
    ) {
      payload.countdownSec = countdownNum;
    }
    const rawSource = draft.picSource === 'album' ? 'library' : draft.picSource;
    if (VALID_PIC_SOURCES.has(rawSource)) {
      payload.picSource = rawSource;
    }
    if (typeof draft.selectedPackId === 'string' && draft.selectedPackId.trim().length > 0) {
      payload.selectedPackId = draft.selectedPackId.trim();
    }
    storageImpl.setItem(SESSION_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}
