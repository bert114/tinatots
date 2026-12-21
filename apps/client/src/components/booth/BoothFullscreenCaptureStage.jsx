import { BOOTH_COUNTDOWN_SECONDS } from '@photostudio/shared';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  FlipHorizontal,
  FolderPlus,
  HelpCircle,
  LogOut,
  Share2,
  ShieldCheck,
  Shuffle,
  Sliders,
  SwitchCamera,
  Timer,
  Undo2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';
import { MemeReferenceStage } from './MemeReferenceStage';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

const DARK_STAGE_PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBF4EB] focus-visible:ring-2 focus-visible:ring-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

const STAGE_FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(', ');

function getVisibleStageFocusables(container) {
  if (!container) {
    return [];
  }
  return Array.from(container.querySelectorAll(STAGE_FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('disabled')) {
      return false;
    }
    let node = el;
    while (node && node !== container) {
      if (
        node.hasAttribute('hidden') ||
        node.hasAttribute('inert') ||
        node.getAttribute('aria-hidden') === 'true'
      ) {
        return false;
      }
      if (typeof window.getComputedStyle === 'function') {
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return false;
        }
      }
      node = node.parentElement;
    }
    return true;
  });
}

function floatingPill(active = false) {
  return `inline-flex min-h-11 items-center justify-center gap-1 rounded-full border-2 border-[#C43670] px-2.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:gap-1.5 sm:px-3 ${PRESS_FX} ${
    active
      ? 'bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]'
      : 'bg-[#FBF4EB] hover:bg-[#FBD9E5] disabled:hover:bg-[#FBF4EB]'
  }`;
}

/**
 * Compact visibly labeled control pill over the live camera pane:
 * keeps icon stacked over 12px text until xl: (1280px) in Meme Split (sm: in Classic)
 * so all controls fit cleanly at 360px, 768px, 1024px, 1280px, and 1440px without clipping.
 */
function cameraControlPill(active = false, isSplitStage = false, inTray = true) {
  const layoutClass = isSplitStage
    ? 'xl:flex-row xl:gap-1.5 xl:rounded-full xl:px-3 xl:py-1.5'
    : 'sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-3 sm:py-1.5';
  const surfaceClass = active
    ? 'border-[#C43670]/75 bg-[#F3CC97] hover:bg-[#F283AF] disabled:hover:bg-[#F3CC97]'
    : inTray
      ? 'border-transparent bg-transparent hover:bg-[#FBD9E5]/80 disabled:hover:bg-transparent'
      : 'border-[#C43670]/60 bg-[#FBF4EB]/95 hover:bg-[#FBD9E5] disabled:hover:bg-[#FBF4EB]/95';
  return `inline-flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1 text-xs leading-none font-bold text-[#6B1B3D] ${layoutClass} ${DARK_STAGE_PRESS_FX} ${surfaceClass}`;
}

export function BoothFullscreenCaptureStage({
  isMemeMode = false,
  memePlayersMode = 'solo',
  memeStripMode = 'roulette',
  showMemeSplitStage = false,
  cameraStatus = 'loading',
  stageStatusPill = null,
  isDeckLoading = false,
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
  activeAccessoryLabel = null,
  memeShotCount = 1,
  deckScope = 'builtin',
  deckScopeLabel = 'Built-in',
  activeMemeDeck = [],
  activeReferenceMeme = null,
  isSpinningMeme = false,
  shuffleMix = null,
  isShuffleSettling = false,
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
  drawerReturnFocusRef = null,
  poseTriggerRef = null,
  filtersTriggerRef = null,
  isTimerPopoverOpen = false,
  isSessionSetupOpen = false,
  isHelpOpen = false,
  timerContainerRef = null,
  timerTriggerRef = null,
  boothNotice = null,
  countdownAnnouncement = '',
  viewfinderElement = null,
  countdownHudElement = null,
  sessionSetupTriggerElement = null,
  sessionSetupOverlayElement = null,
  filtersPanelElement = null,
  memePickerElement = null,
  onEditSetup,
  onExitBooth,
  onOpenDrawer,
  onCloseDrawer,
  onToggleTimerPopover,
  onCloseTimerPopover,
  onSelectTimer,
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
  onOpenHelp,
}) {
  const drawerHeadingId = useId();
  const timerHeadingId = useId();
  const stageRootRef = useRef(null);
  const cameraPaneRef = useRef(null);
  const cameraTopControlsRef = useRef(null);
  const timerCloseBtnRef = useRef(null);
  const localTimerDialogRef = useRef(null);
  const resolvedTimerDialogRef = timerContainerRef ?? localTimerDialogRef;
  const hasInnerModalOpen = Boolean(
    isTimerPopoverOpen || activeCaptureDrawer || isSessionSetupOpen || isHelpOpen
  );

  // Mark underlying HomePage siblings inert while fullscreen capture covers the viewport (WCAG 2.4.3 / 2.4.11).
  // Use layout effect so inert/aria-hidden restore synchronously on commit when exiting to Review.
  useLayoutEffect(() => {
    const stageEl = stageRootRef.current;
    if (!stageEl) {
      return undefined;
    }
    const previouslyFocusedNode =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const restoredNodes = [];
    let current = stageEl;
    while (current && current !== document.body && current.parentElement) {
      const parent = current.parentElement;
      for (const sibling of Array.from(parent.children)) {
        if (sibling === current || sibling.tagName === 'SCRIPT' || sibling.tagName === 'STYLE') {
          continue;
        }
        const hadInertAttr = sibling.hasAttribute('inert');
        const prevInertProp = Boolean(sibling.inert);
        const prevAriaHidden = sibling.getAttribute('aria-hidden');
        if (!hadInertAttr) {
          sibling.setAttribute('inert', '');
        }
        sibling.inert = true;
        if (prevAriaHidden !== 'true') {
          sibling.setAttribute('aria-hidden', 'true');
        }
        restoredNodes.push({ sibling, hadInertAttr, prevInertProp, prevAriaHidden });
      }
      current = parent;
    }
    return () => {
      for (const { sibling, hadInertAttr, prevInertProp, prevAriaHidden } of restoredNodes) {
        if (!hadInertAttr) {
          sibling.removeAttribute('inert');
        }
        sibling.inert = prevInertProp;
        if (prevAriaHidden === null) {
          sibling.removeAttribute('aria-hidden');
        } else {
          sibling.setAttribute('aria-hidden', prevAriaHidden);
        }
      }
      if (
        previouslyFocusedNode?.isConnected &&
        (!document.activeElement || document.activeElement === document.body)
      ) {
        previouslyFocusedNode.focus?.();
      }
    };
  }, []);

  // Contain Tab / Shift+Tab inside fullscreen capture whenever no nested popover/drawer trap is active.
  useEffect(() => {
    if (hasInnerModalOpen) {
      return undefined;
    }
    function handleStageTabKeyDown(event) {
      if (event.key !== 'Tab') {
        return;
      }
      const stageEl = stageRootRef.current;
      if (!stageEl) {
        return;
      }
      const focusables = getVisibleStageFocusables(stageEl);
      if (focusables.length === 0) {
        event.preventDefault();
        stageEl.focus?.();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || active === stageEl || !stageEl.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !stageEl.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener('keydown', handleStageTabKeyDown);
    return () => window.removeEventListener('keydown', handleStageTabKeyDown);
  }, [hasInnerModalOpen]);

  const handleCloseTimer = useCallback(() => {
    if (typeof onCloseTimerPopover === 'function') {
      onCloseTimerPopover();
    } else if (isTimerPopoverOpen) {
      onToggleTimerPopover?.();
    }
  }, [isTimerPopoverOpen, onCloseTimerPopover, onToggleTimerPopover]);

  useDialogFocusTrap({
    isOpen: Boolean(isTimerPopoverOpen),
    dialogRef: resolvedTimerDialogRef,
    initialFocusRef: timerCloseBtnRef,
    returnFocusRef: timerTriggerRef,
    onClose: handleCloseTimer,
  });

  useDialogFocusTrap({
    isOpen: Boolean(activeCaptureDrawer),
    dialogRef: drawerContainerRef,
    initialFocusRef: drawerCloseBtnRef,
    returnFocusRef: drawerReturnFocusRef,
    onClose: () => onCloseDrawer?.({ restoreFocus: true }),
  });

  // Dismiss timer sheet on outside pointerdown even when sibling nodes are marked inert.
  useEffect(() => {
    if (!isTimerPopoverOpen) {
      return undefined;
    }
    function handleOutsidePointerDown(event) {
      const dialogEl = resolvedTimerDialogRef.current;
      if (!dialogEl || dialogEl.contains(event.target)) {
        return;
      }
      handleCloseTimer();
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [isTimerPopoverOpen, resolvedTimerDialogRef, handleCloseTimer]);

  // Dismiss capture drawer on outside pointerdown even when sibling nodes are marked inert.
  useEffect(() => {
    if (!activeCaptureDrawer) {
      return undefined;
    }
    function handleOutsidePointerDown(event) {
      const drawerEl = drawerContainerRef?.current;
      if (!drawerEl || drawerEl.contains(event.target)) {
        return;
      }
      onCloseDrawer?.({ restoreFocus: true });
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [activeCaptureDrawer, drawerContainerRef, onCloseDrawer]);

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
      if (list.length >= 3) {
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

  const shutterLabel = isCountdownActive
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
  const hasActiveFilter = presetId !== 'original';
  const hasActiveAccessory = !isMemeMode && Boolean(activeAccessoryLabel);
  const hasActiveFilterOrProp = hasActiveFilter || hasActiveAccessory;
  const filtersMenuTitle = isMemeMode ? 'Filters' : 'Filters & Props';
  const showActiveFilterReadout =
    cameraStatus === 'ready' && !isCountdownActive && !isStripRunning;
  const filtersButtonLabel =
    hasActiveFilter || viewfinderFilterPillText !== 'Original'
      ? viewfinderFilterPillText
      : hasActiveAccessory
        ? activeAccessoryLabel
        : filtersMenuTitle;

  const isFiltersDrawer = activeCaptureDrawer === 'filters';
  const [filtersAnchorX, setFiltersAnchorX] = useState(null);

  useLayoutEffect(() => {
    if (!isFiltersDrawer) {
      setFiltersAnchorX(null);
      return undefined;
    }

    function updateAnchorX() {
      const triggerEl = filtersTriggerRef?.current;
      const drawerEl = drawerContainerRef?.current;
      if (!triggerEl || !drawerEl) {
        return;
      }
      const triggerRect = triggerEl.getBoundingClientRect();
      const drawerRect = drawerEl.getBoundingClientRect();
      if (triggerRect.width === 0 || drawerRect.width === 0) {
        return;
      }
      const triggerCenterX = triggerRect.left + triggerRect.width / 2;
      const rawOffsetX = triggerCenterX - drawerRect.left;
      const clampedX = Math.max(28, Math.min(drawerRect.width - 28, rawOffsetX));
      setFiltersAnchorX(Math.round(clampedX));
    }

    updateAnchorX();
    window.addEventListener('resize', updateAnchorX);
    return () => window.removeEventListener('resize', updateAnchorX);
  }, [isFiltersDrawer, filtersTriggerRef, drawerContainerRef, filtersButtonLabel]);

  useLayoutEffect(() => {
    const paneEl = cameraPaneRef.current;
    const controlsEl = cameraTopControlsRef.current;
    if (!paneEl || !controlsEl) {
      return undefined;
    }

    const syncTopInset = () => {
      const nextHeight = Math.ceil(controlsEl.getBoundingClientRect().height);
      if (nextHeight > 0) {
        paneEl.style.setProperty('--camera-top-controls-inset', `${nextHeight}px`);
      }
    };

    syncTopInset();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(syncTopInset);
      observer.observe(controlsEl);
      window.addEventListener('resize', syncTopInset);
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', syncTopInset);
        paneEl.style.removeProperty('--camera-top-controls-inset');
      };
    }
    window.addEventListener('resize', syncTopInset);
    return () => {
      window.removeEventListener('resize', syncTopInset);
      paneEl.style.removeProperty('--camera-top-controls-inset');
    };
  }, [showMemeSplitStage, cameraStatus, showCameraSwitchButton, filtersButtonLabel, stageStatusPill]);

  const cameraPaneTopControls = (
    <div
      ref={cameraTopControlsRef}
      data-camera-top-controls="true"
      className={`pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-1.5 px-2 sm:px-3 xl:px-4 ${
        isFiltersDrawer ? 'z-[45]' : 'z-20'
      } ${
        showMemeSplitStage
          ? 'pt-1.5 md:pt-[max(0.75rem,env(safe-area-inset-top))]'
          : 'pt-[max(0.5rem,env(safe-area-inset-top))] md:pt-[max(0.75rem,env(safe-area-inset-top))]'
      }`}
    >
      {/* Classic navigation and camera status (full width on <md so Help sits cleanly right without crowding) */}
      <div
        className={`pointer-events-auto items-center gap-1 sm:gap-1.5 ${
          showMemeSplitStage && !stageStatusPill
            ? 'hidden'
            : !showMemeSplitStage
              ? 'flex w-full min-w-0 md:w-auto'
              : 'flex min-w-0'
        }`}
      >
        {!showMemeSplitStage && typeof onEditSetup === 'function' ? (
          <button
            type="button"
            data-edit-setup-trigger="true"
            disabled={isBoothModeLocked}
            aria-label="Edit Setup"
            onClick={onEditSetup}
            className={cameraControlPill(false, false, false)}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span>Setup</span>
          </button>
        ) : null}

        {!showMemeSplitStage && typeof onExitBooth === 'function' ? (
          <button
            type="button"
            data-exit-booth-trigger="true"
            disabled={isBoothModeLocked}
            aria-label="Exit Photo Booth to Library"
            onClick={onExitBooth}
            className={cameraControlPill(false, false, false)}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span>Exit</span>
          </button>
        ) : null}

        {stageStatusPill ? (
          <span
            data-stage-status-pill="true"
            className="inline-flex min-h-11 items-center rounded-full border border-[#C43670]/70 bg-[#FBF4EB]/95 px-3 py-1.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
          >
            {stageStatusPill}
          </span>
        ) : null}

        {!showMemeSplitStage && typeof onOpenHelp === 'function' ? (
          <button
            type="button"
            data-booth-help-trigger="true"
            disabled={isCountdownActive || isStripRunning}
            aria-haspopup="dialog"
            aria-expanded={isHelpOpen}
            aria-label="Help: booth guide and keyboard shortcuts"
            title="Photo Booth Guide"
            onClick={(event) => onOpenHelp(event.currentTarget)}
            className={`${cameraControlPill(isHelpOpen, false, false)} ml-auto md:ml-0`}
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span className="hidden sm:inline">Help</span>
          </button>
        ) : null}
      </div>

      {/* Camera controls: bottom thumb zone above shutter on <md Classic Booth; top-right on md+ desktop */}
      {cameraStatus !== 'error' ? (
        <div
          data-camera-action-tray="true"
          className={`pointer-events-auto flex max-w-full flex-wrap justify-center items-center gap-0.5 rounded-2xl border-2 border-[#C43670] bg-[#FBF4EB] p-0.5 ${
            showMemeSplitStage
              ? !stageStatusPill
                ? 'mx-auto flex-wrap justify-center md:mr-0 md:justify-end'
                : 'flex-wrap justify-end'
              : `${
                  isCaptureHudActive || isFiltersDrawer || isTimerPopoverOpen ? 'max-md:hidden ' : ''
                }fixed inset-x-2 bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+3.75rem)] z-30 mx-auto w-fit max-w-[calc(100vw-1rem)] justify-center border-2 border-[#C43670] shadow-[0_2px_0_#C43670] md:static md:inset-x-auto md:bottom-auto md:z-auto md:mx-0 md:w-auto md:max-w-full md:flex-wrap md:justify-end md:border md:border-[#C43670]/60 md:shadow-none`
          }`}
        >
          <button
            ref={timerTriggerRef}
            type="button"
            data-timer-pill="true"
            disabled={areCameraControlsLocked}
            aria-expanded={isTimerPopoverOpen}
            aria-controls="booth-timer-popover"
            aria-haspopup="dialog"
            aria-keyshortcuts="t"
            aria-label={countdownSec === 0 ? 'Timer: Off' : `${countdownSec}s Timer`}
            title="Countdown timer (T)"
            onClick={onToggleTimerPopover}
            className={cameraControlPill(isTimerPopoverOpen || countdownSec > 0, showMemeSplitStage)}
          >
            <Timer className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span className="tabular-nums">
              {countdownSec === 0 ? 'Timer' : `${countdownSec}s`}
            </span>
            <ChevronDown
              className={`hidden h-3 w-3 shrink-0 text-[#C43670] transition-transform duration-150 sm:inline ${
                isTimerPopoverOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            disabled={areCameraControlsLocked}
            aria-pressed={mirrored}
            aria-keyshortcuts="m"
            aria-label={mirrored ? 'Mirror: On' : 'Mirror: Off'}
            title={
              mirrored
                ? 'Mirror: On — flips preview & saved shot (M)'
                : 'Mirror: Off — saves unflipped text (M)'
            }
            onClick={onToggleMirror}
            className={cameraControlPill(mirrored, showMemeSplitStage)}
          >
            <FlipHorizontal className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span>Mirror</span>
          </button>

          {cameraStatus === 'ready' ? (
            <button
              ref={filtersTriggerRef}
              type="button"
              data-filters-drawer-trigger="true"
              data-filters-connected={isFiltersDrawer ? 'true' : undefined}
              data-active-filter-pill={showActiveFilterReadout ? 'true' : undefined}
              disabled={isFiltersButtonDisabled}
              aria-expanded={isFiltersDrawer}
              aria-controls="booth-filters-drawer"
              aria-keyshortcuts="f"
              aria-label={
                hasActiveFilterOrProp ? `${filtersMenuTitle}: ${filtersButtonLabel}` : filtersMenuTitle
              }
              title={isMemeMode ? 'Live filters (F)' : 'Live filters & props (F)'}
              onClick={(event) => onOpenDrawer?.('filters', event.currentTarget)}
              className={`${cameraControlPill(
                !isFiltersDrawer && hasActiveFilterOrProp,
                showMemeSplitStage
              )} ${
                isFiltersDrawer
                  ? '!bg-[#FBD9E5] ring-2 ring-[#C43670] ring-inset hover:!bg-[#FBD9E5]'
                  : ''
              }`}
            >
              <Sliders className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span
                className={`truncate tabular-nums ${
                  isMemeMode
                    ? 'max-w-[104px] sm:max-w-[136px] md:max-w-[120px] lg:max-w-[152px] xl:max-w-[180px]'
                    : 'max-w-[96px] sm:max-w-[180px]'
                }`}
              >
                {!isMemeMode && hasActiveFilterOrProp ? (
                  <>Filters <span className="sr-only sm:not-sr-only">· {filtersButtonLabel}</span></>
                ) : filtersButtonLabel}
              </span>
            </button>
          ) : null}

          {showCameraSwitchButton ? (
            <button
              type="button"
              disabled={areCameraControlsLocked}
              aria-label={cameraSwitchLabel}
              title={
                nextWebcamDeviceLabel ? `Switch to ${nextWebcamDeviceLabel}` : cameraSwitchLabel
              }
              onClick={onSwitchCamera}
              className={cameraControlPill(false, showMemeSplitStage)}
            >
              <SwitchCamera className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>Flip</span>
            </button>
          ) : null}

          {showMemeSplitStage ? sessionSetupTriggerElement : null}
        </div>
      ) : null}
    </div>
  );

  const cameraPane = (
    <div ref={cameraPaneRef} className="relative h-full w-full overflow-hidden bg-[#1E1E20]">
      {viewfinderElement}
      {cameraPaneTopControls}
    </div>
  );

  const drawerPositionClass = isFiltersDrawer
    ? showMemeSplitStage
      ? 'inset-x-0 top-0 max-h-[50dvh] rounded-b-[24px] border-2 border-[#C43670] md:inset-x-auto md:top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] md:right-3 md:bottom-4 md:left-auto md:max-h-none md:w-[356px] md:rounded-[24px] xl:right-4'
      : 'inset-x-0 bottom-0 max-h-[54dvh] rounded-t-[24px] border-2 border-[#C43670] md:inset-x-auto md:top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] md:right-3 md:bottom-4 md:left-auto md:max-h-none md:w-[364px] md:rounded-[24px] xl:right-4'
    : 'inset-x-0 bottom-0 max-h-[78dvh] rounded-t-[24px] border-2 border-[#C43670] md:inset-x-auto md:top-4 md:bottom-4 md:left-4 md:max-h-none md:w-[356px] md:rounded-[24px]';

  const isTopDockedDrawer = isFiltersDrawer && showMemeSplitStage;

  const timerPositionClass = showMemeSplitStage
    ? 'inset-x-0 top-0 max-h-[48dvh] rounded-b-[24px] border-2 border-[#C43670] pt-[max(0.75rem,env(safe-area-inset-top))] md:inset-x-auto md:top-16 md:right-4 md:w-72 md:rounded-[20px] md:pt-4'
    : 'inset-x-0 bottom-0 max-h-[44dvh] rounded-t-[24px] border-2 border-[#C43670] md:inset-x-auto md:top-16 md:right-4 md:bottom-auto md:w-72 md:rounded-[20px]';

  const boothNoticeBanner = boothNotice ? (
    <div
      data-booth-notice="true"
      role={boothNotice.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => boothNotice.onPauseTimer?.()}
      onMouseLeave={() => boothNotice.onResumeTimer?.()}
      onFocus={() => boothNotice.onPauseTimer?.()}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          boothNotice.onResumeTimer?.();
        }
      }}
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
            className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{boothNotice.undoLabel || 'Undo'}</span>
          </button>
        ) : null}
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={onDismissNotice}
          className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-[#6B1B3D] hover:bg-[#F283AF]/40 ${PRESS_FX}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : null;

  const showMobileSingleShotRoll =
    showMemeSplitStage &&
    memeShotCount === 1 &&
    retakingShotIndex === null &&
    activeCaptureDrawer !== 'deck' &&
    activeMemeDeck.length > 1;

  const hasPinnedMultiShotDock = Boolean(
    showMemeSplitStage &&
      retakingShotIndex === null &&
      memeShotCount > 1 &&
      liveQueuePreview.length > 0
  );

  return (
    <div
      ref={stageRootRef}
      role="dialog"
      aria-modal="true"
      aria-label={isMemeMode ? 'Meme Challenge live camera' : 'Photo Booth live camera'}
      tabIndex={-1}
      data-fullscreen-capture-stage="true"
      data-booth-mode={isMemeMode ? 'meme' : 'classic'}
      className="fixed inset-0 z-40 h-dvh w-full overflow-hidden bg-[#1E1E20] text-[#6B1B3D] focus:outline-none"
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {countdownAnnouncement}
      </div>
      <h2 className="sr-only">Photo Booth</h2>

      {/* Primary Viewport Split: 50/50 Top-Bottom on Mobile (<md), Side-by-Side on Short Landscape / 200% Zoom & Desktop (md+) */}
      {showMemeSplitStage ? (
        <div
          data-meme-split-stage="true"
          className="grid h-full w-full grid-rows-2 [@media(max-height:540px)_and_(min-width:560px)]:grid-cols-2 [@media(max-height:540px)_and_(min-width:560px)]:grid-rows-1 md:grid-cols-2 md:grid-rows-1"
        >
          <div className="relative min-h-0 min-w-0 border-b-2 border-[#C43670] [@media(max-height:540px)_and_(min-width:560px)]:border-r-2 [@media(max-height:540px)_and_(min-width:560px)]:border-b-0 md:border-r-2 md:border-b-0">
            <MemeReferenceStage
              meme={activeReferenceMeme}
              playersMode={memePlayersMode}
              deckScope={deckScope}
              deckScopeLabel={deckScopeLabel}
              deckCount={activeMemeDeck.length}
              isDeckLoading={isDeckLoading}
              isSpinning={isSpinningMeme}
              shuffleMix={shuffleMix}
              isShuffleSettling={isShuffleSettling}
              retakingShotIndex={retakingShotIndex}
              controlsLocked={areMemeSetupControlsLocked}
              isDeckOpen={activeCaptureDrawer === 'deck'}
              poseTriggerRef={poseTriggerRef}
              onEditSetup={onEditSetup}
              onExitBooth={onExitBooth}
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

      {/* Floating Bottom-Center Capture Dock */}
      <div
        data-booth-controls-deck="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-1.5 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:gap-2 md:px-3 md:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {!activeCaptureDrawer && !isSessionSetupOpen && boothNoticeBanner ? (
          <div
            className={
              !showMemeSplitStage && !isCaptureHudActive && cameraStatus !== 'error'
                ? 'mb-[3.75rem] flex w-full justify-center md:mb-0'
                : 'flex w-full justify-center'
            }
          >
            {boothNoticeBanner}
          </div>
        ) : null}

        {isCaptureHudActive ? (
          <div className="pointer-events-auto w-full max-w-xl">{countdownHudElement}</div>
        ) : (
          <>
            {isMemeMode && retakingShotIndex !== null ? (
              <div
                data-retaking-shot-badge="true"
                className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full border-2 border-[#C43670] bg-[#F3CC97] py-1 pr-1.5 pl-3.5 text-xs font-extrabold text-[#6B1B3D]"
              >
                <span className="tabular-nums">
                  Retaking Shot #{retakingShotIndex + 1}
                  {activeReferenceMeme?.title ? ` · ${activeReferenceMeme.title}` : ''}
                </span>
                <button
                  type="button"
                  disabled={isCountdownActive}
                  onClick={onCancelSingleShotRetake}
                  className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                >
                  <X className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                  <span>Back to strip</span>
                </button>
              </div>
            ) : null}

            <div
              data-capture-dock-row={hasPinnedMultiShotDock ? 'inline-mobile' : 'stacked'}
              className={`flex max-w-full items-center justify-center ${
                hasPinnedMultiShotDock
                  ? 'flex-wrap gap-1.5 md:flex-col md:flex-nowrap md:gap-2'
                  : 'flex-col gap-1.5 md:gap-2'
              }`}
            >
              {/* Floating Pose / Shot Order Pill Capsule (valid ARIA role="group", never role="listitem" on <button>) */}
              {showMemeSplitStage && retakingShotIndex === null ? (
                memeShotCount > 1 && liveQueuePreview.length > 0 ? (
                  <div
                    data-floating-pose-dock="true"
                    data-chosen-queue-strip="true"
                    role="group"
                    aria-label="Selected pose order"
                    className="pointer-events-auto flex max-w-full items-center rounded-full border border-[#C43670]/60 bg-[#FBF4EB]/95 p-0.5 md:p-1"
                  >
                    <div
                      data-queue-slots-track="true"
                      className="flex min-w-0 items-center gap-0.5 overflow-x-auto p-0.5 md:gap-1 md:p-1"
                    >
                      {liveQueuePreview.slice(0, memeShotCount).map((item, idx) => {
                        const isDone = idx < completedCount;
                        const isCurrent = isStripRunning
                          ? idx === stripCurrentIndex
                          : idx === focusedQueueSlot;
                        const pillTone = isCurrent
                          ? `bg-[#C43670] text-[#FBF4EB]${isSpinningMeme ? ' ring-2 ring-[#F3CC97]' : ''}`
                          : isDone
                            ? 'bg-[#F283AF] text-[#6B1B3D]'
                            : 'bg-transparent text-[#6B1B3D] hover:bg-[#FBD9E5]';

                        if (canSwitchQueueSlot) {
                          return (
                            <button
                              key={`${item?.id ?? 'slot'}-${idx}`}
                              type="button"
                              data-queue-slot={idx + 1}
                              aria-pressed={isCurrent}
                              aria-label={`Shot #${idx + 1}: ${item?.title || 'Selected pose'}`}
                              onClick={() => onSelectQueueSlot(idx)}
                              className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-xs font-extrabold tabular-nums md:min-w-0 md:px-3 ${PRESS_FX} ${pillTone}`}
                            >
                              <span>#{idx + 1}</span>
                              <span className="hidden max-w-[96px] truncate md:inline lg:max-w-[110px]">
                                {item?.title || 'Selected pose'}
                              </span>
                            </button>
                          );
                        }

                        return (
                          <span
                            key={`${item?.id ?? 'slot'}-${idx}`}
                            data-queue-slot={idx + 1}
                            aria-current={isCurrent ? 'step' : undefined}
                            className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-xs font-extrabold tabular-nums md:min-w-0 md:px-3 ${pillTone}`}
                          >
                            {isDone ? (
                              <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                            ) : null}
                            <span>#{idx + 1}</span>
                            <span className="hidden max-w-[96px] truncate md:inline lg:max-w-[110px]">
                              {item?.title || 'Selected pose'}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                    {activeCaptureDrawer !== 'deck' ? (
                      <div className="shrink-0 border-l-2 border-[#C43670]/20 pl-0.5 md:pl-1">
                        <button
                          type="button"
                          disabled={
                            areMemeSetupControlsLocked || activeMemeDeck.length < 1 || isSpinningMeme
                          }
                          aria-keyshortcuts="r"
                          aria-label={isSpinningMeme ? 'Shuffling pose…' : 'Shuffle pose'}
                          title="Shuffle current slot (R)"
                          onClick={onRandomMeme}
                          className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] md:px-2.5 ${PRESS_FX}`}
                        >
                          <Shuffle
                            className={`h-3.5 w-3.5 text-[#C43670] ${
                              isSpinningMeme ? 'meme-shuffle-icon-active' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span>Shuffle</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : quickPosePills.length > 0 ? (
                  <div
                    data-floating-pose-dock="true"
                    role="group"
                    aria-label="Quick pose switcher"
                    className="pointer-events-auto hidden max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[#C43670]/60 bg-[#FBF4EB]/95 p-1 md:inline-flex"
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
                          className={`inline-flex min-h-11 max-w-[144px] shrink-0 items-center truncate rounded-full px-3.5 py-1.5 text-xs font-extrabold ${PRESS_FX} ${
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
                        disabled={
                          areMemeSetupControlsLocked || activeMemeDeck.length < 1 || isSpinningMeme
                        }
                        aria-keyshortcuts="r"
                        aria-label={isSpinningMeme ? 'Shuffling pose…' : 'Shuffle pose'}
                        title="Shuffle pose (R)"
                        onClick={onRandomMeme}
                        className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-full px-3 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                      >
                        <Shuffle
                          className={`h-3.5 w-3.5 text-[#C43670] ${
                            isSpinningMeme ? 'meme-shuffle-icon-active' : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>Shuffle</span>
                      </button>
                    ) : null}
                  </div>
                ) : null
              ) : null}

              {/* Primary Shutter Control + Mobile 1-Shot Thumb-Zone Roll Button */}
              {cameraStatus !== 'error' ? (
                <div className="pointer-events-auto flex shrink-0 flex-col items-center gap-1">
                  <div className="flex items-center justify-center gap-3">
                    <button
                      ref={shutterBtnRef}
                      type="button"
                      disabled={cameraStatus !== 'ready' || isCountdownActive || isStripRunning}
                      aria-keyshortcuts="Space"
                      aria-label={shutterAriaLabel}
                      onClick={onCaptureClick}
                      className={`group relative inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-[#FBF4EB] bg-[#C43670] px-4 py-2 text-sm font-extrabold text-[#FBF4EB] hover:bg-[#A83162] disabled:hover:bg-[#C43670] md:px-6 ${DARK_STAGE_PRESS_FX}`}
                    >
                      <span className="inline-flex items-center justify-center">
                        {isCountdownActive ? (
                          <span className="text-lg font-extrabold tabular-nums">
                            {activeCountdown}
                          </span>
                        ) : (
                          <Camera className="h-5 w-5 md:h-4 md:w-4" aria-hidden="true" />
                        )}
                      </span>
                      <span className="whitespace-nowrap">
                        {shutterLabel}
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

                    {showMobileSingleShotRoll ? (
                      <button
                        type="button"
                        data-mobile-roll-button="true"
                        disabled={areMemeSetupControlsLocked || isSpinningMeme}
                        aria-label={isSpinningMeme ? 'Shuffling pose…' : 'Shuffle pose'}
                        title="Shuffle pose (R)"
                        onClick={onRandomMeme}
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#C43670]/65 bg-[#FBF4EB]/95 px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] md:hidden ${DARK_STAGE_PRESS_FX}`}
                      >
                        <Shuffle
                          className={`h-3.5 w-3.5 text-[#C43670] ${
                            isSpinningMeme ? 'meme-shuffle-icon-active' : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>Shuffle</span>
                      </button>
                    ) : null}
                  </div>

                  {isMemeMode &&
                  memeShotCount > 1 &&
                  retakingShotIndex === null &&
                  !hasPinnedMultiShotDock ? (
                    <span className="rounded-full border-2 border-[#FBF4EB]/35 bg-[#1E1E20]/90 px-2.5 py-0.5 text-xs font-bold text-[#FBF4EB] md:hidden">
                      {shutterCaptionText}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* High-contrast scrimmed privacy note (xl+ only & hidden during active HUD so zero overlap) */}
      {!isCaptureHudActive ? (
        <p
          data-privacy-cue="true"
          className="pointer-events-none fixed bottom-3 left-3.5 z-20 hidden items-center gap-1.5 rounded-full border-2 border-[#FBF4EB]/35 bg-[#1E1E20]/90 px-3 py-1.5 text-xs font-bold text-[#FBF4EB] xl:inline-flex"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#F3CC97]" aria-hidden="true" />
          <span>Camera stays on your device. Downloads strip GPS.</span>
        </p>
      ) : null}

      {/* Hoisted Timer Dialog (safe-area-aware top-half sheet on <md Meme Split) */}
      {isTimerPopoverOpen ? (
        <>
          <div
            data-timer-popover-backdrop="true"
            aria-hidden="true"
            onClick={handleCloseTimer}
            className="fixed inset-0 z-40 bg-transparent"
          />
          <div
            ref={resolvedTimerDialogRef}
            id="booth-timer-popover"
            role="dialog"
            aria-modal="true"
            aria-labelledby={timerHeadingId}
            className={`fixed z-50 space-y-3 overflow-y-auto bg-[#FBD9E5] p-4 shadow-[0_2px_0_#C43670] ${timerPositionClass}`}
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#C43670]/25 pb-2">
              <h2 id={timerHeadingId} className="text-sm font-extrabold text-[#6B1B3D]">
                Countdown Timer
              </h2>
              <button
                ref={timerCloseBtnRef}
                type="button"
                aria-label="Done, close timer options"
                onClick={handleCloseTimer}
                className={floatingPill()}
              >
                <X className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                <span>Done</span>
              </button>
            </div>
            <div role="group" aria-label="Countdown timer" className="grid grid-cols-4 gap-2">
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
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-[12px] border-2 px-2 py-2 text-xs font-extrabold tabular-nums text-[#6B1B3D] ${PRESS_FX} ${
                      countdownSec === sec
                        ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                        : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6]'
                    }`}
                  >
                    {countdownSec === sec ? (
                      <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                    ) : null}
                    <span>{sec === 0 ? 'Off' : `${sec}s`}</span>
                  </button>
                );
              })}
            </div>
            {isMemeMode && memeShotCount > 1 && retakingShotIndex === null ? (
              <p className="text-xs font-bold text-[#6B1B3D]">
                Strips need a 3s, 5s, or 10s timer (1.2s pause between shots).
              </p>
            ) : null}
          </div>
        </>
      ) : null}

      {/* Hoisted Session Options Overlay (outside cameraPane overflow-hidden) */}
      {showMemeSplitStage ? sessionSetupOverlayElement : null}

      {/* Overlay Drawer: Filters (#booth-filters-drawer, safe-area top-half on <md Meme Split) or Choose Pose (#meme-deck-drawer) */}
      {activeCaptureDrawer ? (
        <>
          <div
            data-capture-drawer-backdrop="true"
            aria-hidden="true"
            onClick={() => onCloseDrawer?.({ restoreFocus: true })}
            className={`fixed inset-0 z-40 ${
              isFiltersDrawer ? 'bg-transparent' : 'bg-[#1E1E20]/45 md:bg-[#1E1E20]/20'
            }`}
          />
          <aside
            ref={drawerContainerRef}
            id={isFiltersDrawer ? 'booth-filters-drawer' : 'meme-deck-drawer'}
            role="dialog"
            aria-modal="true"
            aria-labelledby={drawerHeadingId}
            data-capture-drawer={activeCaptureDrawer}
            data-sheet-edge={isFiltersDrawer ? (isTopDockedDrawer ? 'top' : 'bottom') : undefined}
            data-mobile-sheet-open={activeCaptureDrawer === 'deck' ? 'true' : undefined}
            style={
              isFiltersDrawer && filtersAnchorX !== null
                ? { '--filters-anchor-x': `${filtersAnchorX}px` }
                : undefined
            }
            className={`fixed z-50 flex flex-col bg-[#FBD9E5] shadow-[0_2px_0_#C43670] ${
              isFiltersDrawer ? 'booth-filters-popover overflow-visible' : 'overflow-hidden'
            } ${drawerPositionClass}`}
          >
            {isFiltersDrawer ? (
              <span
                aria-hidden="true"
                data-filters-connector="true"
                className="booth-filters-notch"
              />
            ) : null}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px]">
              <div
                className={`shrink-0 space-y-2 border-b-2 border-[#C43670]/25 bg-[#FBD9E5] px-4 pb-3 ${
                  isTopDockedDrawer
                    ? 'pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-3'
                    : 'pt-3'
                }`}
              >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 id={drawerHeadingId} className="text-base font-extrabold text-[#6B1B3D]">
                    {isFiltersDrawer ? filtersMenuTitle : 'Choose Pose'}
                  </h2>
                  {activeCaptureDrawer === 'deck' ? (
                    <p
                      data-deck-scope-badge="true"
                      className="truncate text-xs font-bold tabular-nums text-[#6B1B3D]"
                    >
                      {deckScopeLabel} · {activeMemeDeck.length}
                    </p>
                  ) : null}
                </div>
                <button
                  ref={drawerCloseBtnRef}
                  type="button"
                  onClick={() => onCloseDrawer?.({ restoreFocus: true })}
                  className={floatingPill()}
                >
                  <X className="h-3.5 w-3.5 text-[#6B1B3D]" aria-hidden="true" />
                  <span>Done</span>
                </button>
              </div>

              {activeCaptureDrawer === 'deck' && memeShotCount > 1 ? (
                <div
                  data-editing-slot-banner="true"
                  className="flex flex-col gap-1.5 rounded-[14px] bg-[#FBF4EB] px-2.5 py-2"
                >
                  <span className="text-xs font-extrabold tabular-nums text-[#6B1B3D]">
                    {memeStripMode === 'same_meme'
                      ? `Applies to all ${memeShotCount} shots (Same pose)`
                      : liveQueuePreview.length > 0
                        ? `Editing Shot #${Math.min(focusedQueueSlot + 1, memeShotCount)} of ${memeShotCount}`
                        : `Editing Shot #1 of ${memeShotCount} (starting pose)`}
                  </span>
                  {memeStripMode !== 'same_meme' &&
                  canSwitchQueueSlot &&
                  liveQueuePreview.length > 0 ? (
                    <div
                      role="group"
                      aria-label="Choose strip slot to edit"
                      className="grid grid-cols-4 gap-1"
                    >
                      {Array.from({ length: memeShotCount }, (_, idx) => {
                        const isFocused = idx === focusedQueueSlot;
                        return (
                          <button
                            key={idx}
                            type="button"
                            aria-pressed={isFocused}
                            aria-label={`Edit shot #${idx + 1}`}
                            onClick={() => onSelectQueueSlot?.(idx)}
                            className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border-2 px-2 text-xs font-extrabold tabular-nums text-[#6B1B3D] ${PRESS_FX} ${
                              isFocused
                                ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                                : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]'
                            }`}
                          >
                            {isFocused ? (
                              <Check className="h-3 w-3 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                            ) : null}
                            <span>#{idx + 1}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div
              data-drawer-scroll-body="true"
              className="min-h-0 flex-1 overflow-y-auto pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-4"
            >
              {activeCaptureDrawer === 'deck' ? (
                <div className="px-3.5 pt-3">
                  <button
                    type="button"
                    disabled={
                      areMemeSetupControlsLocked || activeMemeDeck.length < 1 || isSpinningMeme
                    }
                    aria-label={isSpinningMeme ? 'Shuffling pose…' : 'Shuffle pose'}
                    title="Pick a random pose from this deck"
                    onClick={onRandomMeme}
                    className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                  >
                    <Shuffle
                      className={`h-3.5 w-3.5 text-[#C43670] ${
                        isSpinningMeme ? 'meme-shuffle-icon-active' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>{isSpinningMeme ? 'Shuffling…' : 'Shuffle pose'}</span>
                  </button>
                </div>
              ) : null}
              {isFiltersDrawer ? filtersPanelElement : memePickerElement}
            </div>
              {boothNoticeBanner ? (
                <div
                  data-drawer-pinned-notice="true"
                  className="shrink-0 border-t-2 border-[#C43670]/25 bg-[#FBD9E5] px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3"
                >
                  {boothNoticeBanner}
                </div>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
