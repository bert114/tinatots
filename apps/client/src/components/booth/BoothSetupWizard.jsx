import { changeSurface } from '../../lib/surface-motion';
import { BOOTH_COUNTDOWN_SECONDS, MEME_CHALLENGE_SHOT_COUNTS } from '@photostudio/shared';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  FastForward,
  HelpCircle,
  Pencil,
  Shuffle,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  formatBoothShotCountLabel,
  formatBoothTimerLabel,
  getBoothSetupSteps,
} from '../../lib/booth-setup-storage';
import { getDefaultSystemMemes, resolveActiveMemeDeck } from '../../lib/meme-presets';
import { BoothHelpDialog } from './BoothHelpDialog';
import { BoothPropOptions } from './BoothPropOptions';
import { BoothSetupPicPicker } from './BoothSetupPicPicker';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

const SOURCE_LABELS = {
  builtin: 'Built-in',
  library: 'Library',
  album: 'Album',
  uploads: 'Uploads',
  custom: 'My Mix',
};

const MEME_STRIP_PREVIEWS = [
  { id: 'mind_blown', src: '/memes/solo-cat-mind-blown.png' },
  { id: 'personal_space', src: '/memes/duo-cat-personal-space.png' },
  { id: 'side_eye', src: '/memes/duo-cat-the-side-eye.png' },
];

function ClassicBoothStudioPreview() {
  return (
    <div
      data-mode-preview="classic"
      className="bs-booth-studio-mat grid grid-cols-2 gap-1.5 overflow-hidden rounded-[14px] border-2 border-[#C43670] bg-[#1E1E20] p-1.5"
    >
      <img
        src="/memes/solo-cat-midnight-scream.png"
        alt="Black cat with a surprised expression"
        className="h-full min-h-0 w-full rounded-[9px] object-cover"
      />
      <img
        src="/memes/solo-cat-awkward-smile.png"
        alt="White cat with a tiny smile"
        className="h-full min-h-0 w-full rounded-[9px] object-cover"
      />
    </div>
  );
}

function MemeChallengeStudioPreview() {
  return (
    <div
      data-mode-preview="meme"
      className="bs-booth-studio-mat grid grid-cols-[1.55fr_1fr] gap-1.5 overflow-hidden rounded-[14px] border-2 border-[#C43670] bg-[#1E1E20] p-1.5"
    >
      <div className="min-h-0 overflow-hidden rounded-[9px] bg-[#1E1E20]">
        <img
          src="/memes/duo-cat-camera-inspectors.png"
          alt="Meme Challenge pose matching sample"
          className="h-full w-full object-cover object-[center_20%]"
        />
      </div>

      <div
        aria-label="3-shot photo strip preview"
        className="grid min-h-0 grid-rows-3 gap-1 overflow-hidden rounded-[9px] bg-[#FBF4EB] p-1"
      >
        {MEME_STRIP_PREVIEWS.map(({ id, src }) => (
          <div key={id} className="min-h-0 overflow-hidden rounded-[5px] bg-[#1E1E20]">
            <img
              src={src}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover object-[center_20%]"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function DuoGuideMiniPreview({ showGuide }) {
  return (
    <div
      aria-hidden="true"
      className="relative hidden h-12 w-24 min-[380px]:flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] border-2 border-[#C43670] bg-[#1E1E20]"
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

const STEP_LABELS = {
  mode: 'Mode',
  players: 'Players',
  shots: 'Shots',
  poses: 'Poses',
  props: 'Props',
  timer: 'Timer',
};

const NEXT_LABELS = {
  players: 'Choose players',
  shots: 'Choose shots',
  poses: 'Choose poses',
  props: 'Choose prop',
  timer: 'Set timer',
};

function SetupProgress({ steps, current, onReturn }) {
  return (
    <ol className="bs-setup-steps" aria-label="Camera setup steps">
      {steps.map((id, index) => {
        const complete = index < current;
        const content = (
          <>
            <span className="bs-setup-marker" aria-hidden="true">
              {complete ? <Check size={16} strokeWidth={3} /> : index + 1}
            </span>
            {STEP_LABELS[id]}
          </>
        );
        return (
          <li key={id} aria-current={index === current ? 'step' : undefined} data-complete={complete}>
            {complete ? (
              <button
                type="button"
                aria-label={`Return to ${STEP_LABELS[id]}`}
                className={PRESS_FX}
                onClick={() => onReturn(id)}
              >
                {content}
              </button>
            ) : (
              <span>{content}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function BoothSetupWizard({
  mode = 'classic',
  accessory = 'off',
  onAccessoryChange,
  playersMode = 'solo',
  showDuoGuide = true,
  shotCount = 1,
  picSource = 'builtin',
  pickedPics = [],
  countdownSec = 0,
  initialStepId = 'mode',
  systemMemes = getDefaultSystemMemes(),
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
  quickStartLabel = 'Open camera now',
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
  onOpenTogetherBooth,
}) {
  const headingId = useId();
  const wizardSectionRef = useRef(null);
  const setupFooterRef = useRef(null);
  const stepHeadingRef = useRef(null);
  const helpTriggerRef = useRef(null);
  const effectiveDeckScopeRef = useRef(picSource);

  const [stepId, setStepId] = useState(() => initialStepId || 'mode');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [slotFullFooterNotice, setSlotFullFooterNotice] = useState('');
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const steps = useMemo(() => getBoothSetupSteps({ mode }), [mode]);
  const resolvedStepIndex = Math.max(0, steps.indexOf(stepId));
  const resolvedStepId = steps[resolvedStepIndex] ?? 'mode';
  const prevStepIdRef = useRef(isEditingExistingSession ? null : resolvedStepId);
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

  const shotPreviews = resolveActiveMemeDeck({ playersMode, packId: selectedPackId, systemMemes });
  const propLabel = accessory === 'cowboy-hat' ? 'Cowboy Hat' : accessory === 'sunglasses' ? 'Sunglasses' : 'No prop';
  const stepTitle = {
    mode: 'Pick a booth mode',
    props: 'Choose a prop',
    players: "Who's in the photo?",
    shots: 'How many shots?',
    poses: shotCount === 1 ? 'Pick a pose to copy' : `Pick ${shotCount} poses in order`,
    timer: 'Set your countdown',
  }[resolvedStepId];
  const guidance = {
    mode: 'Your camera stays off until you open it.',
    props: 'Keep your portrait simple or try a face-tracking accessory.',
    players: 'Match poses alone or with a friend.',
    shots: shotCount === 1
      ? 'One photo, one pose. Choose a strip for more.'
      : `Choose ${shotCount} poses next. Each shot has a countdown.`,
    poses: shotCount === 1
      ? 'Choose a reference photo or let Shuffle pick one.'
      : 'Pick your favorites. Shuffle can fill the rest.',
    timer: isTimerOffBlocked
      ? 'Choose a countdown for each shot in your strip.'
      : effectiveCountdownSec
        ? `The photo will be taken ${effectiveCountdownSec} seconds after you press the shutter.`
        : 'With the timer off, the shutter takes the photo immediately.',
  }[resolvedStepId];

  // Keep the same starting point even after scrolling through a long pose list.
  useLayoutEffect(() => {
    if (prevStepIdRef.current === resolvedStepId) return;
    prevStepIdRef.current = resolvedStepId;
    setSlotFullFooterNotice('');
    setLiveAnnouncement(`Step ${stepNumber} of ${totalSteps}. ${STEP_LABELS[resolvedStepId]}.`);
    stepHeadingRef.current?.focus({ preventScroll: true });
    wizardSectionRef.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
  }, [resolvedStepId, stepNumber, totalSteps]);

  function moveToStep(id) {
    changeSurface('setup', () => setStepId(id), { backwards: steps.indexOf(id) < resolvedStepIndex });
  }

  function handleSelectModeInPlace(nextMode) {
    onSelectMode?.(nextMode);
    setLiveAnnouncement(
      nextMode === 'meme'
        ? 'Meme Challenge selected. Choose Solo or Duo.'
        : 'Classic Booth selected. Next, choose a prop.'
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

  const nextStepId = steps[resolvedStepIndex + 1];

  function handleContinueFromPoses() {
    const scope = effectiveDeckScopeRef.current || picSource;
    const completed = isPosesReady ? filledPics : pickAutoPosesForSetup(scope, filledPics);
    onSelectPickedPics?.(completed, scope);
    moveToStep('timer');
  }

  function pickAutoPosesForSetup(scope, existingPicks = []) {
    const fallbackBuiltin =
      Array.isArray(systemMemes) && systemMemes.length > 0 ? systemMemes : getDefaultSystemMemes();
    const playerFilteredBuiltin = fallbackBuiltin.filter(
      (item) => item.players === playersMode || item.players === 'both'
    );
    const packFilteredBuiltin =
      selectedPackId && selectedPackId !== 'all'
        ? playerFilteredBuiltin.filter((item) => item.packId === selectedPackId)
        : playerFilteredBuiltin;
    const builtinPool =
      packFilteredBuiltin.length > 0
        ? packFilteredBuiltin
        : playerFilteredBuiltin.length > 0
          ? playerFilteredBuiltin
          : fallbackBuiltin;

    const chosenSet = new Set(chosenMemeIds);
    let candidatePool = builtinPool;
    if (scope === 'uploads' && customMemes.length > 0) {
      candidatePool = customMemes;
    } else if (scope === 'album' && albumMemes.length > 0) {
      candidatePool = albumMemes;
    } else if (scope === 'library' && libraryMemes.length > 0) {
      candidatePool = libraryMemes;
    } else if (scope === 'custom' && chosenSet.size > 0) {
      const combined = [...fallbackBuiltin, ...customMemes, ...libraryMemes, ...albumMemes];
      const byId = new Map();
      for (const item of combined) {
        if (item?.id && chosenSet.has(item.id) && !byId.has(item.id)) {
          byId.set(item.id, item);
        }
      }
      const mixPool = Array.from(byId.values());
      if (mixPool.length > 0) {
        candidatePool = mixPool;
      }
    }

    const picked = Array.isArray(existingPicks) ? existingPicks.filter(Boolean).slice(0, shotCount) : [];
    if (picked.length >= shotCount) {
      return picked;
    }

    if (candidatePool.length === 0) {
      return picked;
    }

    const pickedIds = new Set(picked.map((item) => item?.id).filter(Boolean));
    const freshCandidates = candidatePool.filter((item) => !pickedIds.has(item?.id));
    const fillPool = freshCandidates.length > 0 ? freshCandidates : candidatePool;
    const shuffled = [...fillPool];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }
    let cursor = 0;
    while (picked.length < shotCount && shuffled.length > 0) {
      picked.push(shuffled[cursor % shuffled.length]);
      cursor += 1;
    }
    return picked;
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
    moveToStep(steps[resolvedStepIndex - 1]);
  }

  const activeSourceLabel =
    SOURCE_LABELS[effectiveDeckScopeRef.current || picSource] || 'Built-in';

  useEffect(() => {
    const wizardEl = wizardSectionRef.current;
    const footerEl = setupFooterRef.current;
    if (!wizardEl || !footerEl) {
      wizardEl?.style.removeProperty('--setup-footer-height');
      return undefined;
    }

    const syncFooterHeight = () => {
      const nextHeight = Math.ceil(footerEl.getBoundingClientRect().height);
      if (nextHeight > 0) {
        wizardEl.style.setProperty('--setup-footer-height', `${nextHeight}px`);
      }
    };

    syncFooterHeight();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(syncFooterHeight);
      observer.observe(footerEl);
      window.addEventListener('resize', syncFooterHeight);
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', syncFooterHeight);
        wizardEl.style.removeProperty('--setup-footer-height');
      };
    }
    window.addEventListener('resize', syncFooterHeight);
    return () => {
      window.removeEventListener('resize', syncFooterHeight);
      wizardEl.style.removeProperty('--setup-footer-height');
    };
  }, [resolvedStepId, slotFullFooterNotice, filledPics.length, shotCount]);

  return (
    <section
      ref={wizardSectionRef}
      data-booth-setup-wizard="true"
      data-setup-step={resolvedStepId}
      aria-labelledby={headingId}
      className="bs-booth-board mx-auto flex w-full max-w-4xl flex-col text-[#6B1B3D]"
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      <header className="bs-booth-board-header flex flex-wrap items-center justify-between gap-1 px-3 py-2 sm:px-6">
        <h1 className="bs-deck-heading">Photo Booth</h1>
        <div className="flex items-center gap-1 sm:gap-2">
          <span
            data-setup-progress-pill="true"
            role="progressbar"
            aria-label="Setup progress"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={`Step ${stepNumber} of ${totalSteps}. ${STEP_LABELS[resolvedStepId]}`}
            className="shrink-0 text-xs font-bold whitespace-nowrap tabular-nums sm:text-sm"
          >
            <span data-setup-step-counter="true">Step {stepNumber} of {totalSteps}</span>
          </span>
          {isEditingExistingSession && typeof onResumeCamera === 'function' ? (
            <button
              type="button"
              data-setup-resume-camera="true"
              title="Back to camera"
              onClick={() => onResumeCamera()}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2 py-2 text-xs sm:px-4 font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              <Camera className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Back to camera</span>
            </button>
          ) : null}

          <button
            ref={helpTriggerRef}
            type="button"
            data-booth-help-trigger="true"
            aria-haspopup="dialog"
            aria-expanded={isHelpOpen}
            aria-label="Help: booth guide"
            onClick={() => changeSurface('help', () => setIsHelpOpen(true))}
            className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
          >
            <HelpCircle className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
            <span className="hidden sm:inline">Help</span>
          </button>
        </div>
      </header>

      <SetupProgress steps={steps} current={resolvedStepIndex} onReturn={moveToStep} />

      <div className="bs-setup-body flex-1 space-y-3 px-3.5 py-3 min-[360px]:space-y-4 min-[360px]:py-4 sm:px-6 sm:py-5">
        <div className="space-y-1">
          <h2
            id={headingId}
            ref={stepHeadingRef}
            tabIndex={-1}
            className="w-fit rounded text-xl font-extrabold tracking-tight sm:text-2xl"
          >
            {stepTitle}
          </h2>
          <p className="text-sm font-semibold">{guidance}</p>
        </div>
        {setupNotice && typeof setupNotice.onUndo !== 'function' ? (
          <div>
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
              <div className="ml-auto flex shrink-0 items-center gap-1">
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

        {resolvedStepId === 'mode' ? (
          <>
            <div
              role="group"
              aria-label="Booth mode options"
              className="grid grid-cols-1 gap-3 md:grid-cols-2 sm:gap-4"
            >
              <button
                type="button"
                data-setup-option="mode:classic"
                aria-pressed={mode === 'classic'}
                onClick={() => handleSelectModeInPlace('classic')}
                className={`group flex min-w-0 items-center gap-3 rounded-[16px] border-2 p-2.5 md:flex-col md:items-stretch sm:p-3 text-left text-[#6B1B3D] ${PRESS_FX} ${
                  mode === 'classic'
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/55'
                }`}
              >
                <ClassicBoothStudioPreview />

                <div className="min-w-0 flex-1 space-y-1 px-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="bs-font-display text-base min-[360px]:text-lg leading-tight font-bold text-[#6B1B3D] sm:text-xl">
                      Classic Booth
                    </span>
                    {mode === 'classic' ? (
                      <Check
                        className="h-5 w-5 shrink-0 stroke-[3] text-[#C43670]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                  <p className="text-xs leading-snug font-semibold text-[#6B1B3D] sm:text-sm">
                    Take one portrait with an optional prop.
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-setup-option="mode:meme"
                aria-pressed={mode === 'meme'}
                onClick={() => handleSelectModeInPlace('meme')}
                className={`group flex min-w-0 items-center gap-3 rounded-[16px] border-2 p-2.5 md:flex-col md:items-stretch sm:p-3 text-left text-[#6B1B3D] ${PRESS_FX} ${
                  mode === 'meme'
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/55'
                }`}
              >
                <MemeChallengeStudioPreview />

                <div className="min-w-0 flex-1 space-y-1 px-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="bs-font-display text-base min-[360px]:text-lg leading-tight font-bold text-[#6B1B3D] sm:text-xl">
                      Meme Challenge
                    </span>
                    {mode === 'meme' ? (
                      <Check
                        className="h-5 w-5 shrink-0 stroke-[3] text-[#C43670]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                  <p className="text-xs leading-snug font-semibold text-[#6B1B3D] sm:text-sm">
                    Copy poses solo or with a friend in 1, 3 or 4 shots.
                  </p>
                </div>
              </button>
            </div>

            {typeof onOpenTogetherBooth === 'function' ? (
              <div className="pt-1">
                <button
                  type="button"
                  data-setup-option="mode:together"
                  onClick={onOpenTogetherBooth}
                  className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-[16px] border-2 border-[#9B5672] bg-[#FBD9E5]/65 px-4 py-3 text-left text-[#6B1B3D] hover:border-[#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bs-font-display text-base leading-tight font-bold text-[#6B1B3D] sm:text-lg">
                        Together Booth
                      </span>
                      <span className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-[11px] font-extrabold text-[#6B1B3D]">
                        2.0 Preview
                      </span>
                    </div>
                    <p className="text-xs leading-snug font-semibold text-[#6B1B3D] sm:text-sm">
                      Invite one partner or friend with a private 15-minute link.
                    </p>
                  </div>
                  <ArrowRight className="h-5 w-5 shrink-0 text-[#C43670]" aria-hidden="true" />
                </button>
              </div>
            ) : null}

          </>
        ) : resolvedStepId === 'players' ? (
          <div className="space-y-4">
            <div role="group" aria-label="Player count options" className="grid grid-cols-2 gap-3 sm:gap-4">
              {[
                { id: 'solo', title: 'Solo', image: '/memes/solo-cat-tearful-thumbs-up.png' },
                { id: 'duo', title: 'Duo', image: '/memes/duo-cat-the-side-eye.png' },
              ].map(({ id, title, image }) => (
                <button
                  key={id}
                  type="button"
                  data-setup-option={`players:${id}`}
                  aria-pressed={playersMode === id}
                  onClick={() => handleSelectPlayersInPlace(id)}
                  className={`bs-setup-choice p-2.5 sm:p-3 ${PRESS_FX}`}
                >
                  <img src={image} alt="" className="aspect-[4/3] w-full rounded-[10px] object-cover min-[360px]:aspect-square sm:aspect-[2/1]" />
                  <span className="mt-2 flex items-center justify-between">
                    {title}
                    {playersMode === id && <Check size={18} aria-hidden="true" />}
                  </span>
                </button>
              ))}
            </div>
            {playersMode === 'duo' ? (
              <button
                type="button"
                data-setup-option="duo_guide:toggle"
                aria-pressed={showDuoGuide}
                onClick={handleToggleDuoGuideInPlace}
                className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-[16px] border-2 px-3.5 py-2.5 text-left text-[#6B1B3D] ${PRESS_FX} ${
                  showDuoGuide
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <DuoGuideMiniPreview showGuide={showDuoGuide} />
                  <div className="min-w-0 space-y-0.5">
                    <span className="block text-sm font-extrabold text-[#6B1B3D]">
                      Duo framing guide
                    </span>
                    <span className="block text-xs font-semibold text-[#6B1B3D]">
                      Camera preview only.
                    </span>
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#C43670] px-3 py-1 text-xs font-extrabold ${
                    showDuoGuide
                      ? 'bg-[#FBF4EB] text-[#6B1B3D]'
                      : 'bg-[#FBF4EB] text-[#9B5672]'
                  }`}
                >
                  {showDuoGuide ? (
                    <Check className="h-3.5 w-3.5 stroke-[3] text-[#C43670]" aria-hidden="true" />
                  ) : null}
                  <span>{showDuoGuide ? 'On' : 'Off'}</span>
                </span>
              </button>
            ) : null}
          </div>
        ) : resolvedStepId === 'props' ? (
          <div className="space-y-4">
            <BoothPropOptions setup accessory={accessory} onChange={onAccessoryChange} />
            <p className="text-sm font-semibold" role="status">
              {accessory === 'off'
                ? 'No prop selected. You can add one later in Filters & Props.'
                : `${propLabel} will follow your face. You can change it in the camera under Filters & Props.`}
            </p>
          </div>
        ) : resolvedStepId === 'shots' ? (
          <div className="space-y-4">
            <div role="group" aria-label="Shot count options" className="grid gap-2 sm:grid-cols-3 sm:gap-3">
              {MEME_CHALLENGE_SHOT_COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  data-setup-option={`shots:${count}`}
                  aria-pressed={shotCount === count}
                  onClick={() => handleSelectShotsInPlace(count)}
                  className={`bs-setup-choice flex items-center justify-between gap-2 p-2 sm:flex-col sm:justify-center sm:gap-5 sm:py-9 ${PRESS_FX}`}
                >
                  <span aria-hidden="true" className="flex gap-1 rounded-lg bg-[#1E1E20] p-1">
                    {shotPreviews.slice(0, count).map((sample) => (
                      <img key={sample.id} src={sample.imageUrl} alt="" className="h-9 w-7 rounded object-cover min-[360px]:h-11 min-[360px]:w-9 sm:h-16 sm:w-8 lg:w-10" />
                    ))}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm sm:text-base">
                    {shotCount === count && <Check size={16} aria-hidden="true" />}
                    {formatBoothShotCountLabel(count)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : resolvedStepId === 'poses' ? (
          <div>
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
            <div
              role="group"
              aria-label="Countdown timer options"
              className="grid grid-cols-4 gap-2"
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
                    className={`inline-flex min-h-12 items-center justify-center gap-1 rounded-[14px] border-2 text-sm font-extrabold tabular-nums text-[#6B1B3D] ${PRESS_FX} ${
                      isSelected
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="h-4 w-4 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                    ) : null}
                    <span>{numeral}</span>
                  </button>
                );
              })}
            </div>

            <div
              data-setup-summary="true"
              role="region"
              aria-label="Selected setup summary"
              className="overflow-hidden rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#C43670]/25 bg-[#FBD9E5] px-4 py-2.5">
                <h3 className="text-sm font-extrabold text-[#6B1B3D]">Your setup</h3>
                <span
                  data-setup-summary-timer="true"
                  className="inline-flex items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
                >
                  Timer: {formatBoothTimerLabel(effectiveCountdownSec)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 bg-[#FBF4EB] px-3 py-2 sm:px-4 sm:py-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-[#6B1B3D]">{mode === 'meme' ? 'Mode and players' : 'Mode'}</p>
                  <p className="text-sm font-extrabold text-[#6B1B3D]">
                    {mode === 'meme'
                      ? `Meme Challenge · ${playersMode === 'duo' ? 'Duo' : 'Solo'}${
                          playersMode === 'duo'
                            ? showDuoGuide
                              ? ' · P1 | P2 guide on'
                              : ' · No guide'
                            : ''
                        }`
                      : 'Classic Booth'}
                  </p>
                </div>
                <button
                  type="button"
                  data-setup-edit-step="mode"
                  onClick={() => moveToStep('mode')}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                >
                  <Pencil className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>Edit mode</span>
                </button>
              </div>

              {mode === 'classic' ? (
                <div className="flex items-center justify-between gap-2 border-t border-[#C43670]/25 px-4 py-3">
                  <div>
                    <p className="text-xs font-bold">Prop</p>
                    <p className="text-sm font-extrabold">{propLabel}</p>
                  </div>
                  <button
                    type="button"
                    data-setup-edit-step="props"
                    onClick={() => moveToStep('props')}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] px-3 text-xs font-extrabold hover:bg-[#F3CC97] ${PRESS_FX}`}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit prop
                  </button>
                </div>
              ) : null}
              {mode === 'meme' ? (
                <div className="space-y-2.5 border-t-2 border-[#C43670]/25 bg-[#FBD9E5]/65 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-[#6B1B3D]">Shots &amp; Poses</p>
                      <p className="text-sm font-extrabold tabular-nums text-[#6B1B3D]">
                        {formatBoothShotCountLabel(shotCount)} ·{' '}
                        {filledPics.length > 0
                          ? `${filledPics.length} chosen in order`
                          : `Shuffles from ${activeSourceLabel}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-setup-edit-step="poses"
                      onClick={() => moveToStep('poses')}
                      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      <span>Edit poses</span>
                    </button>
                  </div>

                  {filledPics.length > 0 ? (
                    <div
                      data-setup-summary-poses="true"
                      className="grid grid-cols-4 gap-1.5 sm:gap-3"
                    >
                      {filledPics.map((item, idx) => (
                        <div
                          key={`${item.id}-${idx}`}
                          data-summary-pose-slot={idx + 1}
                          className="flex min-w-0 flex-col rounded-[12px] border-2 border-[#C43670] bg-[#FBF4EB]"
                        >
                          <div className="relative aspect-square w-full overflow-hidden rounded-[10px] bg-[#1E1E20] sm:aspect-[4/3] sm:rounded-b-none">
                            <img
                              src={item.thumbnailUrl || item.imageUrl}
                              alt={`Shot #${idx + 1}: ${item.title}`}
                              crossOrigin={item.requiresCors ? 'anonymous' : undefined}
                              className="h-full w-full object-contain"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute top-0 left-0 inline-flex h-5 min-w-5 sm:top-1.5 sm:left-1.5 items-center justify-center rounded-full border-2 border-[#FBF4EB] bg-[#C43670] px-1 text-xs leading-none font-extrabold tabular-nums text-[#FBF4EB]"
                            >
                              #{idx + 1}
                            </span>
                          </div>
                          <p className="hidden truncate px-2 py-1.5 text-xs font-extrabold text-[#6B1B3D] sm:block">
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
          data-setup-undo-toast-shell="true"
          data-above-poses-footer={resolvedStepId === 'poses' ? 'true' : 'false'}
          className="bs-booth-undo-toast"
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
            <div className="ml-auto flex shrink-0 items-center gap-1">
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

      {/* Footer Bar — anchored Champagne rail (Accepted Variant 4) */}
      <div
        ref={setupFooterRef}
        data-setup-poses-footer={resolvedStepId === 'poses' ? 'true' : undefined}
        className="bs-booth-setup-footer--sticky border-t-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2.5 sm:px-6 sm:py-3.5"
      >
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

        {resolvedStepId === 'poses' ? (
          <div
            data-setup-sticky-count="true"
            className="mb-2 flex items-center justify-between gap-2 md:hidden"
          >
            <span className="inline-flex items-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]">
              {filledPics.length}/{shotCount} picked
            </span>
            {filledPics.length > 0 && !isPosesReady ? (
              <span className="text-xs font-extrabold tabular-nums text-[#C43670]">
                Pick {shotCount - filledPics.length} more
              </span>
            ) : isPosesReady ? (
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#6B1B3D]">
                <Check className="h-3.5 w-3.5 stroke-[3] text-[#C43670]" aria-hidden="true" />
                <span>Ready</span>
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          {resolvedStepIndex > 0 ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleBack}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] sm:px-4 ${PRESS_FX}`}
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                <span>Back</span>
              </button>
            </div>
          ) : !isEditingExistingSession ? (
            <button
              type="button"
              data-setup-quick-start="true"
              onClick={() => onQuickStart?.()}
              className={`inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-1 text-xs sm:text-sm font-semibold text-[#6B1B3D] underline-offset-4 hover:underline ${PRESS_FX}`}
            >
              <FastForward className="hidden h-3.5 w-3.5 shrink-0 min-[360px]:block text-[#C43670]" aria-hidden="true" />
              <span className="leading-snug">{quickStartLabel}</span>
            </button>
          ) : null}

          <div
            className={`ml-auto flex items-center justify-end gap-2 ${
              resolvedStepId === 'poses' ? 'min-w-0 flex-1 sm:flex-none' : 'shrink-0'
            }`}
          >
            {resolvedStepId === 'timer' ? (
              <button
                type="button"
                data-setup-open-camera="true"
                onClick={handleOpenCamera}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-2.5 py-2 text-xs font-extrabold text-[#FBF4EB] sm:px-5 sm:text-sm shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
              >
                <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Open Camera</span>
              </button>
            ) : resolvedStepId === 'poses' ? (
              <div className="flex w-full min-w-0 items-center justify-end gap-2 sm:w-auto">
                {filledPics.length > 0 && !isPosesReady ? (
                  <span className="hidden text-xs font-bold tabular-nums text-[#6B1B3D] md:inline">
                    Pick {shotCount - filledPics.length} more
                  </span>
                ) : null}
                <button
                  type="button"
                  data-setup-continue-pics="true"
                  data-setup-autopick-continue={!isPosesReady ? 'true' : undefined}
                  onClick={handleContinueFromPoses}
                  className={`inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#C43670] px-3 py-2 text-xs font-extrabold whitespace-nowrap text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:shadow-none disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] sm:w-auto sm:gap-2 sm:px-5 sm:text-sm ${PRESS_FX}`}
                >
                  {!isPosesReady ? (
                    <Shuffle
                      className="hidden h-3.5 w-3.5 shrink-0 min-[360px]:block sm:h-4 sm:w-4"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>
                    {filledPics.length === 0
                      ? 'Shuffle & Continue'
                      : !isPosesReady
                        ? `Shuffle ${shotCount - filledPics.length} & Continue`
                        : 'Continue'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-setup-next="true"
                onClick={() => moveToStep(nextStepId)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-2.5 py-2 text-xs font-extrabold text-[#FBF4EB] sm:px-5 sm:text-sm shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
              >
                <span>{NEXT_LABELS[nextStepId]}</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Contextual Booth Guide & Keyboard Shortcuts Dialog */}
      <BoothHelpDialog
        isOpen={isHelpOpen}
        stage="setup"
        mode={mode}
        returnFocusRef={helpTriggerRef}
        onClose={() => changeSurface('help', () => setIsHelpOpen(false))}
      />
    </section>
  );
}
