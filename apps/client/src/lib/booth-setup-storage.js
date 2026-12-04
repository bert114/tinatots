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
 * Returns the ordered setup steps relevant to the active booth choices:
 * - Classic Booth: mode -> timer (2 steps)
 * - Meme Solo: mode -> players -> shots -> pic_source -> pick_pics -> timer (6 steps)
 * - Meme Duo: mode -> players -> duo_guide -> shots -> pic_source -> pick_pics -> timer (7 steps)
 */
export function getBoothSetupSteps({ mode = 'classic', playersMode = 'solo' } = {}) {
  if (mode !== 'meme') {
    return ['mode', 'timer'];
  }
  return playersMode === 'duo'
    ? ['mode', 'players', 'duo_guide', 'shots', 'pic_source', 'pick_pics', 'timer']
    : ['mode', 'players', 'shots', 'pic_source', 'pick_pics', 'timer'];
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
 * Builds the Quick Start / Skip setup button label.
 * Returning users see their saved setup summary; first-time users see a clear Skip shortcut.
 */
export function formatQuickStartLabel(prefs, { fallbackMode = 'classic' } = {}) {
  const normalized = normalizeBoothSetupPreferences(prefs);
  if (!normalized.hasCompletedSetup) {
    return fallbackMode === 'meme' ? 'Skip setup · Meme' : 'Skip setup · Classic';
  }

  const timerLabel = formatBoothTimerLabel(normalized.countdownSec);
  if (normalized.mode === 'meme') {
    const playerLabel = normalized.playersMode === 'duo' ? 'Duo' : 'Solo';
    const shotLabel = formatBoothShotCountLabel(normalized.shotCount);
    return `Quick Start · Meme · ${playerLabel} · ${shotLabel} · ${timerLabel}`;
  }

  return `Quick Start · Classic · ${timerLabel}`;
}
