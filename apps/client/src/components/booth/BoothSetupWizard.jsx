import { BOOTH_COUNTDOWN_SECONDS, MEME_CHALLENGE_SHOT_COUNTS } from '@photostudio/shared';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Columns2,
  FastForward,
  Grid2x2,
  HelpCircle,
  Pencil,
  Rows3,
  Shuffle,
  Undo2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  formatBoothShotCountLabel,
  formatBoothTimerLabel,
  getBoothSetupSteps,
} from '../../lib/booth-setup-storage';
import { getDefaultSystemMemes } from '../../lib/meme-presets';
import { BoothHelpDialog } from './BoothHelpDialog';
import { BoothPropOptions } from './BoothPropOptions';
import { BoothSetupPicPicker } from './BoothSetupPicPicker';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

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
}) {
  const headingId = useId();
  const wizardSectionRef = useRef(null);
  const posesFooterRef = useRef(null);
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

  function handleSelectModeInPlace(nextMode) {
    setStepId('mode');
    onSelectMode?.(nextMode);
    setLiveAnnouncement(
      nextMode === 'meme'
        ? 'Meme Challenge selected. Step 1 of 3.'
        : 'Classic Booth selected. Choose a timer and open camera.'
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
    const scope = effectiveDeckScopeRef.current || picSource;
    if (isPosesReady) {
      onSelectPickedPics?.(filledPics, scope);
      setStepId('timer');
      return;
    }
    const completed = pickAutoPosesForSetup(scope, filledPics);
    onSelectPickedPics?.(completed, scope);
    setStepId('timer');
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

  function handleContinueWithAutoPick() {
    const scope = effectiveDeckScopeRef.current || picSource;
    const autoPicked = pickAutoPosesForSetup(scope, filledPics);
    onSelectPickedPics?.(autoPicked, scope);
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

  const activeSourceLabel =
    SOURCE_LABELS[effectiveDeckScopeRef.current || picSource] || 'Built-in';

  useEffect(() => {
    const wizardEl = wizardSectionRef.current;
    const footerEl = posesFooterRef.current;
    if (!wizardEl || resolvedStepId !== 'poses' || !footerEl) {
      wizardEl?.style.removeProperty('--setup-poses-footer-height');
      return undefined;
    }

    const syncFooterHeight = () => {
      const nextHeight = Math.ceil(footerEl.getBoundingClientRect().height);
      if (nextHeight > 0) {
        wizardEl.style.setProperty('--setup-poses-footer-height', `${nextHeight}px`);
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
        wizardEl.style.removeProperty('--setup-poses-footer-height');
      };
    }
    window.addEventListener('resize', syncFooterHeight);
    return () => {
      window.removeEventListener('resize', syncFooterHeight);
      wizardEl.style.removeProperty('--setup-poses-footer-height');
    };
  }, [resolvedStepId, slotFullFooterNotice, filledPics.length, shotCount]);

  return (
    <section
      ref={wizardSectionRef}
      data-booth-setup-wizard="true"
      data-setup-step={resolvedStepId}
      aria-labelledby={headingId}
      className={`bs-booth-board mx-auto w-full text-[#6B1B3D] ${
        resolvedStepId === 'timer'
          ? 'max-w-2xl'
          : resolvedStepId === 'mode'
            ? 'max-w-5xl'
            : 'max-w-4xl'
      }`}
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Studio Board Header */}
      <header className="bs-booth-board-header flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
        <div className="min-w-0 space-y-0.5">
          <h1 className="bs-deck-heading">Photo Booth</h1>
          <p className="text-xs font-bold text-[#6B1B3D] sm:text-sm">
            {resolvedStepId === 'mode'
              ? 'Pick a mode to start — camera stays off until you’re ready.'
              : resolvedStepId === 'poses'
                ? 'Choose your shot count and reference poses.'
                : 'Choose your countdown timer and open the camera.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-nowrap">
          <div
            data-setup-progress-pill="true"
            className={
              totalSteps <= 1
                ? 'sr-only'
                : 'flex items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1'
            }
          >
            <p
              data-setup-step-counter="true"
              className="text-xs font-extrabold tracking-wide whitespace-nowrap tabular-nums text-[#6B1B3D]"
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
              className="flex h-1.5 w-14 gap-1"
            >
              {steps.map((id, idx) => {
                const isFilled = idx < stepNumber;
                return (
                  <span
                    key={id}
                    aria-hidden="true"
                    className={`h-full flex-1 rounded-full transition-colors duration-200 motion-reduce:transition-none ${
                      isFilled ? 'bg-[#C43670]' : 'bg-[#FBD9E5]'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {isEditingExistingSession && typeof onResumeCamera === 'function' ? (
            <button
              type="button"
              data-setup-resume-camera="true"
              onClick={() => onResumeCamera()}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              <Camera className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>Back to camera</span>
            </button>
          ) : null}

          <button
            ref={helpTriggerRef}
            type="button"
            data-booth-help-trigger="true"
            aria-haspopup="dialog"
            aria-expanded={isHelpOpen}
            aria-label="Help: booth guide"
            onClick={() => setIsHelpOpen(true)}
            className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
          >
            <HelpCircle className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
            <span>Help</span>
          </button>
        </div>
      </header>

      {/* Main Stationery Body */}
      <div
        className={
          resolvedStepId === 'mode'
            ? ''
            : 'space-y-5 px-3.5 pt-4 pb-5 sm:px-6 sm:pt-6 sm:pb-7'
        }
      >
        {setupNotice && typeof setupNotice.onUndo !== 'function' ? (
          <div className={resolvedStepId === 'mode' ? 'px-5 pt-4 sm:px-6' : ''}>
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
            <h2
              id={headingId}
              ref={stepHeadingRef}
              tabIndex={-1}
              className="sr-only focus:outline-none"
            >
              Pick a booth mode
            </h2>

            <div
              role="group"
              aria-label="Booth mode options"
              className="grid grid-cols-1 gap-4 bg-[#FBF4EB] p-4 sm:p-5 md:grid-cols-2"
            >
              <button
                type="button"
                data-setup-option="mode:classic"
                aria-pressed={mode === 'classic'}
                onClick={() => handleSelectModeInPlace('classic')}
                className={`group flex flex-col gap-3 rounded-[20px] border-2 p-3.5 text-left text-[#6B1B3D] ${PRESS_FX} ${
                  mode === 'classic'
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/55'
                }`}
              >
                <ClassicBoothStudioPreview />

                <div className="space-y-1 px-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="bs-font-display text-lg leading-tight font-bold text-[#6B1B3D] sm:text-xl">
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
                    Single portrait with live filters and props like Cowboy Hat &amp; Sunglasses.
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-setup-option="mode:meme"
                aria-pressed={mode === 'meme'}
                onClick={() => handleSelectModeInPlace('meme')}
                className={`group flex flex-col gap-3 rounded-[20px] border-2 p-3.5 text-left text-[#6B1B3D] ${PRESS_FX} ${
                  mode === 'meme'
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/55'
                }`}
              >
                <MemeChallengeStudioPreview />

                <div className="space-y-1 px-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="bs-font-display text-lg leading-tight font-bold text-[#6B1B3D] sm:text-xl">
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
                    Match poses solo or with a friend to create 1, 3, or 4-shot photo strips.
                  </p>
                </div>
              </button>
            </div>

            {mode === 'classic' ? (
              <>
                <div className="flex flex-col gap-2.5 border-t-2 border-[#C43670] bg-[#FBF4EB] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <h3 className="text-sm font-extrabold text-[#6B1B3D]">Props</h3>
                  <BoothPropOptions setup accessory={accessory} onChange={onAccessoryChange} />
                </div>
                <div
                  data-setup-inline-timer="true"
                  className="flex flex-col gap-2.5 border-t-2 border-[#C43670] bg-[#FBF4EB] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <h3 className="text-sm font-extrabold text-[#6B1B3D]">Countdown timer</h3>

                  <div
                    role="group"
                    aria-label="Countdown timer options"
                    className="grid grid-cols-4 gap-2 sm:min-w-[280px]"
                  >
                    {BOOTH_COUNTDOWN_SECONDS.map((sec) => {
                      const isSelected = effectiveCountdownSec === sec;
                      const numeral = formatBoothTimerLabel(sec);

                      return (
                        <button
                          key={sec}
                          type="button"
                          data-setup-option={`timer:${sec}`}
                          aria-pressed={isSelected}
                          onClick={() => handleSelectTimerInPlace(sec)}
                          className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-[12px] border-2 px-3 text-sm font-extrabold tabular-nums text-[#6B1B3D] ${PRESS_FX} ${
                            isSelected
                              ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                              : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
                          }`}
                        >
                          {isSelected ? (
                            <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                          ) : null}
                          <span>{numeral}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div
                data-setup-inline-players="true"
                className="space-y-3 border-t-2 border-[#C43670] bg-[#FBF4EB] px-4 py-3.5 sm:px-5"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-sm font-extrabold text-[#6B1B3D]">Players</h3>

                  <div
                    role="group"
                    aria-label="Player count options"
                    className="grid grid-cols-2 gap-2 sm:min-w-[280px]"
                  >
                    {[
                      { id: 'solo', title: 'Solo', Icon: User },
                      { id: 'duo', title: 'Duo', Icon: Users },
                    ].map(({ id, title, Icon }) => {
                      const isSelected = playersMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          data-setup-option={`players:${id}`}
                          aria-pressed={isSelected}
                          onClick={() => handleSelectPlayersInPlace(id)}
                          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[12px] border-2 px-3 text-sm font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
                            isSelected
                              ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                              : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
                          }`}
                        >
                          {isSelected ? (
                            <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                          ) : (
                            <Icon className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
                          )}
                          <span>{title}</span>
                        </button>
                      );
                    })}
                  </div>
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
                          Show P1 | P2 framing guide
                        </span>
                        <span className="block text-xs font-semibold text-[#6B1B3D]">
                          Helps both of you stay in frame. Never saved on the photo.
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
            )}
          </>
        ) : resolvedStepId === 'poses' ? (
          <div className="space-y-4">
            {/* Compact Inline Shots Segmented Control (stacks cleanly on 320px–360px so buttons never clip) */}
            <div className="flex flex-col gap-1.5 border-b border-[#C43670]/25 pb-3 sm:flex-row sm:items-center sm:gap-2">
              <span className="px-1 text-xs font-extrabold tracking-wide text-[#6B1B3D]">
                Shots
              </span>
              <div
                role="group"
                aria-label="Shot count options"
                className="grid w-full min-w-0 grid-cols-3 gap-1 sm:max-w-sm sm:flex-1"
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
                      className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-full border-2 px-1.5 py-1.5 text-xs font-extrabold whitespace-nowrap tabular-nums text-[#6B1B3D] sm:gap-1.5 sm:px-2 ${PRESS_FX} ${
                        isSelected
                          ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                          : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                      }`}
                    >
                      {isSelected ? (
                        <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                      ) : (
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                      )}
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
                Choose how much time you need to get in position.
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

              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FBF4EB] px-4 py-3">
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
                <div className="space-y-2.5 border-t-2 border-[#C43670]/25 bg-[#FBD9E5]/65 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
        ref={resolvedStepId === 'poses' ? posesFooterRef : undefined}
        data-setup-poses-footer={resolvedStepId === 'poses' ? 'true' : undefined}
        className={`border-t-2 border-[#C43670] bg-[#FBF4EB] ${
          resolvedStepId === 'poses'
            ? 'bs-booth-setup-footer--sticky px-3 py-2.5 sm:px-6 sm:py-3.5'
            : 'px-5 py-3.5 sm:px-6'
        }`}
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

        <div
          className={`flex items-center justify-between gap-2 ${
            resolvedStepId === 'poses' ? 'flex-nowrap sm:flex-wrap sm:gap-2.5' : 'flex-wrap gap-2.5'
          }`}
        >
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
          ) : !isEditingExistingSession &&
            (mode === 'meme' || quickStartLabel !== 'Open camera now') ? (
            <button
              type="button"
              data-setup-quick-start="true"
              onClick={() => onQuickStart?.()}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[#6B1B3D] underline-offset-4 hover:underline ${PRESS_FX}`}
            >
              <FastForward className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span className="leading-snug">{quickStartLabel}</span>
            </button>
          ) : null}

          <div
            className={`ml-auto flex items-center justify-end gap-2 ${
              resolvedStepId === 'poses' ? 'min-w-0 flex-1 sm:flex-none' : 'flex-wrap'
            }`}
          >
            {resolvedStepId === 'timer' || (resolvedStepId === 'mode' && mode === 'classic') ? (
              <button
                type="button"
                data-setup-open-camera="true"
                onClick={handleOpenCamera}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-5 py-2 text-sm font-extrabold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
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
                  onClick={
                    isPosesReady ? handleContinueFromPoses : handleContinueWithAutoPick
                  }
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
                onClick={handleAdvanceFromMode}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#C43670] px-5 py-2 text-sm font-extrabold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
              >
                <span>Choose poses</span>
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
        onClose={() => setIsHelpOpen(false)}
      />
    </section>
  );
}
