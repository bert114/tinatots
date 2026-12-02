import { Check, Shuffle, Sparkles, Upload, User, Users } from 'lucide-react';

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
  onOpenUploadTab,
  onUseBuiltinDeck,
}) {
  const isMultiShot = shotCount > 1;
  const isDeckEmpty = deckCount === 0 && !meme;
  const activeStepNumber =
    retakingShotIndex !== null
      ? retakingShotIndex + 1
      : stripProgress
        ? Math.min(shotCount, stripProgress.currentIndex + 1)
        : 1;
  const completedCount = stripProgress?.capturedCount ?? 0;

  return (
    <div
      data-meme-reference-stage="true"
      className="flex min-w-0 flex-col overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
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
            className="inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
          >
            {deckScopeLabel} · {deckCount}
          </span>
        </div>

        <button
          type="button"
          disabled={controlsLocked || retakingShotIndex !== null || deckCount < 1 || isSpinning}
          onClick={onRandomMeme}
          aria-label="Roll random meme"
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB] ${PRESS_FX}`}
        >
          <Shuffle
            className={`h-3.5 w-3.5 text-[#C43670] ${isSpinning ? 'animate-spin motion-reduce:animate-none' : ''}`}
            aria-hidden="true"
          />
          <span>{isSpinning ? 'Rolling…' : 'Random'}</span>
        </button>
      </div>

      <div className="relative flex flex-1 items-center justify-center bg-[#1E1E20] p-2.5 sm:p-3">
        {meme?.imageUrl && !isDeckEmpty ? (
          <img
            src={meme.imageUrl}
            alt={`Reference meme: ${meme.title}`}
            crossOrigin={meme.requiresCors ? 'anonymous' : undefined}
            className={`max-h-[34dvh] w-full rounded-[16px] object-contain transition-transform duration-100 motion-reduce:transition-none sm:max-h-[42dvh] lg:max-h-[calc(100dvh-420px)] ${
              isSpinning ? 'scale-[0.97] ring-4 ring-[#F3CC97]' : ''
            }`}
          />
        ) : (
          <div className="flex max-w-xs flex-col items-center gap-3 rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB] p-4 text-center">
            <p className="text-xs font-extrabold text-[#6B1B3D]">
              No meme photos in your {deckScopeLabel} pool yet
            </p>
            <p className="text-xs font-semibold text-[#9B5672]">
              Upload meme images, pick photos into Chosen Mix, or switch back to Built-in photos.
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
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] ${PRESS_FX}`}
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
            className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1 text-xs font-extrabold text-[#6B1B3D]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Rolling…</span>
          </span>
        ) : null}

        {retakingShotIndex !== null ? (
          <span
            data-retaking-shot-badge="true"
            className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
          >
            Retaking Shot #{retakingShotIndex + 1}
          </span>
        ) : isMultiShot ? (
          <span
            data-strip-step-badge="true"
            className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6B1B3D]"
          >
            Shot {activeStepNumber} of {shotCount}
          </span>
        ) : null}

        {stripProgress?.phase === 'intermission' ? (
          <div
            data-strip-intermission="true"
            role="status"
            className="absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-2 text-xs font-extrabold text-[#6B1B3D]"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span>
              Shot {completedCount} saved! Get ready for #{activeStepNumber}: {meme?.title}
            </span>
          </div>
        ) : null}
      </div>

      <div className="space-y-2 border-t-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2.5 text-xs">
        {meme?.title ? (
          <p className="truncate text-sm font-extrabold text-[#6B1B3D]" title={meme.title}>
            {meme.title}
          </p>
        ) : null}

        {playersMode === 'duo' && (meme?.p1Hint || meme?.p2Hint) ? (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {meme.p1Hint ? (
              <p className="rounded-[16px] border-2 border-[#C43670]/40 bg-[#FBD9E5] px-2.5 py-1.5 font-bold text-[#6B1B3D]">
                {meme.p1Hint}
              </p>
            ) : null}
            {meme.p2Hint ? (
              <p className="rounded-[16px] border-2 border-[#C43670]/40 bg-[#F3CC97] px-2.5 py-1.5 font-bold text-[#6B1B3D]">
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
              return (
                <span
                  key={idx}
                  role="listitem"
                  className={`inline-flex items-center gap-1 rounded-full border-2 border-[#C43670] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#6B1B3D] ${
                    isDone
                      ? 'bg-[#F3CC97]'
                      : isCurrent
                        ? 'bg-[#F283AF]'
                        : 'bg-[#FBD9E5]'
                  }`}
                >
                  {isDone ? <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" /> : null}
                  <span>#{idx + 1}</span>
                </span>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
