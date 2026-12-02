import {
  Check,
  Maximize2,
  Minimize2,
  Shuffle,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

function StationeryEmptySparkle() {
  return (
    <svg
      width="56"
      height="44"
      viewBox="0 0 56 44"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="6"
        y="8"
        width="44"
        height="30"
        rx="10"
        fill="#FBD9E5"
        stroke="#C43670"
        strokeWidth="2.5"
      />
      <circle cx="21" cy="22" r="5" fill="#F3CC97" stroke="#C43670" strokeWidth="2" />
      <path
        d="M14 34L24 24L31 30L37 25L44 34"
        stroke="#6B1B3D"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M46 4L47.5 8.5L52 10L47.5 11.5L46 16L44.5 11.5L40 10L44.5 8.5L46 4Z"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MemeReferenceStage({
  meme,
  playersMode = 'solo',
  shotCount = 1,
  deckScope = 'builtin',
  deckScopeLabel = 'Built-in',
  deckCount = 0,
  isSpinning = false,
  stripPhase = null,
  stripCurrentIndex = 0,
  stripCapturedCount = 0,
  retakingShotIndex = null,
  controlsLocked = false,
  isDrawerOpen = false,
  onRandomMeme,
  onOpenUploadTab,
  onUseBuiltinDeck,
}) {
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);
  const expandBtnRef = useRef(null);
  const prevStripPhaseRef = useRef(stripPhase);

  const isMultiShot = shotCount > 1;
  const isStripActive = Boolean(stripPhase);
  const isDeckEmpty = deckCount === 0 && !meme;
  const isMobileCompact = !isMobileExpanded && !isDeckEmpty;

  const activeStepNumber =
    retakingShotIndex !== null
      ? retakingShotIndex + 1
      : isStripActive
        ? Math.min(shotCount, stripCurrentIndex + 1)
        : 1;
  const completedCount = isStripActive ? stripCapturedCount : 0;

  // Collapse mobile full-size peek ONLY on transition into a strip or drawer open — never every 1s tick
  useEffect(() => {
    const enteredStrip = !prevStripPhaseRef.current && Boolean(stripPhase);
    prevStripPhaseRef.current = stripPhase;
    if (enteredStrip || isDrawerOpen) {
      setIsMobileExpanded(false);
    }
  }, [stripPhase, isDrawerOpen]);

  useEffect(() => {
    if (!isMobileExpanded || isDrawerOpen) {
      return undefined;
    }
    function handleKeyDown(event) {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsMobileExpanded(false);
        window.requestAnimationFrame(() => {
          expandBtnRef.current?.focus?.();
        });
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileExpanded, isDrawerOpen]);

  const mobileCoachingText =
    playersMode === 'duo' && (meme?.p1Hint || meme?.p2Hint)
      ? [meme.p1Hint, meme.p2Hint].filter(Boolean).join(' · ')
      : meme?.poseTip || '';

  return (
    <div
      data-meme-reference-stage="true"
      data-mobile-pip-expanded={isMobileExpanded ? 'true' : 'false'}
      className="flex min-w-0 flex-col overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5]"
    >
      {/* Mobile (<sm) docked compact strip — sits cleanly ABOVE camera, never covers user's face */}
      {isMobileCompact ? (
        <div
          data-mobile-docked-reference="true"
          className="flex items-center gap-2.5 bg-[#FBF4EB] p-2.5 sm:hidden"
        >
          <div className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-[14px] border-2 border-[#C43670] bg-[#1E1E20]">
            {meme?.imageUrl ? (
              <img
                src={meme.imageUrl}
                alt={`Reference meme: ${meme.title}`}
                crossOrigin={meme.requiresCors ? 'anonymous' : undefined}
                className={`h-full w-full object-contain transition-transform duration-100 motion-reduce:transition-none ${
                  isSpinning ? 'scale-[0.95] ring-2 ring-[#F3CC97]' : ''
                }`}
              />
            ) : null}
            <button
              ref={expandBtnRef}
              type="button"
              data-mobile-pip-toggle="true"
              aria-expanded="false"
              aria-label="Expand reference meme"
              onClick={() => setIsMobileExpanded(true)}
              className="absolute inset-0 z-10 flex items-end justify-end p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB]/95 text-[#6B1B3D]"
              >
                <Maximize2 className="h-3 w-3" />
              </span>
            </button>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                data-deck-scope-badge="true"
                className="inline-flex max-w-full items-center truncate rounded-full border border-[#C43670] bg-[#FBD9E5] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
              >
                {deckScopeLabel} · {deckCount}
              </span>
              {retakingShotIndex !== null ? (
                <span
                  data-retaking-shot-badge="true"
                  className="inline-flex items-center rounded-full border border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
                >
                  Retaking Shot #{retakingShotIndex + 1}
                </span>
              ) : isMultiShot ? (
                <span
                  data-strip-step-badge="true"
                  className="inline-flex items-center rounded-full border border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
                >
                  Shot {activeStepNumber}/{shotCount}
                </span>
              ) : null}
            </div>

            {meme?.title ? (
              <p className="truncate text-sm font-extrabold text-[#6B1B3D]" title={meme.title}>
                {meme.title}
              </p>
            ) : null}

            {stripPhase === 'intermission' || stripPhase === 'paused' ? (
              <p
                data-strip-intermission="true"
                role="status"
                className="truncate rounded-[14px] bg-[#F3CC97] px-2 py-0.5 text-xs font-extrabold text-[#6B1B3D]"
              >
                {stripPhase === 'paused'
                  ? `Paused · Next #${activeStepNumber}: ${meme?.title}`
                  : `Shot ${completedCount} done! Next #${activeStepNumber}`}
              </p>
            ) : mobileCoachingText ? (
              <p className="line-clamp-2 text-xs leading-snug font-semibold text-[#6B1B3D]">
                {mobileCoachingText}
              </p>
            ) : null}
          </div>

          <button
            type="button"
            disabled={controlsLocked || retakingShotIndex !== null || deckCount < 1 || isSpinning}
            onClick={onRandomMeme}
            aria-label={isSpinning ? 'Rolling next meme…' : 'Roll next meme'}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#FBD9E5] px-2.5 py-2 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBD9E5] ${PRESS_FX}`}
          >
            <Shuffle
              className={`h-3.5 w-3.5 text-[#C43670] ${isSpinning ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>{isSpinning ? '…' : 'Roll'}</span>
          </button>
        </div>
      ) : null}

      {/* Full reference card (always visible on sm+, or on <sm when expanded / deck empty) */}
      <div className={isMobileCompact ? 'hidden sm:flex sm:flex-1 sm:flex-col' : 'flex flex-1 flex-col'}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#C43670]/30 bg-[#FBD9E5] px-3.5 py-2">
          <span
            data-deck-scope-badge={isMobileCompact ? undefined : 'true'}
            className="inline-flex max-w-full items-center gap-1 truncate rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
          >
            {deckScopeLabel} · {deckCount}
          </span>

          {isMobileExpanded ? (
            <button
              type="button"
              data-mobile-pip-collapse="true"
              aria-expanded="true"
              aria-label="Collapse reference meme"
              onClick={() => {
                setIsMobileExpanded(false);
                window.requestAnimationFrame(() => {
                  expandBtnRef.current?.focus?.();
                });
              }}
              className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] sm:hidden ${PRESS_FX}`}
            >
              <Minimize2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Collapse</span>
            </button>
          ) : null}
        </div>

        <div className="relative flex flex-1 items-center justify-center bg-[#1E1E20] p-3">
          {meme?.imageUrl && !isDeckEmpty ? (
            <img
              src={meme.imageUrl}
              alt={isMobileCompact ? '' : `Reference meme: ${meme.title}`}
              aria-hidden={isMobileCompact ? 'true' : undefined}
              crossOrigin={meme.requiresCors ? 'anonymous' : undefined}
              className={`max-h-[34dvh] w-full rounded-[16px] object-contain transition-transform duration-100 motion-reduce:transition-none sm:max-h-[42dvh] lg:max-h-[calc(100dvh-410px)] ${
                isSpinning ? 'scale-[0.97] ring-4 ring-[#F3CC97]' : ''
              }`}
            />
          ) : (
            <div className="flex max-w-xs flex-col items-center gap-2.5 rounded-[20px] bg-[#FBF4EB] p-4 text-center">
              <StationeryEmptySparkle />
              <p className="text-sm font-extrabold text-[#6B1B3D]">
                No memes in {deckScopeLabel} yet
              </p>
              <p className="text-xs leading-relaxed font-semibold text-[#6B1B3D]">
                {deckScope === 'album'
                  ? 'Pick an album from the Library tab in the deck panel, or switch back to Built-in packs.'
                  : 'Upload your own photos, star favorites into My Mix, or use Built-in reaction packs.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {deckScope !== 'album' && typeof onOpenUploadTab === 'function' ? (
                  <button
                    type="button"
                    onClick={onOpenUploadTab}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#C43670] px-3 py-1.5 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload Memes</span>
                  </button>
                ) : null}
                {typeof onUseBuiltinDeck === 'function' ? (
                  <button
                    type="button"
                    onClick={onUseBuiltinDeck}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    <span>Use Built-in</span>
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {isSpinning ? (
            <span
              data-roulette-spinning="true"
              role="status"
              className="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-1 text-xs font-extrabold text-[#6B1B3D]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Rolling…</span>
            </span>
          ) : null}

          {retakingShotIndex !== null ? (
            <span
              data-retaking-shot-badge={isMobileCompact ? undefined : 'true'}
              className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
            >
              Retaking Shot #{retakingShotIndex + 1}
            </span>
          ) : isMultiShot ? (
            <span
              data-strip-step-badge={isMobileCompact ? undefined : 'true'}
              className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
            >
              Shot {activeStepNumber} of {shotCount}
            </span>
          ) : null}

          {stripPhase === 'intermission' || stripPhase === 'paused' ? (
            <div
              data-strip-intermission={isMobileCompact ? undefined : 'true'}
              role="status"
              className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-xs font-extrabold text-[#6B1B3D]"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>
                {stripPhase === 'paused'
                  ? `Paused after Shot ${completedCount} · Next #${activeStepNumber}: ${meme?.title}`
                  : `Shot ${completedCount} captured! Get ready for #${activeStepNumber}: ${meme?.title}`}
              </span>
            </div>
          ) : null}
        </div>

        <div className="space-y-2.5 border-t-2 border-[#C43670]/30 bg-[#FBF4EB] px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            {meme?.title ? (
              <p
                className="min-w-0 truncate text-base font-extrabold tracking-tight text-[#6B1B3D]"
                title={meme.title}
              >
                {meme.title}
              </p>
            ) : (
              <span />
            )}

            <button
              type="button"
              disabled={controlsLocked || retakingShotIndex !== null || deckCount < 1 || isSpinning}
              onClick={onRandomMeme}
              aria-label={isSpinning ? 'Rolling random meme…' : 'Roll random meme'}
              className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB] ${PRESS_FX}`}
            >
              <Shuffle
                className={`h-3.5 w-3.5 text-[#C43670] ${isSpinning ? 'animate-spin motion-reduce:animate-none' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isSpinning ? (
                  'Rolling…'
                ) : (
                  <>
                    Roll<span className="hidden xl:inline"> Random</span>
                  </>
                )}
              </span>
            </button>
          </div>

          {playersMode === 'duo' && (meme?.p1Hint || meme?.p2Hint) ? (
            <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
              {meme.p1Hint ? (
                <p className="rounded-[14px] border border-[#9B5672] bg-[#FBD9E5] px-3 py-2 text-xs leading-snug font-bold text-[#6B1B3D]">
                  {meme.p1Hint}
                </p>
              ) : null}
              {meme.p2Hint ? (
                <p className="rounded-[14px] border border-[#9B5672] bg-[#FBD9E5] px-3 py-2 text-xs leading-snug font-bold text-[#6B1B3D]">
                  {meme.p2Hint}
                </p>
              ) : null}
            </div>
          ) : meme?.poseTip ? (
            <p className="text-sm leading-snug font-semibold text-[#6B1B3D]">{meme.poseTip}</p>
          ) : null}

          {isMultiShot ? (
            <div
              role="list"
              aria-label="Multi-shot progress"
              className="flex flex-wrap items-center gap-2"
            >
              {Array.from({ length: shotCount }, (_, idx) => {
                const isDone = idx < completedCount;
                const isCurrent =
                  retakingShotIndex !== null
                    ? idx === retakingShotIndex
                    : isStripActive && idx === stripCurrentIndex;
                const stepStatus = isDone ? 'completed' : isCurrent ? 'current shot' : 'upcoming';
                return (
                  <span
                    key={idx}
                    role="listitem"
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D] ${
                      isCurrent
                        ? 'bg-[#F3CC97]'
                        : isDone
                          ? 'bg-[#F283AF]'
                          : 'bg-[#FBD9E5]'
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" /> : null}
                    <span>#{idx + 1}</span>
                    <span className="sr-only"> ({stepStatus})</span>
                  </span>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
