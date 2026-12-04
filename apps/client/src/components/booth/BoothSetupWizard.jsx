import { BOOTH_COUNTDOWN_SECONDS, MEME_CHALLENGE_SHOT_COUNTS } from '@photostudio/shared';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Columns2,
  FastForward,
  Grid2x2,
  Heart,
  Images,
  Rows3,
  ShieldCheck,
  Sparkles,
  Timer,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  formatBoothShotCountLabel,
  formatBoothTimerLabel,
  getBoothSetupSteps,
} from '../../lib/booth-setup-storage';
import { BoothSetupPicPicker } from './BoothSetupPicPicker';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

const TIMER_DESCRIPTIONS = {
  0: 'Snaps right away when you press capture.',
  3: 'Quick breath and pose before the shutter fires.',
  5: 'Extra moment to step back or line up together.',
  10: 'Hands-free countdown for propped-up shots.',
};

const SHOT_META = {
  1: {
    title: '1 Shot',
    desc: 'Pick 1 picture to copy side-by-side or vertical.',
    Icon: Columns2,
  },
  3: {
    title: '3-Strip',
    desc: 'Pick 3 pictures in order for a classic photo strip.',
    Icon: Rows3,
  },
  4: {
    title: '4-Strip',
    desc: 'Pick 4 pictures in order for a strip or 2×2 grid.',
    Icon: Grid2x2,
  },
};

const SOURCE_LABELS = {
  builtin: 'Built-in',
  library: 'Library & Albums',
  uploads: 'Uploads',
  custom: 'My Mix',
};

function StationeryBoothBadge() {
  return (
    <svg
      viewBox="0 0 64 44"
      aria-hidden="true"
      focusable="false"
      className="h-9 w-12 shrink-0"
    >
      <path
        d="M22 13 L25 7 H39 L42 13 Z"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect
        x="11"
        y="13"
        width="42"
        height="26"
        rx="9"
        fill="#FBF4EB"
        stroke="#C43670"
        strokeWidth="2.2"
      />
      <circle cx="32" cy="26" r="8" fill="#FBD9E5" stroke="#C43670" strokeWidth="2.2" />
      <circle cx="32" cy="26" r="4" fill="#F283AF" stroke="#C43670" strokeWidth="1.8" />
      <circle cx="45" cy="19.5" r="2.2" fill="#F3CC97" stroke="#C43670" strokeWidth="1.6" />
      <path
        d="M57 5 L58.2 8.2 L61.5 9.4 L58.2 10.6 L57 13.8 L55.8 10.6 L52.5 9.4 L55.8 8.2 Z"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DuoGuideMiniPreview({ showGuide }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-16 w-full items-center justify-center overflow-hidden rounded-[14px] border-2 border-[#C43670] bg-[#1E1E20]"
    >
      {showGuide ? (
        <>
          <div className="absolute inset-y-2 left-1/2 w-0 -translate-x-1/2 border-l-2 border-dashed border-[#F3CC97]" />
          <span className="absolute bottom-1.5 left-2 rounded-full border border-[#C43670] bg-[#FBD9E5] px-2 py-0.5 text-xs leading-none font-extrabold text-[#6B1B3D]">
            P1
          </span>
          <span className="absolute right-2 bottom-1.5 rounded-full border border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-xs leading-none font-extrabold text-[#6B1B3D]">
            P2
          </span>
        </>
      ) : (
        <span className="rounded-full border border-[#C43670]/70 bg-[#FBF4EB]/15 px-2.5 py-0.5 text-xs font-bold text-[#FBF4EB]">
          Full clean frame
        </span>
      )}
    </div>
  );
}

function stepSummaryCopy(
  stepId,
  { mode, playersMode, showDuoGuide, shotCount, picSource, pickedPics }
) {
  if (stepId === 'mode') {
    return mode === 'meme' ? 'Meme Challenge' : 'Classic Booth';
  }
  if (stepId === 'players') {
    return playersMode === 'duo' ? 'Duo (2)' : 'Solo (1)';
  }
  if (stepId === 'duo_guide') {
    return showDuoGuide ? 'P1 | P2 Guide' : 'Clean Frame';
  }
  if (stepId === 'shots') {
    return formatBoothShotCountLabel(shotCount);
  }
  if (stepId === 'pic_source') {
    return SOURCE_LABELS[picSource] || 'Built-in';
  }
  if (stepId === 'pick_pics') {
    const filled = (Array.isArray(pickedPics) ? pickedPics : []).filter(Boolean);
    if (shotCount === 1 && filled[0]?.title) {
      return filled[0].title;
    }
    return filled.length === 1 ? '1 pic chosen' : `${filled.length} pics chosen`;
  }
  return '';
}

function getStepAnnouncement(stepId, stepNumber, totalSteps, shotCount) {
  if (stepId === 'mode') {
    return `Step ${stepNumber} of ${totalSteps}: Choose your booth style.`;
  }
  if (stepId === 'players') {
    return `Step ${stepNumber} of ${totalSteps}: Choose Solo or Duo players.`;
  }
  if (stepId === 'duo_guide') {
    return `Step ${stepNumber} of ${totalSteps}: Choose whether to show the P1 and P2 framing guide.`;
  }
  if (stepId === 'shots') {
    return `Step ${stepNumber} of ${totalSteps}: Choose how many shots to capture.`;
  }
  if (stepId === 'pic_source') {
    return `Step ${stepNumber} of ${totalSteps}: Choose where your pictures to copy come from.`;
  }
  if (stepId === 'pick_pics') {
    return shotCount > 1
      ? `Step ${stepNumber} of ${totalSteps}: Choose ${shotCount} pictures to copy in order.`
      : `Step ${stepNumber} of ${totalSteps}: Choose a picture to copy.`;
  }
  return `Step ${stepNumber} of ${totalSteps}: Pick a countdown timer to open the camera.`;
}

export function BoothSetupWizard({
  mode = 'classic',
  playersMode = 'solo',
  showDuoGuide = true,
  shotCount = 1,
  picSource = 'builtin',
  pickedPics = [],
  countdownSec = 0,
  systemMemes = [],
  selectedPackId = 'solo_photos',
  onSelectedPackIdChange,
  customMemes = [],
  onAddCustomMemes,
  albums = [],
  selectedMemeAlbumId = '',
  onSelectMemeAlbum,
  albumMemes = [],
  libraryMemes = [],
  onLibraryMemesLoaded,
  chosenMemeIds = [],
  quickStartLabel = 'Skip setup · Classic',
  isEditingExistingSession = false,
  onSelectMode,
  onSelectPlayersMode,
  onSelectDuoGuide,
  onSelectShotCount,
  onSelectPicSource,
  onSelectPickedPics,
  onSelectCountdown,
  onCompleteSetup,
  onQuickStart,
  onResumeCamera,
}) {
  const headingId = useId();
  const stepHeadingRef = useRef(null);
  const didMountRef = useRef(false);
  const effectiveDeckScopeRef = useRef(picSource);

  const [stepId, setStepId] = useState('mode');
  const [visitedSteps, setVisitedSteps] = useState(() => new Set());
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const steps = useMemo(
    () => getBoothSetupSteps({ mode, playersMode }),
    [mode, playersMode]
  );
  const resolvedStepIndex = Math.max(0, steps.indexOf(stepId));
  const resolvedStepId = steps[resolvedStepIndex] ?? 'mode';
  const stepNumber = resolvedStepIndex + 1;
  const totalSteps = steps.length;
  const isTimerOffBlocked = mode === 'meme' && shotCount > 1;

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    setLiveAnnouncement(getStepAnnouncement(resolvedStepId, stepNumber, totalSteps, shotCount));
    stepHeadingRef.current?.focus?.();
  }, [resolvedStepId, stepNumber, totalSteps, shotCount]);

  function markVisited(id) {
    setVisitedSteps((prev) => {
      if (prev.has(id)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  function advanceFrom(currentId, nextState) {
    const nextSteps = getBoothSetupSteps({
      mode: nextState.mode,
      playersMode: nextState.playersMode,
    });
    const currentIdx = nextSteps.indexOf(currentId);
    const nextStep = currentIdx >= 0 ? nextSteps[currentIdx + 1] : null;
    if (nextStep) {
      setStepId(nextStep);
    }
  }

  function handlePickMode(nextMode) {
    markVisited('mode');
    onSelectMode?.(nextMode);
    advanceFrom('mode', { mode: nextMode, playersMode });
  }

  function handlePickPlayers(nextPlayers) {
    markVisited('players');
    onSelectPlayersMode?.(nextPlayers);
    advanceFrom('players', { mode, playersMode: nextPlayers });
  }

  function handlePickDuoGuide(nextGuide) {
    markVisited('duo_guide');
    onSelectDuoGuide?.(nextGuide);
    advanceFrom('duo_guide', { mode, playersMode });
  }

  function handlePickShots(nextCount) {
    markVisited('shots');
    onSelectShotCount?.(nextCount);
    advanceFrom('shots', { mode, playersMode });
  }

  function handlePickSource(nextSource) {
    markVisited('pic_source');
    effectiveDeckScopeRef.current = nextSource;
    onSelectPicSource?.(nextSource);
    advanceFrom('pic_source', { mode, playersMode });
  }

  function handlePickSinglePic(meme, effectiveScope) {
    markVisited('pick_pics');
    effectiveDeckScopeRef.current = effectiveScope || picSource;
    onSelectPickedPics?.([meme], effectiveScope || picSource);
    advanceFrom('pick_pics', { mode, playersMode });
  }

  function handleChangeMultiPics(nextSlots, effectiveScope) {
    effectiveDeckScopeRef.current = effectiveScope || picSource;
    onSelectPickedPics?.(nextSlots, effectiveScope || picSource);
  }

  function handleContinueMultiPics(effectivePics, effectiveScope) {
    markVisited('pick_pics');
    effectiveDeckScopeRef.current = effectiveScope || picSource;
    onSelectPickedPics?.(effectivePics, effectiveScope || picSource);
    advanceFrom('pick_pics', { mode, playersMode });
  }

  function handlePickTimer(nextSec) {
    if (isTimerOffBlocked && nextSec === 0) {
      return;
    }
    markVisited('timer');
    onSelectCountdown?.(nextSec);
    onCompleteSetup?.({
      mode,
      playersMode,
      showDuoGuide,
      shotCount,
      picSource,
      deckScope: effectiveDeckScopeRef.current || picSource,
      pickedPics: (Array.isArray(pickedPics) ? pickedPics : []).filter(Boolean),
      countdownSec: nextSec,
    });
  }

  function handleBack() {
    if (resolvedStepIndex <= 0) {
      return;
    }
    setStepId(steps[resolvedStepIndex - 1]);
  }

  const showSelectionForCurrentStep =
    isEditingExistingSession || visitedSteps.has(resolvedStepId);
  const completedPriorSteps = steps.slice(0, resolvedStepIndex);

  return (
    <section
      data-booth-setup-wizard="true"
      data-setup-step={resolvedStepId}
      aria-labelledby={headingId}
      className={`mx-auto overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] ${
        resolvedStepId === 'pick_pics' ? 'max-w-3xl' : 'max-w-2xl'
      }`}
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Top Blush Planner Band */}
      <div className="border-b-2 border-[#C43670] bg-[#FBD9E5] px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3">
            <StationeryBoothBadge />
            <div className="space-y-1">
              <p
                data-setup-step-counter="true"
                className="text-xs font-extrabold tracking-wide tabular-nums text-[#6B1B3D]"
              >
                Step {stepNumber} of {totalSteps}
              </p>
              <ol
                aria-label="Setup progress"
                className="flex items-center gap-1.5"
              >
                {steps.map((id, idx) => {
                  const isCurrent = idx === resolvedStepIndex;
                  const isCompleted = idx < resolvedStepIndex;
                  return (
                    <li key={id} aria-current={isCurrent ? 'step' : undefined}>
                      <span
                        className={`block rounded-full border-2 border-[#C43670] transition-[width,background-color] duration-150 motion-reduce:transition-none ${
                          isCurrent
                            ? 'h-2.5 w-6 bg-[#C43670]'
                            : isCompleted
                              ? 'h-2.5 w-2.5 bg-[#F283AF]'
                              : 'h-2.5 w-2.5 bg-[#FBF4EB]'
                        }`}
                      />
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {isEditingExistingSession && typeof onResumeCamera === 'function' ? (
            <button
              type="button"
              data-setup-resume-camera="true"
              onClick={() => onResumeCamera()}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
            >
              <Camera className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Return to Camera</span>
            </button>
          ) : (
            <button
              type="button"
              data-setup-quick-start="true"
              onClick={() => onQuickStart?.()}
              className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
            >
              <FastForward className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span className="truncate">{quickStartLabel}</span>
            </button>
          )}
        </div>

        {completedPriorSteps.length > 0 ? (
          <div
            data-setup-summary-chips="true"
            className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#C43670]/25 pt-2.5"
          >
            {completedPriorSteps.map((priorId) => {
              const label = stepSummaryCopy(priorId, {
                mode,
                playersMode,
                showDuoGuide,
                shotCount,
                picSource,
                pickedPics,
              });
              return (
                <button
                  key={priorId}
                  type="button"
                  onClick={() => setStepId(priorId)}
                  aria-label={`Change ${label}`}
                  className={`inline-flex min-h-11 max-w-[200px] items-center gap-1 rounded-full border border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
                >
                  <Check className="h-3 w-3 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Main Champagne Paper Sheet — One Question Per Screen */}
      <div className="space-y-5 px-4 pt-6 pb-6 sm:px-6 sm:pt-7 sm:pb-7">
        {resolvedStepId === 'mode' ? (
          <>
            <div className="space-y-1.5">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Choose your booth style
              </h2>
              <p className="max-w-xl text-sm font-semibold text-[#6B1B3D]">
                Pick one to begin — your camera stays off until setup is done.
              </p>
            </div>

            <div
              role="group"
              aria-label="Booth style options"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              {[
                {
                  id: 'classic',
                  title: 'Classic Booth',
                  desc: 'Single live photo with live filters and instant export.',
                  meta: '2 quick steps',
                  Icon: Camera,
                },
                {
                  id: 'meme',
                  title: 'Meme Challenge',
                  desc: 'Pick pictures to copy solo or with a friend, single or strip.',
                  meta: 'Solo or Duo',
                  Icon: Sparkles,
                },
              ].map(({ id, title, desc, meta, Icon }) => {
                const isSelected = showSelectionForCurrentStep && mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-setup-option={`mode:${id}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickMode(id)}
                    className={`group flex min-h-[128px] flex-col justify-between gap-3 rounded-[16px] border-2 border-[#C43670] p-4 text-left text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX} ${
                      isSelected
                        ? 'bg-[#F3CC97]'
                        : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#C43670] ${
                          isSelected ? 'bg-[#FBF4EB]' : 'bg-[#FBD9E5]'
                        }`}
                      >
                        <Icon className="h-5 w-5 text-[#C43670]" />
                      </span>
                      <span
                        aria-hidden="true"
                        className={`inline-flex items-center gap-1 rounded-full border border-[#C43670] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D] ${
                          isSelected ? 'bg-[#FBF4EB]' : 'bg-[#FBD9E5]'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="h-3 w-3 stroke-[3] text-[#C43670]" />
                            <span>Selected</span>
                          </>
                        ) : (
                          <span>{meta}</span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-2">
                      <div className="space-y-1">
                        <span className="block text-base font-extrabold text-[#6B1B3D]">
                          {title}
                        </span>
                        <span
                          className={`block text-xs leading-snug font-semibold ${
                            isSelected ? 'text-[#6B1B3D]' : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                          }`}
                        >
                          {desc}
                        </span>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#C43670]"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : resolvedStepId === 'players' ? (
          <>
            <div className="space-y-1.5">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Who&apos;s jumping in?
              </h2>
              <p className="max-w-xl text-sm font-semibold text-[#6B1B3D]">
                We&apos;ll load matching meme packs and framing for your session.
              </p>
            </div>

            <div
              role="group"
              aria-label="Player count options"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              {[
                {
                  id: 'solo',
                  title: 'Solo (1 Player)',
                  desc: 'Just you — loads solo photo meme packs with full-frame posing.',
                  Icon: User,
                },
                {
                  id: 'duo',
                  title: 'Duo (2 Players)',
                  desc: 'Team up with a friend — loads two-person meme packs with optional P1 | P2 guide.',
                  Icon: Users,
                },
              ].map(({ id, title, desc, Icon }) => {
                const isSelected = showSelectionForCurrentStep && playersMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-setup-option={`players:${id}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickPlayers(id)}
                    className={`group flex min-h-[124px] flex-col justify-between gap-3 rounded-[16px] border-2 border-[#C43670] p-4 text-left text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX} ${
                      isSelected
                        ? 'bg-[#F3CC97]'
                        : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#C43670] ${
                          isSelected ? 'bg-[#FBF4EB]' : 'bg-[#FBD9E5]'
                        }`}
                      >
                        <Icon className="h-5 w-5 text-[#C43670]" />
                      </span>
                      {isSelected ? (
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center gap-1 rounded-full border border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]"
                        >
                          <Check className="h-3 w-3 stroke-[3] text-[#C43670]" />
                          <span>Selected</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-end justify-between gap-2">
                      <div className="space-y-1">
                        <span className="block text-base font-extrabold text-[#6B1B3D]">
                          {title}
                        </span>
                        <span
                          className={`block text-xs leading-snug font-semibold ${
                            isSelected ? 'text-[#6B1B3D]' : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                          }`}
                        >
                          {desc}
                        </span>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#C43670]"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : resolvedStepId === 'duo_guide' ? (
          <>
            <div className="space-y-1.5">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Show the P1 | P2 framing guide?
              </h2>
              <p className="max-w-xl text-sm font-semibold text-[#6B1B3D]">
                Helps both players stay lined up on screen — it never appears in your saved photo.
              </p>
            </div>

            <div
              role="group"
              aria-label="Duo framing guide options"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              {[
                {
                  value: true,
                  key: 'on',
                  title: 'Show P1 | P2 Guide',
                  badge: 'Recommended',
                  desc: 'Adds a dashed center split line and P1 / P2 markers while posing.',
                },
                {
                  value: false,
                  key: 'off',
                  title: 'Clean Viewfinder',
                  badge: null,
                  desc: 'Keep the live camera frame clear without split lines.',
                },
              ].map(({ value, key, title, badge, desc }) => {
                const isSelected = showSelectionForCurrentStep && showDuoGuide === value;
                return (
                  <button
                    key={key}
                    type="button"
                    data-setup-option={`duo_guide:${key}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickDuoGuide(value)}
                    className={`group flex flex-col justify-between gap-3 rounded-[16px] border-2 border-[#C43670] p-3.5 text-left text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX} ${
                      isSelected
                        ? 'bg-[#F3CC97]'
                        : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    <DuoGuideMiniPreview showGuide={value} />

                    <div className="flex items-end justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-base font-extrabold text-[#6B1B3D]">
                            {value ? (
                              <Columns2 className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                            ) : null}
                            <span>{title}</span>
                          </span>
                          {badge ? (
                            <span className="rounded-full border border-[#C43670] bg-[#FBD9E5] px-2 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
                              {badge}
                            </span>
                          ) : null}
                        </div>
                        <span
                          className={`block text-xs leading-snug font-semibold ${
                            isSelected ? 'text-[#6B1B3D]' : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                          }`}
                        >
                          {desc}
                        </span>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#C43670]"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : resolvedStepId === 'shots' ? (
          <>
            <div className="space-y-1.5">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                How many shots?
              </h2>
              <p className="max-w-xl text-sm font-semibold text-[#6B1B3D]">
                You&apos;ll pick that exact number of pictures to copy in order next.
              </p>
            </div>

            <div
              role="group"
              aria-label="Shot count options"
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              {MEME_CHALLENGE_SHOT_COUNTS.map((count) => {
                const meta = SHOT_META[count] ?? SHOT_META[1];
                const Icon = meta.Icon;
                const isSelected = showSelectionForCurrentStep && shotCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    data-setup-option={`shots:${count}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickShots(count)}
                    className={`group flex min-h-[124px] flex-col justify-between gap-3 rounded-[16px] border-2 border-[#C43670] p-4 text-left text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX} ${
                      isSelected
                        ? 'bg-[#F3CC97]'
                        : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#C43670] ${
                          isSelected ? 'bg-[#FBF4EB]' : 'bg-[#FBD9E5]'
                        }`}
                      >
                        <Icon className="h-5 w-5 text-[#C43670]" />
                      </span>
                      {isSelected ? (
                        <span
                          aria-hidden="true"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D]"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <span className="block text-base font-extrabold tabular-nums text-[#6B1B3D]">
                        {meta.title}
                      </span>
                      <span
                        className={`block text-xs leading-snug font-semibold ${
                          isSelected ? 'text-[#6B1B3D]' : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                        }`}
                      >
                        {meta.desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : resolvedStepId === 'pic_source' ? (
          <>
            <div className="space-y-1.5">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Where are your pics to copy from?
              </h2>
              <p className="max-w-xl text-sm font-semibold text-[#6B1B3D]">
                Pick a source — next you&apos;ll choose{' '}
                {shotCount > 1 ? `your ${shotCount} pictures in order` : 'your picture to copy'}.
              </p>
            </div>

            <div
              role="group"
              aria-label="Picture source options"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              {[
                {
                  id: 'builtin',
                  title: 'Built-in Memes',
                  desc: 'Ready-to-pose Solo & Duo reaction packs provided by PhotoStudio.',
                  meta: 'Ready now',
                  Icon: Sparkles,
                },
                {
                  id: 'library',
                  title: 'Library & Albums',
                  desc: 'Recreate your own saved PhotoStudio photos and albums.',
                  meta: albums.length > 0 ? `${albums.length} albums` : 'Your vault',
                  Icon: Images,
                },
                {
                  id: 'uploads',
                  title: 'Upload from Device',
                  desc: 'Choose or drop custom pictures kept privately on this device.',
                  meta: customMemes.length > 0 ? `${customMemes.length} ready` : 'Local files',
                  Icon: Upload,
                },
                {
                  id: 'custom',
                  title: 'My Mix',
                  desc: 'Pick from your saved custom favorites across all sources.',
                  meta: chosenMemeIds.length > 0 ? `${chosenMemeIds.length} in mix` : 'Favorites',
                  Icon: Heart,
                },
              ].map(({ id, title, desc, meta, Icon }) => {
                const isSelected = showSelectionForCurrentStep && picSource === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-setup-option={`pic_source:${id}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickSource(id)}
                    className={`group flex min-h-[118px] flex-col justify-between gap-3 rounded-[16px] border-2 border-[#C43670] p-4 text-left text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX} ${
                      isSelected
                        ? 'bg-[#F3CC97]'
                        : 'bg-[#FBF4EB] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#C43670] ${
                          isSelected ? 'bg-[#FBF4EB]' : 'bg-[#FBD9E5]'
                        }`}
                      >
                        <Icon className="h-5 w-5 text-[#C43670]" />
                      </span>
                      <span
                        aria-hidden="true"
                        className={`inline-flex items-center gap-1 rounded-full border border-[#C43670] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D] ${
                          isSelected ? 'bg-[#FBF4EB]' : 'bg-[#FBD9E5]'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="h-3 w-3 stroke-[3] text-[#C43670]" />
                            <span>Selected</span>
                          </>
                        ) : (
                          <span>{meta}</span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-2">
                      <div className="space-y-1">
                        <span className="block text-base font-extrabold text-[#6B1B3D]">
                          {title}
                        </span>
                        <span
                          className={`block text-xs leading-snug font-semibold ${
                            isSelected ? 'text-[#6B1B3D]' : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                          }`}
                        >
                          {desc}
                        </span>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#C43670]"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : resolvedStepId === 'pick_pics' ? (
          <>
            <div className="space-y-1.5">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                {shotCount > 1
                  ? `Choose ${shotCount} pics to copy in order`
                  : 'Choose your pic to copy'}
              </h2>
              <p className="max-w-xl text-sm font-semibold text-[#6B1B3D]">
                {shotCount > 1
                  ? 'These exact pictures will appear beside your live camera in order during capture.'
                  : 'This picture will appear beside your live camera while you pose.'}
              </p>
            </div>

            <BoothSetupPicPicker
              picSource={picSource}
              playersMode={playersMode}
              shotCount={shotCount}
              pickedPics={pickedPics}
              systemMemes={systemMemes}
              selectedPackId={selectedPackId}
              onSelectedPackIdChange={onSelectedPackIdChange}
              customMemes={customMemes}
              onAddCustomMemes={onAddCustomMemes}
              albums={albums}
              selectedMemeAlbumId={selectedMemeAlbumId}
              onSelectMemeAlbum={onSelectMemeAlbum}
              albumMemes={albumMemes}
              libraryMemes={libraryMemes}
              onLibraryMemesLoaded={onLibraryMemesLoaded}
              chosenMemeIds={chosenMemeIds}
              onChangeSource={(nextSource) => {
                effectiveDeckScopeRef.current = nextSource;
                onSelectPicSource?.(nextSource);
              }}
              onPickSingle={handlePickSinglePic}
              onChangePickedPics={handleChangeMultiPics}
              onContinue={handleContinueMultiPics}
            />
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Pick a countdown timer
              </h2>
              <p className="max-w-xl text-sm font-semibold text-[#6B1B3D]">
                Choose one to open your live camera right away.
              </p>
            </div>

            {isTimerOffBlocked ? (
              <p
                role="note"
                className="rounded-[14px] border border-[#C43670] bg-[#FBD9E5] px-3 py-2 text-xs font-bold text-[#6B1B3D]"
              >
                Instant capture (Off) is paused because your active Meme Challenge is set to a{' '}
                {shotCount}-Strip. Pick 3s, 5s, or 10s.
              </p>
            ) : null}

            <div
              role="group"
              aria-label="Countdown timer options"
              className="grid grid-cols-2 gap-3"
            >
              {BOOTH_COUNTDOWN_SECONDS.map((sec) => {
                const isDisabled = isTimerOffBlocked && sec === 0;
                const isSelected =
                  showSelectionForCurrentStep && countdownSec === sec && !isDisabled;
                const isRecommended =
                  (mode === 'meme' && playersMode === 'duo' && sec === 5) ||
                  (mode === 'meme' && playersMode !== 'duo' && sec === 3);
                const label = sec === 0 ? 'Off (Instant)' : `${sec} Seconds`;
                const numeral = formatBoothTimerLabel(sec);

                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={isDisabled}
                    data-setup-option={`timer:${sec}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickTimer(sec)}
                    className={`group flex min-h-[110px] flex-col justify-between gap-2 rounded-[16px] border-2 border-[#C43670] p-3.5 text-left text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${PRESS_FX} ${
                      isSelected
                        ? 'bg-[#F3CC97]'
                        : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-2xl font-extrabold tracking-wide tabular-nums ${
                          isSelected ? 'text-[#6B1B3D]' : 'text-[#C43670]'
                        }`}
                      >
                        <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{numeral}</span>
                      </span>
                      {isRecommended ? (
                        <span className="rounded-full border border-[#C43670] bg-[#FBD9E5] px-2 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
                          Recommended
                        </span>
                      ) : isSelected ? (
                        <span
                          aria-hidden="true"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D]"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-0.5">
                      <span className="block text-sm font-extrabold text-[#6B1B3D]">
                        {label}
                      </span>
                      <span
                        className={`block text-xs leading-snug font-semibold ${
                          isSelected
                            ? 'text-[#6B1B3D]'
                            : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                        }`}
                      >
                        {TIMER_DESCRIPTIONS[sec]}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Bottom Blush Footer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#C43670] bg-[#FBD9E5] px-4 py-3 sm:px-6">
        {resolvedStepIndex > 0 ? (
          <button
            type="button"
            onClick={handleBack}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Back</span>
          </button>
        ) : (
          <span className="text-xs font-bold text-[#6B1B3D]">
            Tap one option to continue
          </span>
        )}

        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B1B3D]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
          <span>Camera stays off until capture · No GPS saved</span>
        </p>
      </div>
    </section>
  );
}
