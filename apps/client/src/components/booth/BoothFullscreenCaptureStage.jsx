import { BOOTH_COUNTDOWN_SECONDS } from '@photostudio/shared';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Download,
  FlipHorizontal,
  FolderPlus,
  Share2,
  ShieldCheck,
  Shuffle,
  Sliders,
  SwitchCamera,
  Timer,
  Undo2,
  X,
} from 'lucide-react';
import { useId, useMemo } from 'react';
import { MemeReferenceStage } from './MemeReferenceStage';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

function floatingPill(tone = 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]') {
  return `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${tone} ${PRESS_FX}`;
}

function floatingIconPill(tone = 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]') {
  return `inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${tone} ${PRESS_FX}`;
}

export function BoothFullscreenCaptureStage({
  isMemeMode = false,
  showMemeSplitStage = false,
  cameraStatus = 'loading',
  stageStatusPill = null,
  isCountdownActive = false,
  activeCountdown = null,
  isStripRunning = false,
  isCaptureHudActive = false,
  isBoothModeLocked = false,
  areCameraControlsLocked = false,
  areMemeSetupControlsLocked = false,
  countdownSec = 0,
  mirrored = true,
  showCameraSwitchButton = false,
  cameraSwitchLabel = 'Switch Camera',
  nextWebcamDeviceLabel = null,
  presetId = 'original',
  viewfinderFilterPillText = 'Original',
  memePlayersMode = 'solo',
  memeShotCount = 1,
  deckScope = 'builtin',
  deckScopeLabel = 'Built-in',
  activeMemeDeck = [],
  activeReferenceMeme = null,
  isSpinningMeme = false,
  memeStripSession = null,
  retakingShotIndex = null,
  liveQueuePreview = [],
  focusedQueueSlot = 0,
  shutterBtnRef = null,
  shutterAriaLabel = 'Capture Photo',
  shutterCaptionText = 'Take Photo',
  activeCaptureDrawer = null,
  drawerContainerRef = null,
  drawerCloseBtnRef = null,
  poseTriggerRef = null,
  filtersTriggerRef = null,
  isTimerPopoverOpen = false,
  timerContainerRef = null,
  timerTriggerRef = null,
  boothNotice = null,
  countdownAnnouncement = '',
  viewfinderElement = null,
  countdownHudElement = null,
  sessionSetupElement = null,
  filtersPanelElement = null,
  memePickerElement = null,
  onEditSetup,
  onOpenDrawer,
  onCloseDrawer,
  onToggleTimerPopover,
  onSelectTimer,
  onCycleMobileTimer,
  onToggleMirror,
  onSwitchCamera,
  onCaptureClick,
  onRandomMeme,
  onSelectQuickPose,
  onSelectQueueSlot,
  onCancelSingleShotRetake,
  onOpenUploadTab,
  onUseBuiltinDeck,
  onDismissNotice,
}) {
  const drawerHeadingId = useId();
  const timerHeadingId = useId();

  const quickPosePills = useMemo(() => {
    if (!showMemeSplitStage || memeShotCount > 1 || retakingShotIndex !== null) {
      return [];
    }
    const list = [];
    const seen = new Set();
    if (activeReferenceMeme?.id) {
      list.push(activeReferenceMeme);
      seen.add(activeReferenceMeme.id);
    }
    for (const item of activeMemeDeck) {
      if (list.length >= 4) {
        break;
      }
      if (item?.id && !seen.has(item.id)) {
        list.push(item);
        seen.add(item.id);
      }
    }
    return list;
  }, [showMemeSplitStage, memeShotCount, retakingShotIndex, activeReferenceMeme, activeMemeDeck]);

  const completedCount = memeStripSession ? memeStripSession.capturedShots.length : 0;
  const stripCurrentIndex = memeStripSession?.currentIndex ?? 0;
  const canSwitchQueueSlot =
    !isStripRunning &&
    retakingShotIndex === null &&
    !areMemeSetupControlsLocked &&
    typeof onSelectQueueSlot === 'function';

  const desktopShutterLabel = isCountdownActive
    ? `Capturing in ${activeCountdown}s`
    : isStripRunning
      ? memeStripSession?.phase === 'paused'
        ? 'Paused'
        : 'Next pose…'
      : isMemeMode
        ? retakingShotIndex !== null
          ? `Retake #${retakingShotIndex + 1}`
          : memeShotCount > 1
            ? `Start ${memeShotCount}-Shot Strip`
            : 'Take Photo'
        : 'Take Photo';

  const isFiltersButtonDisabled =
    cameraStatus !== 'ready' || isCountdownActive || isStripRunning;

  const mobileTopRightControls = (
    <>
      <button
        type="button"
        disabled={areCameraControlsLocked}
        aria-label={`Countdown timer: ${countdownSec === 0 ? 'Off' : `${countdownSec}s`}. Tap to cycle`}
        onClick={onCycleMobileTimer}
        className={floatingPill(
          countdownSec > 0
            ? 'bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]'
            : undefined
        )}
      >
        <Timer className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
        <span className="tabular-nums">{countdownSec === 0 ? 'Off' : `${countdownSec}s`}</span>
      </button>

      <button
        type="button"
        disabled={areCameraControlsLocked}
        aria-pressed={mirrored}
        aria-label={mirrored ? 'Disable camera mirror' : 'Enable camera mirror'}
        title={mirrored ? 'Mirror: On' : 'Mirror: Off'}
        onClick={onToggleMirror}
        className={floatingIconPill(
          mirrored ? 'bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]' : undefined
        )}
      >
        <FlipHorizontal className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
      </button>

      {showCameraSwitchButton ? (
        <button
          type="button"
          disabled={areCameraControlsLocked}
          aria-label="Flip camera lens"
          title={nextWebcamDeviceLabel ? `Switch to ${nextWebcamDeviceLabel}` : cameraSwitchLabel}
          onClick={onSwitchCamera}
          className={floatingIconPill()}
        >
          <SwitchCamera className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
        </button>
      ) : null}

      {cameraStatus === 'ready' ? (
        <button
          type="button"
          disabled={isFiltersButtonDisabled}
          aria-expanded={activeCaptureDrawer === 'filters'}
          aria-controls="booth-filters-drawer"
          aria-label="Open filters"
          onClick={(event) => onOpenDrawer?.('filters', event.currentTarget)}
          className={floatingIconPill(
            presetId !== 'original' || activeCaptureDrawer === 'filters'
              ? 'bg-[#F3CC97] hover:bg-[#F283AF]'
              : undefined
          )}
        >
          <Sliders className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
        </button>
      ) : null}
    </>
  );

  const timerPopoverControls = (
    <div ref={timerContainerRef} className="relative">
      <button
        ref={timerTriggerRef}
        type="button"
        data-timer-pill="true"
        disabled={areCameraControlsLocked}
        aria-expanded={isTimerPopoverOpen}
        aria-controls="booth-timer-popover"
        aria-haspopup="dialog"
        onClick={onToggleTimerPopover}
        className={floatingPill(
          isTimerPopoverOpen || countdownSec > 0
            ? 'bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]'
            : undefined
        )}
      >
        <Timer className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
        <span className="tabular-nums">
          {countdownSec === 0 ? 'Timer: Off' : `${countdownSec}s Timer`}
        </span>
      </button>

      {isTimerPopoverOpen ? (
        <div
          id="booth-timer-popover"
          role="dialog"
          aria-labelledby={timerHeadingId}
          className="absolute top-full right-0 z-40 mt-2 w-60 space-y-2 rounded-[20px] border-2 border-[#C43670] bg-[#FBD9E5] p-3 shadow-[0_4px_0_#C43670]"
        >
          <p id={timerHeadingId} className="text-xs font-extrabold text-[#6B1B3D]">
            Countdown Timer
          </p>
          <div role="group" aria-label="Countdown timer" className="grid grid-cols-4 gap-1.5">
            {BOOTH_COUNTDOWN_SECONDS.map((sec) => {
              const isStripOffBlocked =
                isMemeMode && memeShotCount > 1 && retakingShotIndex === null && sec === 0;
              const isDisabled = areCameraControlsLocked || isStripOffBlocked;
              return (
                <button
                  key={sec}
                  type="button"
                  disabled={isDisabled}
                  title={isStripOffBlocked ? 'Timer is required for multi-shot strips' : undefined}
                  aria-pressed={countdownSec === sec}
                  onClick={() => onSelectTimer?.(sec)}
                  className={`min-h-11 min-w-11 rounded-[14px] border-2 px-2 py-2 text-xs font-extrabold tabular-nums text-[#6B1B3D] ${PRESS_FX} ${
                    countdownSec === sec
                      ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                      : 'border-[#C43670]/40 bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                  }`}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              );
            })}
          </div>
          {isMemeMode && memeShotCount > 1 && retakingShotIndex === null ? (
            <p className="text-xs font-semibold text-[#6B1B3D]">
              Multi-shot strips require 3s, 5s, or 10s.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const cameraPaneTopControls = (
    <div
      className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 sm:px-4 ${
        showMemeSplitStage
          ? 'pt-3 md:pt-[max(0.75rem,env(safe-area-inset-top))]'
          : 'pt-[max(0.75rem,env(safe-area-inset-top))]'
      }`}
    >
      <div className="pointer-events-auto flex min-w-0 flex-wrap items-center gap-1.5">
        {!showMemeSplitStage && typeof onEditSetup === 'function' ? (
          <button
            type="button"
            data-edit-setup-trigger="true"
            disabled={isBoothModeLocked}
            aria-label="Edit Setup"
            onClick={onEditSetup}
            className={floatingPill()}
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Edit Setup</span>
          </button>
        ) : null}

        <span
          data-camera-badge="true"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D]"
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              cameraStatus === 'ready' ? 'bg-[#C43670]' : 'bg-[#9B5672]'
            }`}
          />
          <span>Your Camera</span>
        </span>

        {cameraStatus === 'ready' && !isCountdownActive && !isStripRunning ? (
          <span
            data-active-filter-pill="true"
            className={`hidden min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] px-3 py-1.5 text-xs font-extrabold tabular-nums text-[#6B1B3D] sm:inline-flex ${
              presetId !== 'original' ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>{viewfinderFilterPillText}</span>
          </span>
        ) : null}

        {stageStatusPill ? (
          <span
            data-stage-status-pill="true"
            className="inline-flex min-h-11 items-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
          >
            {stageStatusPill}
          </span>
        ) : null}
      </div>

      <div
        className={`pointer-events-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5 ${
          showMemeSplitStage ? 'hidden md:flex' : 'flex'
        }`}
      >
        {timerPopoverControls}

        <button
          type="button"
          disabled={areCameraControlsLocked}
          aria-pressed={mirrored}
          aria-label={mirrored ? 'Mirror: On' : 'Mirror: Off'}
          title={mirrored ? 'Mirror: On' : 'Mirror: Off'}
          onClick={onToggleMirror}
          className={floatingIconPill(
            mirrored ? 'bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]' : undefined
          )}
        >
          <FlipHorizontal className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
        </button>

        {showCameraSwitchButton ? (
          <button
            type="button"
            disabled={areCameraControlsLocked}
            aria-label={cameraSwitchLabel}
            title={nextWebcamDeviceLabel ? `Switch to ${nextWebcamDeviceLabel}` : cameraSwitchLabel}
            onClick={onSwitchCamera}
            className={floatingIconPill()}
          >
            <SwitchCamera className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
          </button>
        ) : null}

        {cameraStatus === 'ready' ? (
          <button
            ref={filtersTriggerRef}
            type="button"
            data-filters-drawer-trigger="true"
            disabled={isFiltersButtonDisabled}
            aria-expanded={activeCaptureDrawer === 'filters'}
            aria-controls="booth-filters-drawer"
            onClick={(event) => onOpenDrawer?.('filters', event.currentTarget)}
            className={floatingPill(
              activeCaptureDrawer === 'filters' || presetId !== 'original'
                ? 'bg-[#F3CC97] hover:bg-[#F283AF]'
                : undefined
            )}
          >
            <Sliders className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Filters</span>
          </button>
        ) : null}

        {showMemeSplitStage ? sessionSetupElement : null}
      </div>
    </div>
  );

  const cameraPane = (
    <div className="relative h-full w-full overflow-hidden bg-[#1E1E20]">
      {viewfinderElement}
      {cameraPaneTopControls}
    </div>
  );

  return (
    <div
      data-fullscreen-capture-stage="true"
      data-booth-mode={isMemeMode ? 'meme' : 'classic'}
      className="fixed inset-0 z-40 h-dvh w-screen overflow-hidden bg-[#1E1E20] text-[#6B1B3D]"
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {countdownAnnouncement}
      </div>
      <h2 className="sr-only">Photo Booth</h2>

      {/* Primary Viewport Split: 50/50 Top-Bottom on Mobile (<md), 50/50 Left-Right on Desktop (md+) */}
      {showMemeSplitStage ? (
        <div
          data-meme-split-stage="true"
          className="grid h-full w-full grid-rows-2 md:grid-cols-2 md:grid-rows-1"
        >
          <div className="relative min-h-0 min-w-0 border-b-2 border-[#C43670] md:border-r-2 md:border-b-0">
            <MemeReferenceStage
              meme={activeReferenceMeme}
              playersMode={memePlayersMode}
              shotCount={memeShotCount}
              deckScope={deckScope}
              deckScopeLabel={deckScopeLabel}
              deckCount={activeMemeDeck.length}
              isSpinning={isSpinningMeme}
              stripPhase={memeStripSession?.phase ?? null}
              stripCurrentIndex={stripCurrentIndex}
              stripCapturedCount={completedCount}
              retakingShotIndex={retakingShotIndex}
              focusedSlotIndex={focusedQueueSlot}
              hasPlannedQueue={liveQueuePreview.length > 0}
              controlsLocked={areMemeSetupControlsLocked}
              isDeckOpen={activeCaptureDrawer === 'deck'}
              poseTriggerRef={poseTriggerRef}
              mobileTopRightControls={mobileTopRightControls}
              onEditSetup={onEditSetup}
              onOpenDeck={(triggerEl) => onOpenDrawer?.('deck', triggerEl)}
              onOpenUploadTab={onOpenUploadTab}
              onUseBuiltinDeck={onUseBuiltinDeck}
            />
          </div>
          <div className="relative min-h-0 min-w-0">{cameraPane}</div>
        </div>
      ) : (
        <div className="relative h-full w-full">{cameraPane}</div>
      )}

      {/* Floating Bottom-Center Capture Controls Dock (outside overflow-hidden camera box) */}
      <div
        data-booth-controls-deck="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {boothNotice ? (
          <div
            data-booth-notice="true"
            role={boothNotice.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-lg items-center justify-between gap-2 rounded-[16px] border-2 border-[#C43670] py-1.5 pr-1.5 pl-3.5 text-xs font-semibold text-[#6B1B3D] ${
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
                  className={`inline-flex min-h-11 items-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{boothNotice.undoLabel || 'Undo'}</span>
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={onDismissNotice}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[14px] text-[#6B1B3D] transition-colors hover:bg-[#F283AF]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {isCaptureHudActive ? (
          <div className="pointer-events-auto w-full max-w-xl">{countdownHudElement}</div>
        ) : (
          <>
            {isMemeMode && retakingShotIndex !== null ? (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670]">
                <span className="tabular-nums">
                  Re-shooting Shot #{retakingShotIndex + 1}
                  {activeReferenceMeme?.title ? ` · ${activeReferenceMeme.title}` : ''}
                </span>
                <button
                  type="button"
                  disabled={isCountdownActive}
                  onClick={onCancelSingleShotRetake}
                  className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                >
                  <X className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                  <span>Back to Strip</span>
                </button>
              </div>
            ) : null}

            {/* Floating Pose / Chosen Shot Queue Pill Dock (Desktop wireframe bottom dock + multi-shot mobile pills) */}
            {showMemeSplitStage && retakingShotIndex === null ? (
              memeShotCount > 1 && liveQueuePreview.length > 0 ? (
                <div
                  data-floating-pose-dock="true"
                  data-chosen-queue-strip="true"
                  role="list"
                  aria-label="Chosen pics capture order"
                  className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full border-2 border-[#C43670] bg-[#FBF4EB] p-1 shadow-[0_2px_0_#C43670]"
                >
                  {liveQueuePreview.slice(0, memeShotCount).map((item, idx) => {
                    const isDone = idx < completedCount;
                    const isCurrent = isStripRunning
                      ? idx === stripCurrentIndex
                      : idx === focusedQueueSlot;
                    const pillTone = isCurrent
                      ? 'bg-[#C43670] text-[#FBF4EB]'
                      : isDone
                        ? 'bg-[#F283AF] text-[#6B1B3D]'
                        : 'bg-transparent text-[#6B1B3D] hover:bg-[#FBD9E5]';

                    if (canSwitchQueueSlot) {
                      return (
                        <button
                          key={`${item?.id ?? 'slot'}-${idx}`}
                          type="button"
                          role="listitem"
                          data-queue-slot={idx + 1}
                          aria-pressed={isCurrent}
                          aria-label={`Shot #${idx + 1}: ${item?.title || 'Chosen pic'}`}
                          onClick={() => onSelectQueueSlot(idx)}
                          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold tabular-nums ${PRESS_FX} ${pillTone}`}
                        >
                          <span>#{idx + 1}</span>
                          <span className="max-w-[120px] truncate">{item?.title || 'Chosen pic'}</span>
                        </button>
                      );
                    }

                    return (
                      <span
                        key={`${item?.id ?? 'slot'}-${idx}`}
                        role="listitem"
                        data-queue-slot={idx + 1}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold tabular-nums ${pillTone}`}
                      >
                        {isDone ? <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" /> : null}
                        <span>#{idx + 1}</span>
                        <span className="max-w-[120px] truncate">{item?.title || 'Chosen pic'}</span>
                      </span>
                    );
                  })}
                  {activeCaptureDrawer !== 'deck' ? (
                    <button
                      type="button"
                      disabled={areMemeSetupControlsLocked || activeMemeDeck.length < 1 || isSpinningMeme}
                      aria-label={isSpinningMeme ? 'Rolling random meme…' : 'Roll random meme'}
                      onClick={onRandomMeme}
                      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
                    >
                      <Shuffle
                        className={`h-3.5 w-3.5 text-[#C43670] ${
                          isSpinningMeme ? 'animate-spin motion-reduce:animate-none' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  ) : null}
                </div>
              ) : quickPosePills.length > 0 ? (
                <div
                  data-floating-pose-dock="true"
                  className="pointer-events-auto hidden max-w-full items-center gap-1 overflow-x-auto rounded-full border-2 border-[#C43670] bg-[#FBF4EB] p-1 shadow-[0_2px_0_#C43670] md:inline-flex"
                >
                  {quickPosePills.map((pose) => {
                    const isCurrent = activeReferenceMeme?.id === pose.id;
                    return (
                      <button
                        key={pose.id}
                        type="button"
                        disabled={areMemeSetupControlsLocked}
                        aria-pressed={isCurrent}
                        onClick={() => onSelectQuickPose?.(pose)}
                        className={`inline-flex min-h-11 max-w-[150px] shrink-0 items-center truncate rounded-full px-3.5 py-1.5 text-xs font-extrabold ${PRESS_FX} ${
                          isCurrent
                            ? 'bg-[#C43670] text-[#FBF4EB]'
                            : 'text-[#6B1B3D] hover:bg-[#FBD9E5]'
                        }`}
                      >
                        <span className="truncate">{pose.title}</span>
                      </button>
                    );
                  })}
                  {activeCaptureDrawer !== 'deck' ? (
                    <button
                      type="button"
                      disabled={areMemeSetupControlsLocked || activeMemeDeck.length < 1 || isSpinningMeme}
                      aria-label={isSpinningMeme ? 'Rolling random meme…' : 'Roll random meme'}
                      onClick={onRandomMeme}
                      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBD9E5] text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
                    >
                      <Shuffle
                        className={`h-3.5 w-3.5 text-[#C43670] ${
                          isSpinningMeme ? 'animate-spin motion-reduce:animate-none' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  ) : null}
                </div>
              ) : null
            ) : null}

            {/* Primary Shutter Control — Circular Camera Button on Mobile (<md), Pill CTA on Desktop (md+) */}
            {cameraStatus !== 'error' ? (
              <div className="pointer-events-auto flex flex-col items-center gap-1">
                <button
                  ref={shutterBtnRef}
                  type="button"
                  disabled={cameraStatus !== 'ready' || isCountdownActive || isStripRunning}
                  aria-keyshortcuts="Space"
                  aria-label={shutterAriaLabel}
                  onClick={onCaptureClick}
                  className={`group relative inline-flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-[#C43670] bg-[#FBF4EB] p-1.5 shadow-[0_3px_0_#C43670] md:h-auto md:w-auto md:min-h-12 md:gap-2 md:border-2 md:bg-[#C43670] md:px-6 md:py-2.5 md:text-sm md:font-extrabold md:text-[#FBF4EB] md:shadow-[0_3px_0_#6B1B3D] md:hover:bg-[#F283AF] md:hover:text-[#6B1B3D] md:disabled:hover:bg-[#C43670] md:disabled:hover:text-[#FBF4EB] ${PRESS_FX}`}
                >
                  <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-[#C43670] bg-[#C43670] text-[#FBF4EB] transition-colors duration-150 group-hover:bg-[#F283AF] group-hover:text-[#6B1B3D] group-disabled:bg-[#C43670] group-disabled:text-[#FBF4EB] motion-reduce:transition-none md:h-auto md:w-auto md:border-0 md:bg-transparent md:text-inherit md:group-hover:bg-transparent md:group-hover:text-inherit">
                    {isCountdownActive ? (
                      <span className="text-lg font-extrabold tabular-nums">{activeCountdown}</span>
                    ) : (
                      <Camera className="h-6 w-6 md:h-4 md:w-4" aria-hidden="true" />
                    )}
                  </span>
                  <span className="hidden whitespace-nowrap md:inline">
                    {desktopShutterLabel}
                    {!isCountdownActive && !isStripRunning ? (
                      <span
                        data-desktop-shortcut-hint="true"
                        className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline"
                      >
                        {' '}
                        · Space
                      </span>
                    ) : null}
                  </span>
                </button>

                {isMemeMode && memeShotCount > 1 && retakingShotIndex === null ? (
                  <span className="rounded-full border border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D] md:hidden">
                    {shutterCaptionText}
                  </span>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Subtle On-Device Privacy Badge (bottom-left on desktop, never obstructing shutter) */}
      <p
        data-privacy-cue="true"
        className="pointer-events-none fixed bottom-3 left-3 z-20 hidden items-center gap-1.5 rounded-full border border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-semibold text-[#6B1B3D] lg:inline-flex"
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
        <span>Camera stays on-device · Exports exclude GPS location</span>
      </p>

      {/* Lightweight Overlay Drawer: Filters (#booth-filters-drawer) or Meme Deck (#meme-deck-drawer) */}
      {activeCaptureDrawer ? (
        <>
          <div
            data-capture-drawer-backdrop="true"
            aria-hidden="true"
            onClick={() => onCloseDrawer?.({ restoreFocus: true })}
            className={`fixed inset-0 z-40 ${
              activeCaptureDrawer === 'filters'
                ? 'bg-[#1E1E20]/35 md:bg-transparent'
                : 'bg-[#1E1E20]/50 md:bg-[#1E1E20]/25'
            }`}
          />
          <aside
            ref={drawerContainerRef}
            id={activeCaptureDrawer === 'filters' ? 'booth-filters-drawer' : 'meme-deck-drawer'}
            role="dialog"
            aria-modal="true"
            aria-labelledby={drawerHeadingId}
            data-capture-drawer={activeCaptureDrawer}
            data-mobile-sheet-open={activeCaptureDrawer === 'deck' ? 'true' : undefined}
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[80dvh] flex-col overflow-hidden rounded-t-[24px] border-2 border-[#C43670] bg-[#FBD9E5] shadow-[0_4px_0_#C43670] md:inset-x-auto md:top-4 md:bottom-4 md:left-4 md:max-h-none md:w-[356px] md:rounded-[24px]"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#C43670]/25 bg-[#FBD9E5] px-4 py-3">
              <h2 id={drawerHeadingId} className="text-base font-extrabold text-[#6B1B3D]">
                {activeCaptureDrawer === 'filters' ? 'Photo Booth filters' : 'Meme Deck'}
              </h2>
              <button
                ref={drawerCloseBtnRef}
                type="button"
                onClick={() => onCloseDrawer?.({ restoreFocus: true })}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
              >
                <X className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                <span>Done</span>
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-4">
              {activeCaptureDrawer === 'deck' ? (
                <div className="border-b border-[#C43670]/20 px-3.5 pt-3 pb-2">
                  <button
                    type="button"
                    disabled={areMemeSetupControlsLocked || activeMemeDeck.length < 1 || isSpinningMeme}
                    aria-label={isSpinningMeme ? 'Rolling random meme…' : 'Roll random meme'}
                    onClick={onRandomMeme}
                    className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                  >
                    <Shuffle className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    <span>{isSpinningMeme ? 'Rolling…' : 'Roll Random Pose'}</span>
                  </button>
                </div>
              ) : null}
              {activeCaptureDrawer === 'filters' ? filtersPanelElement : memePickerElement}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
