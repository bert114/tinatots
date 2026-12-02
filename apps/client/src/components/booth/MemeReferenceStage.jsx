import {
  Check,
  Images,
  Maximize2,
  Minimize2,
  Shuffle,
  Sparkles,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

export function MemeReferenceStage({
  meme,
  playersMode = 'solo',
  shotCount = 1,
  deckScopeLabel = 'Built-in',
  deckCount = 0,
  isSpinning = false,
  stripProgress = null,
  retakingShotIndex = null,
  controlsLocked = false,
  onRandomMeme,
  onOpenDeck,
  onOpenUploadTab,
  onUseBuiltinDeck,
}) {
  const [isMobilePipExpanded, setIsMobilePipExpanded] = useState(false);

  const isMultiShot = shotCount > 1;
  const isDeckEmpty = deckCount === 0 && !meme;
  const isMobilePipCollapsed = !isMobilePipExpanded && !isDeckEmpty;
  const activeStepNumber =
    retakingShotIndex !== null
      ? retakingShotIndex + 1
      : stripProgress
        ? Math.min(shotCount, stripProgress.currentIndex + 1)
        : 1;
  const completedCount = stripProgress?.capturedCount ?? 0;

  useEffect(() => {
    if (controlsLocked || stripProgress) {
      setIsMobilePipExpanded(false);
    }
  }, [controlsLocked, stripProgress]);

  useEffect(() => {
    if (!isMobilePipExpanded) {
      return undefined;
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsMobilePipExpanded(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobilePipExpanded]);

  return (
    <div
      data-meme-reference-stage="true"
      data-mobile-pip-expanded={isMobilePipExpanded ? 'true' : 'false'}
      className={`flex min-w-0 flex-col overflow-hidden border-2 border-[#C43670] bg-[#FBD9E5] sm:static sm:z-auto sm:w-auto sm:rounded-[24px] sm:shadow-none ${
        isDeckEmpty
          ? 'mb-2.5 w-full rounded-[24px] sm:mb-0'
          : isMobilePipExpanded
            ? 'max-sm:absolute max-sm:inset-x-2 max-sm:top-2 max-sm:z-30 max-sm:w-auto max-sm:rounded-[24px] max-sm:shadow-[0_2px_0_#C43670]'
            : 'max-sm:absolute max-sm:top-2.5 max-sm:left-2.5 max-sm:z-20 max-sm:w-[124px] max-sm:rounded-[16px] max-sm:shadow-[0_2px_0_#C43670]'
      }`}
    >
      <div
        className={`flex-wrap items-center justify-between gap-1.5 border-b-2 border-[#C43670] bg-[#FBD9E5] px-2.5 py-1.5 sm:flex sm:gap-2 sm:px-3.5 sm:py-2 ${
          isMobilePipCollapsed ? 'hidden' : 'flex'
        }`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="hidden items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D] sm:inline-flex">
            {playersMode === 'duo' ? (
              <>
                <Users className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Duo</span>
              </>
            ) : (
              <>
                <User className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                <span>Solo</span>
              </>
            )}
          </span>
          <span
            data-deck-scope-badge="true"
            className="inline-flex max-w-full items-center gap-1 truncate rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
          >
            {deckScopeLabel} · {deckCount}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {typeof onOpenDeck === 'function' ? (
            <button
              type="button"
              disabled={controlsLocked || retakingShotIndex !== null}
              onClick={onOpenDeck}
              aria-label="Change meme deck"
              className={`hidden min-h-11 items-center justify-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB] sm:inline-flex lg:hidden ${PRESS_FX}`}
            >
              <Images className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Change Meme</span>
            </button>
          ) : null}

          {isMobilePipExpanded ? (
            <button
              type="button"
              data-mobile-pip-collapse="true"
              aria-expanded="true"
              aria-label="Collapse reference meme"
              onClick={() => setIsMobilePipExpanded(false)}
              className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] sm:hidden ${PRESS_FX}`}
            >
              <Minimize2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              <span>Collapse</span>
            </button>
          ) : null}
        </div>
      </div>

      <div
        className={`relative flex flex-1 items-center justify-center bg-[#1E1E20] sm:p-3 ${
          isMobilePipCollapsed ? 'p-1.5' : 'p-2.5'
        }`}
      >
        {meme?.imageUrl && !isDeckEmpty ? (
          <>
            <img
              src={meme.imageUrl}
              alt={`Reference meme: ${meme.title}`}
              crossOrigin={meme.requiresCors ? 'anonymous' : undefined}
              className={`object-contain transition-transform duration-100 motion-reduce:transition-none sm:aspect-auto sm:h-auto sm:max-h-[42dvh] sm:w-full sm:rounded-[16px] lg:max-h-[calc(100dvh-420px)] ${
                isMobilePipCollapsed
                  ? 'h-[104px] w-[104px] rounded-[14px]'
                  : 'max-h-[34dvh] w-full rounded-[16px]'
              } ${isSpinning ? 'scale-[0.97] ring-4 ring-[#F3CC97]' : ''}`}
            />
            {isMobilePipCollapsed ? (
              <button
                type="button"
                data-mobile-pip-toggle="true"
                aria-expanded="false"
                aria-label="Expand reference meme"
                onClick={() => setIsMobilePipExpanded(true)}
                className="absolute inset-0 z-10 flex items-end justify-end p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] sm:hidden"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB]/95 text-[#6B1B3D]"
                >
                  <Maximize2 className="h-3 w-3" />
                </span>
              </button>
            ) : null}
          </>
        ) : (
          <div className="flex max-w-xs flex-col items-center gap-2.5 rounded-[20px] bg-[#FBF4EB] p-3.5 text-center sm:p-4">
            <p className="text-xs font-extrabold text-[#6B1B3D]">
              No meme photos in your {deckScopeLabel} deck yet
            </p>
            <p className="text-xs font-semibold text-[#6B1B3D]">
              Upload meme images, tap Mix on favorites, or switch back to Built-in photos.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {typeof onOpenUploadTab === 'function' ? (
                <button
                  type="button"
                  onClick={onOpenUploadTab}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#C43670] px-3 py-1.5 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Memes</span>
                </button>
              ) : null}
              {typeof onUseBuiltinDeck === 'function' ? (
                <button
                  type="button"
                  onClick={onUseBuiltinDeck}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] ${PRESS_FX}`}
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
            className="pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-xs font-extrabold text-[#6B1B3D] sm:top-2.5 sm:right-2.5 sm:gap-1.5 sm:px-2.5 sm:py-1"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span className={isMobilePipCollapsed ? 'sr-only sm:not-sr-only' : ''}>Rolling…</span>
          </span>
        ) : null}

        {retakingShotIndex !== null ? (
          <span
            data-retaking-shot-badge="true"
            className={`pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D] sm:top-2.5 sm:left-2.5 sm:px-2.5 sm:py-1 ${
              isMobilePipCollapsed ? 'max-sm:px-1.5' : ''
            }`}
          >
            Retaking Shot #{retakingShotIndex + 1}
          </span>
        ) : isMultiShot ? (
          <span
            data-strip-step-badge="true"
            className={`pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D] sm:top-2.5 sm:left-2.5 sm:px-2.5 sm:py-1 ${
              isMobilePipCollapsed ? 'hidden sm:inline-flex' : 'inline-flex'
            }`}
          >
            Shot {activeStepNumber} of {shotCount}
          </span>
        ) : null}

        {stripProgress?.phase === 'intermission' || stripProgress?.phase === 'paused' ? (
          <div
            data-strip-intermission="true"
            role="status"
            className={`absolute inset-x-2.5 bottom-2.5 items-center justify-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-xs font-extrabold text-[#6B1B3D] sm:flex ${
              isMobilePipCollapsed ? 'hidden' : 'flex'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span>
              {stripProgress.phase === 'paused'
                ? `Paused after Shot ${completedCount} · Next #${activeStepNumber}: ${meme?.title}`
                : `Shot ${completedCount} captured! Get ready for #${activeStepNumber}: ${meme?.title}`}
            </span>
          </div>
        ) : null}
      </div>

      <div
        className={`border-t-2 border-[#C43670] bg-[#FBF4EB] text-xs sm:space-y-2 sm:px-3.5 sm:py-2.5 ${
          isMobilePipCollapsed ? 'space-y-1 p-1.5' : 'space-y-2 px-3 py-2.5'
        }`}
      >
        <div
          className={`flex gap-1.5 sm:flex-row sm:items-center sm:justify-between ${
            isMobilePipCollapsed ? 'flex-col' : 'flex-row items-center justify-between'
          }`}
        >
          {meme?.title ? (
            <p
              className="min-w-0 truncate text-xs font-extrabold text-[#6B1B3D] sm:text-sm"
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
            aria-label="Roll random meme"
            className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBD9E5] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBD9E5] sm:w-auto sm:rounded-[16px] sm:bg-[#FBF4EB] sm:px-3 sm:disabled:hover:bg-[#FBF4EB] ${
              isMobilePipCollapsed ? 'w-full' : ''
            } ${PRESS_FX}`}
          >
            <Shuffle
              className={`h-3.5 w-3.5 text-[#C43670] ${isSpinning ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span className="sm:hidden">{isSpinning ? 'Rolling…' : 'Roll'}</span>
            <span className="hidden sm:inline">{isSpinning ? 'Rolling…' : 'Roll Random'}</span>
          </button>
        </div>

        <div className={isMobilePipCollapsed ? 'hidden space-y-2 sm:block' : 'space-y-2'}>
          {playersMode === 'duo' && (meme?.p1Hint || meme?.p2Hint) ? (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {meme.p1Hint ? (
                <p className="rounded-[14px] border border-[#C43670]/40 bg-[#FBD9E5] px-2.5 py-1.5 font-bold text-[#6B1B3D]">
                  {meme.p1Hint}
                </p>
              ) : null}
              {meme.p2Hint ? (
                <p className="rounded-[14px] border border-[#C43670]/40 bg-[#FBD9E5] px-2.5 py-1.5 font-bold text-[#6B1B3D]">
                  {meme.p2Hint}
                </p>
              ) : null}
            </div>
          ) : meme?.poseTip ? (
            <p className="font-semibold text-[#6B1B3D]">{meme.poseTip}</p>
          ) : null}

          {isMultiShot ? (
            <div
              role="list"
              aria-label="Multi-shot progress"
              className="flex flex-wrap items-center gap-1.5"
            >
              {Array.from({ length: shotCount }, (_, idx) => {
                const isDone = idx < completedCount;
                const isCurrent =
                  retakingShotIndex !== null
                    ? idx === retakingShotIndex
                    : Boolean(stripProgress) && idx === stripProgress.currentIndex;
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
