import { BOOTH_COUNTDOWN_SECONDS, MEME_CHALLENGE_SHOT_COUNTS } from '@photostudio/shared';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronRight,
  Columns2,
  FastForward,
  Grid2x2,
  HelpCircle,
  Pencil,
  Rows3,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Timer,
  Undo2,
  User,
  Users,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  formatBoothShotCountLabel,
  formatBoothTimerLabel,
  getBoothSetupSteps,
} from '../../lib/booth-setup-storage';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';
import { BoothSetupPicPicker } from './BoothSetupPicPicker';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

const TIMER_DESCRIPTIONS = {
  0: 'No countdown',
  3: 'Quick count',
  5: 'Time to step back',
  10: 'Hands-free',
};

const SHOT_META = {
  1: { title: '1 Shot', Icon: Columns2 },
  3: { title: '3-Strip', Icon: Rows3 },
  4: { title: '4-Strip', Icon: Grid2x2 },
};

const SOURCE_LABELS = {
  builtin: 'Built-in',
  library: 'Library',
  album: 'Album',
  uploads: 'Uploads',
  custom: 'My Mix',
};

const SEGMENT_TONES = ['bg-[#F3CC97]', 'bg-[#F283AF]', 'bg-[#C43670]'];

function StationeryWelcomeCamera() {
  return (
    <svg
      width="56"
      height="42"
      viewBox="0 0 64 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="21"
        y="8"
        width="22"
        height="10"
        rx="5"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="2.4"
      />
      <rect
        x="8"
        y="14"
        width="48"
        height="28"
        rx="11"
        fill="#FBD9E5"
        stroke="#C43670"
        strokeWidth="2.4"
      />
      <circle cx="32" cy="28" r="8.5" fill="#FBF4EB" stroke="#C43670" strokeWidth="2.4" />
      <circle cx="32" cy="28" r="4.5" fill="#F283AF" stroke="#C43670" strokeWidth="2" />
      <circle cx="30" cy="26" r="1.5" fill="#FBF4EB" />
      <circle cx="47" cy="21" r="2.2" fill="#F3CC97" stroke="#C43670" strokeWidth="1.6" />
      <ellipse cx="18" cy="33" rx="2.8" ry="1.6" fill="#F283AF" />
      <ellipse cx="46" cy="33" rx="2.8" ry="1.6" fill="#F283AF" />
      <path
        d="M57 3L58.4 6.6L62 8L58.4 9.4L57 13L55.6 9.4L52 8L55.6 6.6L57 3Z"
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
      className="relative flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border-2 border-[#C43670] bg-[#1E1E20]"
    >
      {showGuide ? (
        <>
          <div className="absolute inset-y-1.5 left-1/2 w-0 -translate-x-1/2 border-l-2 border-dashed border-[#F3CC97]" />
          <span className="absolute top-1.5 left-1.5 rounded-full bg-[#FBD9E5] px-1.5 py-0.5 text-xs leading-none font-extrabold text-[#6B1B3D]">
            P1
          </span>
          <span className="absolute top-1.5 right-1.5 rounded-full bg-[#F3CC97] px-1.5 py-0.5 text-xs leading-none font-extrabold text-[#6B1B3D]">
            P2
          </span>
        </>
      ) : (
        <span className="px-1.5 text-center text-xs leading-tight font-bold text-[#FBF4EB]">
          Clear
        </span>
      )}
    </div>
  );
}

function stepSummaryCopy(stepId, { mode, playersMode, showDuoGuide, shotCount, pickedPics }) {
  if (stepId === 'mode') {
    if (mode !== 'meme') {
      return 'Classic Booth';
    }
    if (playersMode === 'duo') {
      return showDuoGuide ? 'Meme · Duo (Guide)' : 'Meme · Duo';
    }
    return 'Meme · Solo';
  }
  if (stepId === 'poses') {
    const filled = (Array.isArray(pickedPics) ? pickedPics : []).filter(Boolean);
    const shotLabel = formatBoothShotCountLabel(shotCount);
    if (filled.length === 0) {
      return `${shotLabel} · Auto`;
    }
    if (shotCount === 1 && filled[0]?.title) {
      return `1 Shot · ${filled[0].title}`;
    }
    return `${shotLabel} (${filled.length}/${shotCount})`;
  }
  return 'Timer & Ready';
}

function getStepAnnouncement(stepId, stepNumber, totalSteps, mode, shotCount) {
  if (stepId === 'mode') {
    return `Step ${stepNumber} of ${totalSteps}: Mode and players.`;
  }
  if (stepId === 'poses') {
    return shotCount > 1
      ? `Step ${stepNumber} of ${totalSteps}: Choose shots and pick ${shotCount} poses in order.`
      : `Step ${stepNumber} of ${totalSteps}: Choose shots and pick a pose to copy.`;
  }
  return `Step ${stepNumber} of ${totalSteps}: Timer and ready to open ${
    mode === 'meme' ? 'Meme Challenge' : 'Classic Booth'
  } camera.`;
}

function optionCardClass(isSelected) {
  return `group flex flex-col justify-between gap-2.5 rounded-[16px] border-2 p-4 text-left text-[#6B1B3D] ${PRESS_FX} ${
    isSelected
      ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
      : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/65'
  }`;
}

export function BoothSetupWizard({
  mode = 'classic',
  playersMode = 'solo',
  showDuoGuide = true,
  shotCount = 1,
  picSource = 'builtin',
  pickedPics = [],
  countdownSec = 0,
  initialStepId = 'mode',
  systemMemes = [],
  selectedPackId = 'solo_photos',
  onSelectedPackIdChange,
  customMemes = [],
  onAddCustomMemes,
  onRemoveCustomMeme,
  onClearCustomMemes,
  onSaveUploadsAsAlbum,
  saveUploadsAlbumState = { status: 'idle', message: '' },
  albums = [],
  selectedMemeAlbumId = '',
  onSelectMemeAlbum,
  albumMemes = [],
  libraryMemes = [],
  onLibraryMemesLoaded,
  chosenMemeIds = [],
  onToggleChosenMeme,
  onClearChosenMix,
  quickStartLabel = 'Skip to Classic',
  isEditingExistingSession = false,
  setupNotice = null,
  onDismissSetupNotice,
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
  const helpHeadingId = useId();
  const stepHeadingRef = useRef(null);
  const helpDialogRef = useRef(null);
  const helpTriggerRef = useRef(null);
  const helpCloseBtnRef = useRef(null);
  const effectiveDeckScopeRef = useRef(picSource);

  const [stepId, setStepId] = useState(() => initialStepId || 'mode');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [slotFullFooterNotice, setSlotFullFooterNotice] = useState('');
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const steps = useMemo(() => getBoothSetupSteps({ mode }), [mode]);
  const resolvedStepIndex = Math.max(0, steps.indexOf(stepId));
  const resolvedStepId = steps[resolvedStepIndex] ?? 'mode';
  const prevStepIdRef = useRef(resolvedStepId);
  const stepNumber = resolvedStepIndex + 1;
  const totalSteps = steps.length;
  const isTimerOffBlocked = mode === 'meme' && shotCount > 1;
  const effectiveCountdownSec = isTimerOffBlocked && countdownSec === 0 ? 3 : countdownSec;
  const filledPics = useMemo(
    () => (Array.isArray(pickedPics) ? pickedPics.filter(Boolean).slice(0, shotCount) : []),
    [pickedPics, shotCount]
  );
  const isPosesReady = filledPics.length >= shotCount;
  const progressPercent = Math.round((stepNumber / Math.max(1, totalSteps)) * 100);

  // Focus & announce heading strictly on actual step transitions (never steal focus on mode/shot toggles).
  useEffect(() => {
    if (prevStepIdRef.current === resolvedStepId) {
      return;
    }
    prevStepIdRef.current = resolvedStepId;
    setSlotFullFooterNotice('');
    setLiveAnnouncement(
      getStepAnnouncement(resolvedStepId, stepNumber, totalSteps, mode, shotCount)
    );
    stepHeadingRef.current?.focus?.();
  }, [resolvedStepId, stepNumber, totalSteps, mode, shotCount]);

  useDialogFocusTrap({
    isOpen: isHelpOpen,
    dialogRef: helpDialogRef,
    initialFocusRef: helpCloseBtnRef,
    returnFocusRef: helpTriggerRef,
    onClose: () => setIsHelpOpen(false),
  });

  useEffect(() => {
    if (!isHelpOpen) {
      return undefined;
    }
    function handleOutsidePointerDown(event) {
      if (helpDialogRef.current && !helpDialogRef.current.contains(event.target)) {
        setIsHelpOpen(false);
      }
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [isHelpOpen]);

  function handleSelectModeInPlace(nextMode) {
    onSelectMode?.(nextMode);
    setLiveAnnouncement(
      nextMode === 'meme'
        ? 'Meme Challenge selected. Step 1 of 3.'
        : 'Classic Booth selected. Step 1 of 2.'
    );
  }

  function handleSelectPlayersInPlace(nextPlayers) {
    onSelectPlayersMode?.(nextPlayers);
  }

  function handleToggleDuoGuideInPlace() {
    const nextGuide = !showDuoGuide;
    onSelectDuoGuide?.(nextGuide);
    setLiveAnnouncement(nextGuide ? 'P1 and P2 framing guide on.' : 'P1 and P2 framing guide off.');
  }

  function handleSelectShotsInPlace(nextCount) {
    onSelectShotCount?.(nextCount);
    setLiveAnnouncement(`${formatBoothShotCountLabel(nextCount)} selected.`);
  }

  function handleChangePickedPics(nextSlots, effectiveScope) {
    effectiveDeckScopeRef.current = effectiveScope || picSource;
    onSelectPickedPics?.(nextSlots, effectiveScope || picSource);
  }

  function handleSelectTimerInPlace(nextSec) {
    if (isTimerOffBlocked && nextSec === 0) {
      return;
    }
    onSelectCountdown?.(nextSec);
    setLiveAnnouncement(
      nextSec === 0 ? 'Countdown timer turned off.' : `Countdown timer set to ${nextSec} seconds.`
    );
  }

  function handleAdvanceFromMode() {
    const nextSteps = getBoothSetupSteps({ mode });
    if (nextSteps[1]) {
      setStepId(nextSteps[1]);
    }
  }

  function handleContinueFromPoses() {
    if (!isPosesReady) {
      return;
    }
    onSelectPickedPics?.(filledPics, effectiveDeckScopeRef.current || picSource);
    setStepId('timer');
  }

  function handleContinueWithAutoPick() {
    onSelectPickedPics?.([], effectiveDeckScopeRef.current || picSource);
    setStepId('timer');
  }

  function handleOpenCamera() {
    onCompleteSetup?.({
      mode,
      playersMode,
      showDuoGuide,
      shotCount,
      picSource,
      deckScope: effectiveDeckScopeRef.current || picSource,
      pickedPics: filledPics,
      countdownSec: effectiveCountdownSec,
    });
  }

  function handleBack() {
    if (resolvedStepIndex <= 0) {
      return;
    }
    setStepId(steps[resolvedStepIndex - 1]);
  }

  const completedPriorSteps = steps.slice(0, resolvedStepIndex);
  const activeSourceLabel =
    SOURCE_LABELS[effectiveDeckScopeRef.current || picSource] || 'Built-in';

  return (
    <section
      data-booth-setup-wizard="true"
      data-setup-step={resolvedStepId}
      aria-labelledby={headingId}
      className={`mx-auto rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] ${
        resolvedStepId === 'poses' ? 'max-w-4xl' : 'max-w-2xl'
      }`}
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Slim Blush Planner Header — Segmented Capsule Gauge (DESIGN.md §5) + Help + Step 1 Quick Start */}
      <div className="booth-step-heading rounded-t-[22px] bg-sunset">
        <div className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p
              data-setup-step-counter="true"
              className="text-xs font-extrabold tracking-wide tabular-nums text-[#6B1B3D]"
            >
              Step {stepNumber} of {totalSteps}
            </p>
            <div
              role="progressbar"
              aria-label="Setup progress"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuetext={`Step ${stepNumber} of ${totalSteps} (${progressPercent}%)`}
              className="flex h-3 w-full max-w-[200px] gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] p-0.5"
            >
              {steps.map((id, idx) => {
                const isFilled = idx < stepNumber;
                const tone =
                  totalSteps === 2
                    ? idx === 0
                      ? 'bg-[#F3CC97]'
                      : 'bg-[#C43670]'
                    : SEGMENT_TONES[idx] || 'bg-[#C43670]';
                return (
                  <span
                    key={id}
                    aria-hidden="true"
                    className={`h-full flex-1 rounded-full transition-colors duration-200 motion-reduce:transition-none ${
                      isFilled ? tone : 'bg-[#FBD9E5]/60'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-nowrap">
            {isEditingExistingSession && typeof onResumeCamera === 'function' ? (
              <button
                type="button"
                data-setup-resume-camera="true"
                onClick={() => onResumeCamera()}
                className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] sm:flex-initial ${PRESS_FX}`}
              >
                <Camera className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                <span>Back to camera</span>
              </button>
            ) : resolvedStepId === 'mode' ? (
              <button
                type="button"
                data-setup-quick-start="true"
                onClick={() => onQuickStart?.()}
                className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-center text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] sm:flex-initial ${PRESS_FX}`}
              >
                <FastForward className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                <span className="leading-snug">{quickStartLabel}</span>
              </button>
            ) : null}

            <button
              ref={helpTriggerRef}
              type="button"
              data-booth-help-trigger="true"
              aria-haspopup="dialog"
              aria-expanded={isHelpOpen}
              aria-label="Help: booth guide and keyboard shortcuts"
              onClick={() => setIsHelpOpen(true)}
              className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              <HelpCircle className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
              <span>Help</span>
            </button>
          </div>
        </div>

        {/* Single-Line Scrollable Breadcrumb Strip */}
        {completedPriorSteps.length > 0 ? (
          <nav
            aria-label="Previous setup choices"
            data-setup-summary-chips="true"
            className="flex items-center gap-1 overflow-x-auto border-t-2 border-[#C43670]/20 bg-[#FBD9E5] px-4 py-1 whitespace-nowrap sm:px-6"
          >
            {completedPriorSteps.map((priorId, idx) => {
              const label = stepSummaryCopy(priorId, {
                mode,
                playersMode,
                showDuoGuide,
                shotCount,
                pickedPics,
              });
              return (
                <Fragment key={priorId}>
                  {idx > 0 ? (
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setStepId(priorId)}
                    aria-label={`Change ${label}`}
                    className={`inline-flex min-h-11 max-w-[220px] shrink-0 items-center rounded-full px-3 py-1 text-xs font-extrabold text-[#6B1B3D] underline decoration-[#C43670]/60 decoration-2 underline-offset-2 hover:bg-[#FBF4EB] ${PRESS_FX}`}
                  >
                    <span className="truncate">{label}</span>
                  </button>
                </Fragment>
              );
            })}
          </nav>
        ) : null}
        <div aria-hidden="true" className="h-0.5 w-full bg-[#C43670]/30" />
      </div>

      {/* Main Champagne Sheet */}
      <div className="space-y-5 px-4 pt-5 pb-6 sm:px-6 sm:pt-6 sm:pb-7">
        {setupNotice && typeof setupNotice.onUndo !== 'function' ? (
          <div
            data-setup-notice="true"
            role={setupNotice.tone === 'error' ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] py-1.5 pr-1.5 pl-3.5 text-xs font-bold text-[#6B1B3D] ${
              setupNotice.tone === 'error' ? 'bg-[#FBC2D6]' : 'bg-[#F3CC97]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
              <span className="min-w-0 break-words">{setupNotice.text}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {typeof onDismissSetupNotice === 'function' ? (
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={onDismissSetupNotice}
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#FBF4EB]/70 ${PRESS_FX}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {resolvedStepId === 'mode' ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h2
                  id={headingId}
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
                >
                  Pick a booth mode
                </h2>
                <p className="text-sm font-semibold text-[#6B1B3D]">
                  Tap to select. Your camera stays off until you tap Open Camera.
                </p>
              </div>
              <StationeryWelcomeCamera />
            </div>

            <div
              role="group"
              aria-label="Booth mode options"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              {[
                {
                  id: 'classic',
                  title: 'Classic Booth',
                  desc: 'Take a single photo with live filters. (2 steps)',
                  Icon: Camera,
                },
                {
                  id: 'meme',
                  title: 'Meme Challenge',
                  desc: 'Match poses solo or with a friend. (3 steps)',
                  Icon: Sparkles,
                },
              ].map(({ id, title, desc, Icon }) => {
                const isSelected = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-setup-option={`mode:${id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectModeInPlace(id)}
                    className={`min-h-[112px] ${optionCardClass(isSelected)}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-[12px] ${
                          isSelected ? 'bg-[#FBF4EB]' : 'bg-[#FBD9E5]'
                        }`}
                      >
                        <Icon className="h-5 w-5 text-[#C43670]" />
                      </span>
                      {isSelected ? (
                        <Check
                          className="h-4 w-4 stroke-[3] text-[#C43670]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>

                    <div className="space-y-0.5">
                      <span className="block text-base font-extrabold text-[#6B1B3D]">{title}</span>
                      <span
                        className={`block text-xs font-semibold ${
                          isSelected ? 'text-[#6B1B3D]' : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                        }`}
                      >
                        {desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {mode === 'meme' ? (
              <div
                data-setup-inline-players="true"
                className="space-y-3 border-t-2 border-[#C43670]/25 pt-4"
              >
                <div className="space-y-0.5">
                  <h3 className="text-sm font-extrabold text-[#6B1B3D]">How many people?</h3>
                  <p className="text-xs font-semibold text-[#9B5672]">
                    Shows solo or two-person built-in poses. Your uploads and library photos stay kept.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Player count options"
                  className="grid grid-cols-2 gap-3"
                >
                  {[
                    { id: 'solo', title: 'Solo', desc: 'Just you.', Icon: User },
                    { id: 'duo', title: 'Duo', desc: 'Two people side by side.', Icon: Users },
                  ].map(({ id, title, desc, Icon }) => {
                    const isSelected = playersMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-setup-option={`players:${id}`}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectPlayersInPlace(id)}
                        className={`min-h-[96px] ${optionCardClass(isSelected)}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            aria-hidden="true"
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-[12px] ${
                              isSelected ? 'bg-[#FBF4EB]' : 'bg-[#FBD9E5]'
                            }`}
                          >
                            <Icon className="h-4 w-4 text-[#C43670]" />
                          </span>
                          {isSelected ? (
                            <Check
                              className="h-4 w-4 stroke-[3] text-[#C43670]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </div>
                        <div className="space-y-0.5">
                          <span className="block text-sm font-extrabold text-[#6B1B3D]">
                            {title}
                          </span>
                          <span
                            className={`block text-xs font-semibold ${
                              isSelected
                                ? 'text-[#6B1B3D]'
                                : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                            }`}
                          >
                            {desc}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {playersMode === 'duo' ? (
                  <button
                    type="button"
                    data-setup-option="duo_guide:toggle"
                    aria-pressed={showDuoGuide}
                    onClick={handleToggleDuoGuideInPlace}
                    className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-[16px] border-2 px-3.5 py-2.5 text-left text-[#6B1B3D] ${PRESS_FX} ${
                      showDuoGuide
                        ? 'border-[#C43670] bg-[#FBD9E5] shadow-[0_2px_0_#C43670]'
                        : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <DuoGuideMiniPreview showGuide={showDuoGuide} />
                      <div className="min-w-0 space-y-0.5">
                        <span className="block text-sm font-extrabold text-[#6B1B3D]">
                          Show P1 | P2 framing guide
                        </span>
                        <span className="block text-xs font-semibold text-[#6B1B3D]">
                          Helps both of you stay in frame. Never saved on the photo.
                        </span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border-2 border-[#C43670] px-3 py-1 text-xs font-extrabold ${
                        showDuoGuide
                          ? 'bg-[#F3CC97] text-[#6B1B3D]'
                          : 'bg-[#FBF4EB] text-[#6B1B3D]'
                      }`}
                    >
                      {showDuoGuide ? 'On' : 'Off'}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        ) : resolvedStepId === 'poses' ? (
          <div className="space-y-4">
            {/* Compact Inline Shots Segmented Control (stacks cleanly on 360px so buttons never wrap tightly) */}
            <div className="flex flex-col gap-2 rounded-[16px] bg-[#FBD9E5] p-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="px-1 text-xs font-extrabold tracking-wide text-[#6B1B3D]">
                Shots
              </span>
              <div
                role="group"
                aria-label="Shot count options"
                className="grid w-full grid-cols-3 gap-1.5 sm:max-w-sm"
              >
                {MEME_CHALLENGE_SHOT_COUNTS.map((count) => {
                  const meta = SHOT_META[count] ?? SHOT_META[1];
                  const Icon = meta.Icon;
                  const isSelected = shotCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      data-setup-option={`shots:${count}`}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectShotsInPlace(count)}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-2 px-2 py-1.5 text-xs font-extrabold whitespace-nowrap tabular-nums text-[#6B1B3D] ${PRESS_FX} ${
                        isSelected
                          ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                          : 'border-transparent bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                      <span>{meta.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <BoothSetupPicPicker
              headingId={headingId}
              headingRef={stepHeadingRef}
              picSource={picSource}
              playersMode={playersMode}
              shotCount={shotCount}
              pickedPics={pickedPics}
              systemMemes={systemMemes}
              selectedPackId={selectedPackId}
              onSelectedPackIdChange={onSelectedPackIdChange}
              customMemes={customMemes}
              onAddCustomMemes={onAddCustomMemes}
              onRemoveCustomMeme={onRemoveCustomMeme}
              onClearCustomMemes={onClearCustomMemes}
              onSaveUploadsAsAlbum={onSaveUploadsAsAlbum}
              saveUploadsAlbumState={saveUploadsAlbumState}
              albums={albums}
              selectedMemeAlbumId={selectedMemeAlbumId}
              onSelectMemeAlbum={onSelectMemeAlbum}
              albumMemes={albumMemes}
              libraryMemes={libraryMemes}
              onLibraryMemesLoaded={onLibraryMemesLoaded}
              chosenMemeIds={chosenMemeIds}
              onToggleChosenMeme={onToggleChosenMeme}
              onClearChosenMix={onClearChosenMix}
              onSlotFullNoticeChange={setSlotFullFooterNotice}
              onChangeSource={(nextSource) => {
                effectiveDeckScopeRef.current = nextSource;
                onSelectPicSource?.(nextSource);
              }}
              onChangePickedPics={handleChangePickedPics}
            />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Timer &amp; ready
              </h2>
              <p className="text-sm font-semibold text-[#6B1B3D]">
                Choose a countdown, review your setup, then tap Open Camera when you&apos;re set.
              </p>
            </div>

            {isTimerOffBlocked ? (
              <p
                role="note"
                className="rounded-[14px] bg-[#FBD9E5] px-3.5 py-2.5 text-xs font-bold text-[#6B1B3D]"
              >
                Strips need a timer so you have time between shots. Pick 3s, 5s, or 10s (1.2s pause
                between shots).
              </p>
            ) : null}

            <div
              role="group"
              aria-label="Countdown timer options"
              className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            >
              {BOOTH_COUNTDOWN_SECONDS.map((sec) => {
                const isDisabled = isTimerOffBlocked && sec === 0;
                const isSelected = effectiveCountdownSec === sec && !isDisabled;
                const numeral = formatBoothTimerLabel(sec);

                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={isDisabled}
                    data-setup-option={`timer:${sec}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectTimerInPlace(sec)}
                    className={`min-h-[92px] ${optionCardClass(isSelected)}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 text-xl font-extrabold tracking-wide tabular-nums ${
                          isSelected
                            ? 'text-[#6B1B3D]'
                            : 'text-[#C43670] group-hover:text-[#6B1B3D]'
                        }`}
                      >
                        <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{numeral}</span>
                      </span>
                      {isSelected ? (
                        <Check
                          className="h-4 w-4 stroke-[3] text-[#C43670]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>

                    <span
                      className={`block text-xs font-semibold ${
                        isSelected ? 'text-[#6B1B3D]' : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
                      }`}
                    >
                      {TIMER_DESCRIPTIONS[sec]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Zebra-Striped Editable Session Summary (DESIGN.md §4) */}
            <div
              data-setup-summary="true"
              className="overflow-hidden rounded-[18px] border-2 border-[#C43670] text-[#6B1B3D]"
            >
              <div className="border-b-2 border-[#C43670]/30 bg-[#F3CC97] px-3.5 py-2">
                <h3 className="text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase">
                  Your session summary
                </h3>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FBF4EB] px-3.5 py-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-[#9B5672]">Mode &amp; Players</p>
                  <p className="text-sm font-extrabold text-[#6B1B3D]">
                    {mode === 'meme'
                      ? `Meme Challenge · ${playersMode === 'duo' ? 'Duo' : 'Solo'}${
                          playersMode === 'duo'
                            ? showDuoGuide
                              ? ' · P1 | P2 guide on'
                              : ' · No guide'
                            : ''
                        }`
                      : 'Classic Booth · Live filters'}
                  </p>
                </div>
                <button
                  type="button"
                  data-setup-edit-step="mode"
                  onClick={() => setStepId('mode')}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                >
                  <Pencil className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>Edit mode</span>
                </button>
              </div>

              {mode === 'meme' ? (
                <div className="space-y-2.5 border-t-2 border-[#C43670]/25 bg-[#FBD9E5] px-3.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-[#6B1B3D]">Shots &amp; Poses</p>
                      <p className="text-sm font-extrabold tabular-nums text-[#6B1B3D]">
                        {formatBoothShotCountLabel(shotCount)} ·{' '}
                        {filledPics.length > 0
                          ? `${filledPics.length} chosen in order`
                          : `Auto-picks from ${activeSourceLabel}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-setup-edit-step="poses"
                      onClick={() => setStepId('poses')}
                      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Edit poses</span>
                    </button>
                  </div>

                  {filledPics.length > 0 ? (
                    <div
                      data-setup-summary-poses="true"
                      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                    >
                      {filledPics.map((item, idx) => (
                        <div
                          key={`${item.id}-${idx}`}
                          data-summary-pose-slot={idx + 1}
                          className="flex flex-col rounded-[12px] border-2 border-[#C43670] bg-[#FBF4EB]"
                        >
                          <div className="relative aspect-square w-full overflow-hidden rounded-t-[10px] bg-[#1E1E20]">
                            <img
                              src={item.thumbnailUrl || item.imageUrl}
                              alt={`Shot #${idx + 1}: ${item.title}`}
                              crossOrigin={item.requiresCors ? 'anonymous' : undefined}
                              className="h-full w-full object-contain"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 left-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[#FBF4EB] bg-[#C43670] px-1 text-xs leading-none font-extrabold tabular-nums text-[#FBF4EB]"
                            >
                              #{idx + 1}
                            </span>
                          </div>
                          <p className="truncate px-2 py-1.5 text-xs font-extrabold text-[#6B1B3D]">
                            {item.title}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {setupNotice && typeof setupNotice.onUndo === 'function' ? (
        <div
          className={`pointer-events-none fixed inset-x-3 z-30 flex justify-center ${
            resolvedStepId === 'poses'
              ? 'bottom-[max(5.5rem,calc(4.75rem+env(safe-area-inset-bottom)))] md:bottom-[max(1.25rem,env(safe-area-inset-bottom))]'
              : 'bottom-[max(1rem,env(safe-area-inset-bottom))]'
          }`}
        >
          <div
            data-setup-notice="true"
            data-setup-undo-toast="true"
            role={setupNotice.tone === 'error' ? 'alert' : 'status'}
            onMouseEnter={() => setupNotice.onPauseTimer?.()}
            onMouseLeave={() => setupNotice.onResumeTimer?.()}
            onFocus={() => setupNotice.onPauseTimer?.()}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setupNotice.onResumeTimer?.();
              }
            }}
            className="pointer-events-auto flex w-full max-w-lg flex-wrap items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] py-1.5 pr-1.5 pl-3.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
              <span className="min-w-0 break-words">{setupNotice.text}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setupNotice.onUndo()}
                className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBD9E5] ${PRESS_FX}`}
              >
                <Undo2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>{setupNotice.undoLabel || 'Undo'}</span>
              </button>
              {typeof onDismissSetupNotice === 'function' ? (
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={onDismissSetupNotice}
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#FBF4EB]/70 ${PRESS_FX}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Footer Bar — sticky on mobile Step 2 so Casey always sees progress, slot-full notice & Next CTA */}
      <div
        className={`rounded-b-[22px] bg-[#FBD9E5] px-4 py-3 sm:px-6 ${
          resolvedStepId === 'poses'
            ? 'sticky bottom-0 z-10 md:static [@media(max-height:540px)]:static'
            : ''
        }`}
      >
        <div
          aria-hidden="true"
          className="-mx-4 -mt-3 mb-3 h-0.5 bg-[#C43670]/30 sm:-mx-6"
        />
        {resolvedStepId === 'poses' && slotFullFooterNotice ? (
          <p
            role="status"
            data-setup-sticky-slot-notice="true"
            className="mb-2 flex items-center gap-1.5 rounded-[12px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] md:hidden"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
            <span>{slotFullFooterNotice}</span>
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {resolvedStepIndex > 0 ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBack}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Back</span>
              </button>
              {resolvedStepId === 'poses' ? (
                <span className="text-xs font-extrabold tabular-nums text-[#6B1B3D] md:hidden">
                  {filledPics.length}/{shotCount} picked
                </span>
              ) : null}
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6B1B3D]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>Stays on your device. No GPS saved.</span>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {resolvedStepId === 'timer' ? (
              <>
                <p className="hidden items-center gap-1.5 text-xs font-bold text-[#6B1B3D] sm:inline-flex">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                  <span>Private on-device camera</span>
                </p>
                <button
                  type="button"
                  data-setup-open-camera="true"
                  onClick={handleOpenCamera}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-5 py-2 text-sm font-extrabold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
                >
                  <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Open Camera</span>
                </button>
              </>
            ) : resolvedStepId === 'poses' ? (
              <>
                {filledPics.length === 0 ? (
                  <button
                    type="button"
                    data-setup-autopick-continue="true"
                    onClick={handleContinueWithAutoPick}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                  >
                    <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    <span>Auto-pick in camera</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  data-setup-continue-pics="true"
                  disabled={!isPosesReady}
                  onClick={handleContinueFromPoses}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-5 py-2 text-sm font-extrabold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:shadow-none disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`}
                >
                  <span>Next: Timer &amp; Ready</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                data-setup-next="true"
                onClick={handleAdvanceFromMode}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-5 py-2 text-sm font-extrabold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
              >
                <span>{mode === 'meme' ? 'Next: Shots & Poses' : 'Next: Timer & Ready'}</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Contextual Booth Guide & Keyboard Shortcuts Dialog */}
      {isHelpOpen ? (
        <>
          <div
            aria-hidden="true"
            onClick={() => setIsHelpOpen(false)}
            className="fixed inset-0 z-50 bg-[#1E1E20]/45"
          />
          <div
            ref={helpDialogRef}
            id="booth-help-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={helpHeadingId}
            className="fixed top-1/2 left-1/2 z-50 max-h-[82dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-3 overflow-y-auto rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] p-5 text-[#6B1B3D] shadow-[0_2px_0_#C43670]"
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#C43670]/25 pb-2.5">
              <h2 id={helpHeadingId} className="text-base font-extrabold text-[#C43670]">
                Photo Booth Guide
              </h2>
              <button
                ref={helpCloseBtnRef}
                type="button"
                aria-label="Done, close guide"
                onClick={() => setIsHelpOpen(false)}
                className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Done</span>
              </button>
            </div>

            <ul className="space-y-2 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
              <li>
                <strong className="font-extrabold">Hearts &amp; My Mix:</strong> Tap the heart on
                any Built-in, Library, or uploaded photo to save favorites into your My Mix tab.
              </li>
              <li>
                <strong className="font-extrabold">Uploads vs Library:</strong> Device uploads stay
                saved locally in this browser (no cloud quota used) until you choose Save set as
                album (up to 25 photos).
              </li>
              <li>
                <strong className="font-extrabold">Mirror &amp; Strips:</strong> Mirror flips both
                the live preview and saved shot (turn Mirror off if wearing text). Multi-shot strips
                pause 1.2s between shots automatically.
              </li>
              <li>
                <strong className="font-extrabold">Privacy &amp; Sharing:</strong> Camera stays on
                your device and GPS metadata is stripped on download. Desktop browsers without file
                sharing download the image for easy attaching.
              </li>
            </ul>

            <div className="space-y-1.5 rounded-[14px] bg-[#FBD9E5] p-3 text-xs font-bold text-[#6B1B3D]">
              <p className="font-extrabold uppercase tracking-wide">Capture shortcuts</p>
              <p>
                <code>Space</code> Take photo · <code>R</code> Roll pose · <code>M</code> Mirror ·{' '}
                <code>F</code> Filters · <code>T</code> Timer · <code>P</code> Choose pose ·{' '}
                <code>Esc</code> Cancel / close
              </p>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
