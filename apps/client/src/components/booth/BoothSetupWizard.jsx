import { BOOTH_COUNTDOWN_SECONDS, MEME_CHALLENGE_SHOT_COUNTS } from '@photostudio/shared';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronRight,
  Columns2,
  FastForward,
  Grid2x2,
  Rows3,
  ShieldCheck,
  Sparkles,
  Timer,
  User,
  Users,
} from 'lucide-react';
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  formatBoothShotCountLabel,
  formatBoothTimerLabel,
  getBoothSetupSteps,
} from '../../lib/booth-setup-storage';
import { BoothSetupPicPicker } from './BoothSetupPicPicker';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[1px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

const TIMER_DESCRIPTIONS = {
  0: 'No timer',
  3: 'Quick count',
  5: 'Time to step back',
  10: 'Hands-free',
};

const SHOT_META = {
  1: {
    title: '1 Shot',
    desc: 'One pose, side by side or stacked.',
    Icon: Columns2,
  },
  3: {
    title: '3-Strip',
    desc: 'Three poses in a row.',
    Icon: Rows3,
  },
  4: {
    title: '4-Strip',
    desc: 'Four poses as a strip or 2×2 grid.',
    Icon: Grid2x2,
  },
};

function DuoGuideMiniPreview({ showGuide }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-14 w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#1E1E20]"
    >
      {showGuide ? (
        <>
          <div className="absolute inset-y-2 left-1/2 w-0 -translate-x-1/2 border-l-2 border-dashed border-[#F3CC97]" />
          <span className="absolute bottom-1.5 left-2 rounded-full bg-[#FBD9E5] px-2 py-0.5 text-xs leading-none font-extrabold text-[#6B1B3D]">
            P1
          </span>
          <span className="absolute right-2 bottom-1.5 rounded-full bg-[#F3CC97] px-2 py-0.5 text-xs leading-none font-extrabold text-[#6B1B3D]">
            P2
          </span>
        </>
      ) : (
        <span className="text-xs font-semibold text-[#FBF4EB]/80">Clean frame</span>
      )}
    </div>
  );
}

function stepSummaryCopy(stepId, { mode, playersMode, showDuoGuide, shotCount, pickedPics }) {
  if (stepId === 'mode') {
    return mode === 'meme' ? 'Meme Challenge' : 'Classic Booth';
  }
  if (stepId === 'players') {
    return playersMode === 'duo' ? 'Duo' : 'Solo';
  }
  if (stepId === 'duo_guide') {
    return showDuoGuide ? 'Split guide' : 'No guide';
  }
  if (stepId === 'shots') {
    return formatBoothShotCountLabel(shotCount);
  }
  if (stepId === 'pick_pics') {
    const filled = (Array.isArray(pickedPics) ? pickedPics : []).filter(Boolean);
    if (shotCount === 1 && filled[0]?.title) {
      return filled[0].title;
    }
    return filled.length === 1 ? '1 photo' : `${filled.length} photos`;
  }
  return '';
}

function getStepAnnouncement(stepId, stepNumber, totalSteps, shotCount) {
  if (stepId === 'mode') {
    return `Step ${stepNumber} of ${totalSteps}: Pick a booth mode.`;
  }
  if (stepId === 'players') {
    return `Step ${stepNumber} of ${totalSteps}: Choose Solo or Duo.`;
  }
  if (stepId === 'duo_guide') {
    return `Step ${stepNumber} of ${totalSteps}: Turn the split guide on or off.`;
  }
  if (stepId === 'shots') {
    return `Step ${stepNumber} of ${totalSteps}: Choose how many shots to take.`;
  }
  if (stepId === 'pick_pics') {
    return shotCount > 1
      ? `Step ${stepNumber} of ${totalSteps}: Pick ${shotCount} photos in order.`
      : `Step ${stepNumber} of ${totalSteps}: Pick a photo to copy.`;
  }
  if (stepId === 'preview') {
    return shotCount > 1
      ? `Step ${stepNumber} of ${totalSteps}: Preview your ${shotCount} chosen poses in order.`
      : `Step ${stepNumber} of ${totalSteps}: Preview your chosen pose.`;
  }
  return `Step ${stepNumber} of ${totalSteps}: Set a timer to open the camera.`;
}

function optionCardClass(isSelected) {
  return `group flex flex-col justify-between gap-3 rounded-[16px] p-4 text-left text-[#6B1B3D] ${PRESS_FX} ${
    isSelected
      ? 'border-2 border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
      : 'border border-[#C43670]/45 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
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
  quickStartLabel = 'Skip to Classic',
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
  const filledPics = (Array.isArray(pickedPics) ? pickedPics : []).filter(Boolean);
  const isMultiPickReady = filledPics.length >= shotCount;
  const progressPercent = Math.round((stepNumber / Math.max(1, totalSteps)) * 100);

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

  function handleContinueMultiPics() {
    if (!isMultiPickReady) {
      return;
    }
    markVisited('pick_pics');
    onSelectPickedPics?.(filledPics.slice(0, shotCount), effectiveDeckScopeRef.current || picSource);
    advanceFrom('pick_pics', { mode, playersMode });
  }

  function handleContinueFromPreview() {
    markVisited('preview');
    advanceFrom('preview', { mode, playersMode });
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
      pickedPics: filledPics,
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
  const completedPriorSteps = steps
    .slice(0, resolvedStepIndex)
    .filter((priorId) => priorId !== 'preview');

  return (
    <section
      data-booth-setup-wizard="true"
      data-setup-step={resolvedStepId}
      aria-labelledby={headingId}
      className={`mx-auto overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] ${
        resolvedStepId === 'pick_pics' || resolvedStepId === 'preview' ? 'max-w-4xl' : 'max-w-xl'
      }`}
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Slim Blush Planner Header */}
      <div className="border-b border-[#C43670]/35 bg-[#FBD9E5]">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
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
              aria-valuenow={stepNumber}
              aria-valuemin={1}
              aria-valuemax={totalSteps}
              className="h-2 w-full max-w-[180px] overflow-hidden rounded-full border border-[#C43670]/60 bg-[#FBF4EB]"
            >
              <div
                style={{ width: `${progressPercent}%` }}
                className="h-full rounded-full bg-[#C43670] transition-[width] duration-200 ease-out motion-reduce:transition-none"
              />
            </div>
          </div>

          {isEditingExistingSession && typeof onResumeCamera === 'function' ? (
            <button
              type="button"
              data-setup-resume-camera="true"
              onClick={() => onResumeCamera()}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              <Camera className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Back to camera</span>
            </button>
          ) : (
            <button
              type="button"
              data-setup-quick-start="true"
              onClick={() => onQuickStart?.()}
              className={`inline-flex min-h-11 max-w-[60%] shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              <FastForward className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span className="truncate">{quickStartLabel}</span>
            </button>
          )}
        </div>

        {/* Dedicated Single-Line Breadcrumb Strip (Wireframe-Matched) */}
        {completedPriorSteps.length > 0 ? (
          <nav
            aria-label="Previous setup choices"
            data-setup-summary-chips="true"
            className="flex items-center gap-1 overflow-x-auto border-t border-[#C43670]/25 bg-[#FBD9E5]/65 px-4 py-1 whitespace-nowrap sm:px-6"
          >
            {completedPriorSteps.map((priorId, idx) => {
              const label = stepSummaryCopy(priorId, {
                mode,
                playersMode,
                showDuoGuide,
                shotCount,
                pickedPics,
              });
              const isLastPrior = idx === completedPriorSteps.length - 1;
              return (
                <Fragment key={priorId}>
                  {idx > 0 ? (
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 text-[#9B5672]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setStepId(priorId)}
                    aria-label={`Change ${label}`}
                    className={`inline-flex min-h-11 max-w-[160px] shrink-0 items-center rounded-full px-2.5 py-1 text-xs hover:bg-[#FBF4EB] ${
                      isLastPrior ? 'font-extrabold text-[#6B1B3D]' : 'font-bold text-[#6B1B3D]'
                    } ${PRESS_FX}`}
                  >
                    <span className="truncate">{label}</span>
                  </button>
                </Fragment>
              );
            })}
          </nav>
        ) : null}
      </div>

      {/* Main Champagne Sheet — One Clear Decision Per Screen */}
      <div className="space-y-5 px-4 pt-6 pb-6 sm:px-6 sm:pt-7 sm:pb-7">
        {resolvedStepId === 'mode' ? (
          <>
            <div className="space-y-1">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Pick a booth mode
              </h2>
              <p className="text-sm font-semibold text-[#6B1B3D]">
                Your camera stays off until you&apos;re ready.
              </p>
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
                  desc: 'Take a photo with live filters.',
                  Icon: Camera,
                },
                {
                  id: 'meme',
                  title: 'Meme Challenge',
                  desc: 'Match poses on your own or with a friend.',
                  Icon: Sparkles,
                },
              ].map(({ id, title, desc, Icon }) => {
                const isSelected = showSelectionForCurrentStep && mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-setup-option={`mode:${id}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickMode(id)}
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
          </>
        ) : resolvedStepId === 'players' ? (
          <>
            <div className="space-y-1">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                How many people?
              </h2>
              <p className="text-sm font-semibold text-[#6B1B3D]">
                We&apos;ll show solo or two-person poses to match.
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
                  title: 'Solo',
                  desc: 'Just you.',
                  Icon: User,
                },
                {
                  id: 'duo',
                  title: 'Duo',
                  desc: 'Two people, with an optional split guide.',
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
          </>
        ) : resolvedStepId === 'duo_guide' ? (
          <>
            <div className="space-y-1">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Turn on the split guide?
              </h2>
              <p className="text-sm font-semibold text-[#6B1B3D]">
                Helps both of you stay in frame. It won&apos;t show up in the saved photo.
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
                  title: 'Show guide',
                  desc: 'Center line with P1 and P2 labels.',
                },
                {
                  value: false,
                  key: 'off',
                  title: 'No guide',
                  desc: 'Keep the camera screen clear.',
                },
              ].map(({ value, key, title, desc }) => {
                const isSelected = showSelectionForCurrentStep && showDuoGuide === value;
                return (
                  <button
                    key={key}
                    type="button"
                    data-setup-option={`duo_guide:${key}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickDuoGuide(value)}
                    className={optionCardClass(isSelected)}
                  >
                    <DuoGuideMiniPreview showGuide={value} />
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="block text-base font-extrabold text-[#6B1B3D]">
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
                      {isSelected ? (
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 stroke-[3] text-[#C43670]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : resolvedStepId === 'shots' ? (
          <>
            <div className="space-y-1">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                How many shots?
              </h2>
              <p className="text-sm font-semibold text-[#6B1B3D]">
                Choose a single photo or a strip.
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
                      <span className="block text-base font-extrabold tabular-nums text-[#6B1B3D]">
                        {meta.title}
                      </span>
                      <span
                        className={`block text-xs font-semibold ${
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
        ) : resolvedStepId === 'pick_pics' ? (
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
          />
        ) : resolvedStepId === 'preview' ? (
          <div data-setup-preview-step="true" className="space-y-4">
            <div className="space-y-1">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                {shotCount > 1 ? 'Preview your poses' : 'Preview your pose'}
              </h2>
              <p className="text-sm font-semibold text-[#6B1B3D]">
                {shotCount > 1
                  ? 'These will show beside your camera in this order.'
                  : 'This will show beside your camera while you pose.'}
              </p>
            </div>

            <div
              data-setup-preview-grid="true"
              className={`grid gap-3 ${
                shotCount === 1
                  ? 'mx-auto max-w-xs grid-cols-1'
                  : shotCount === 3
                    ? 'grid-cols-2 sm:grid-cols-3'
                    : 'grid-cols-2 md:grid-cols-4'
              }`}
            >
              {filledPics.slice(0, shotCount).map((item, idx) => (
                <div
                  key={`${item.id}-${idx}`}
                  data-preview-slot={idx + 1}
                  className="flex flex-col overflow-hidden rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] shadow-[0_2px_0_#C43670]"
                >
                  <div className="relative aspect-square w-full bg-[#1E1E20]">
                    <img
                      src={item.imageUrl || item.thumbnailUrl}
                      alt={`Shot #${idx + 1}: ${item.title}`}
                      crossOrigin={item.requiresCors ? 'anonymous' : undefined}
                      className="h-full w-full object-contain"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-[#FBF4EB] bg-[#C43670] px-1.5 text-xs leading-none font-extrabold tabular-nums text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D]"
                    >
                      {idx + 1}
                    </span>
                  </div>
                  <p className="truncate px-3 py-2 text-xs font-extrabold text-[#6B1B3D]">
                    {item.title}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1">
              <h2
                id={headingId}
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-xl font-extrabold tracking-tight text-[#C43670] focus:outline-none sm:text-2xl"
              >
                Set a timer
              </h2>
              <p className="text-sm font-semibold text-[#6B1B3D]">
                Your camera opens as soon as you pick one.
              </p>
            </div>

            {isTimerOffBlocked ? (
              <p
                role="note"
                className="rounded-[12px] bg-[#FBD9E5] px-3 py-2 text-xs font-bold text-[#6B1B3D]"
              >
                Strips need a timer so you have time between shots. Pick 3s, 5s, or 10s.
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
                const numeral = formatBoothTimerLabel(sec);

                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={isDisabled}
                    data-setup-option={`timer:${sec}`}
                    aria-pressed={isSelected}
                    onClick={() => handlePickTimer(sec)}
                    className={`min-h-[96px] ${optionCardClass(isSelected)}`}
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
          </>
        )}
      </div>

      {/* Single Clean Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#C43670]/35 bg-[#FBD9E5]/85 px-4 py-3 sm:px-6">
        {resolvedStepIndex > 0 ? (
          <button
            type="button"
            onClick={handleBack}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Back</span>
          </button>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B1B3D]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span>Stays on your device. No GPS saved.</span>
          </p>
        )}

        {resolvedStepId === 'pick_pics' && shotCount > 1 ? (
          <button
            type="button"
            data-setup-continue-pics="true"
            disabled={!isMultiPickReady}
            onClick={handleContinueMultiPics}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-xs font-extrabold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:shadow-none disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`}
          >
            <span>Next: Preview</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : resolvedStepId === 'preview' ? (
          <button
            type="button"
            data-setup-preview-continue="true"
            onClick={handleContinueFromPreview}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-4 py-2 text-xs font-extrabold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
          >
            <span>Next: Timer</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </section>
  );
}
