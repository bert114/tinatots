import { ArrowLeft, ArrowLeftRight, ImageOff, LogOut, Sparkles, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBF4EB] focus-visible:ring-2 focus-visible:ring-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

function StationeryEmptySparkle() {
  return (
    <svg
      width="52"
      height="40"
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
  deckScope = 'builtin',
  deckScopeLabel = 'Built-in',
  deckCount = 0,
  isDeckLoading = false,
  isSpinning = false,
  shuffleMix = null,
  isShuffleSettling = false,
  retakingShotIndex = null,
  controlsLocked = false,
  isDeckOpen = false,
  poseTriggerRef = null,
  onEditSetup,
  onExitBooth,
  onOpenDeck,
  onOpenUploadTab,
  onUseBuiltinDeck,
}) {
  const [failedImageUrl, setFailedImageUrl] = useState(null);

  useEffect(() => {
    setFailedImageUrl(null);
  }, [meme?.imageUrl]);

  const isDeckEmpty = !isDeckLoading && deckCount === 0 && !meme;
  const isImageBroken =
    !isSpinning && Boolean(meme?.imageUrl && failedImageUrl === meme.imageUrl);
  const shuffleStep = shuffleMix?.step ?? 0;
  const isEvenStep = shuffleStep % 2 === 0;
  const beatMs = Math.min(280, Math.max(125, shuffleMix?.stepDurationMs ?? 160));
  const shuffleStageState = isSpinning
    ? 'mixing'
    : isShuffleSettling
      ? 'settled'
      : 'idle';
  const poseTitle = meme?.title || (isDeckLoading ? 'Loading…' : 'Choose Pose');
  const showDuoHints =
    !isDeckLoading &&
    playersMode === 'duo' &&
    Boolean(meme?.p1Hint) &&
    Boolean(meme?.p2Hint) &&
    !isDeckEmpty &&
    !isImageBroken;
  const showPoseTip =
    !isDeckLoading && !showDuoHints && Boolean(meme?.poseTip) && !isDeckEmpty && !isImageBroken;

  return (
    <div
      data-meme-reference-stage="true"
      className="relative flex h-full w-full flex-col overflow-hidden bg-[#1E1E20]"
    >
      {/* Strict Reference-Pane Top Bar: 3 visibly labeled interactive controls (zero overlap with photo) */}
      <div className="z-20 flex shrink-0 flex-col gap-1.5 px-2.5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1.5 sm:px-4 md:pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex w-full items-center justify-between gap-1.5">
          {typeof onEditSetup === 'function' ? (
            <button
              type="button"
              data-edit-setup-trigger="true"
              disabled={controlsLocked}
              aria-label="Edit Setup"
              onClick={onEditSetup}
              className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-full border border-[#C43670]/60 bg-[#FBF4EB]/95 px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] sm:px-3 ${PRESS_FX}`}
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>Setup</span>
            </button>
          ) : null}

          <button
            ref={poseTriggerRef}
            type="button"
            data-pose-picker-trigger="true"
            disabled={controlsLocked || retakingShotIndex !== null}
            aria-expanded={isDeckOpen}
            aria-controls="meme-deck-drawer"
            aria-label={`Pose: ${poseTitle}. Open deck to change`}
            onClick={(event) => onOpenDeck?.(event.currentTarget)}
            className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border-2 border-[#C43670] px-2.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] sm:max-w-[300px] sm:px-3 ${PRESS_FX} ${
              isDeckOpen ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]/95 hover:bg-[#FBD9E5]'
            }`}
          >
            <span
              aria-hidden="true"
              className="hidden h-2 w-2 shrink-0 rounded-full bg-[#C43670] md:inline-block"
            />
            <span className="truncate">
              <span>Pose: </span>
              <span className="font-extrabold">{poseTitle}</span>
            </span>
            <ArrowLeftRight
              className="h-3.5 w-3.5 shrink-0 text-[#C43670]"
              aria-hidden="true"
            />
          </button>

          {typeof onExitBooth === 'function' ? (
            <button
              type="button"
              data-exit-booth-trigger="true"
              disabled={controlsLocked}
              aria-label="Exit Photo Booth to Library"
              onClick={onExitBooth}
              className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-full border border-[#C43670]/60 bg-[#FBF4EB]/95 px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5] sm:px-3 ${PRESS_FX}`}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>Exit</span>
            </button>
          ) : null}
        </div>

        {/* Pose / Duo Hint Strip in flex flow right below top bar — never overlaps photo, dock, or HUD */}
        {isSpinning ? (
          <div className="flex justify-center">
            <span
              data-roulette-spinning="true"
              role="status"
              className="inline-flex min-h-7 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-0.5 text-xs font-extrabold text-[#6B1B3D]"
            >
              <Sparkles
                className="meme-shuffle-sparkle h-3.5 w-3.5 text-[#C43670]"
                aria-hidden="true"
              />
              <span>Shuffling…</span>
            </span>
          </div>
        ) : showDuoHints || showPoseTip ? (
          <div className="flex justify-center">
            <p
              data-pose-tip="true"
              className="min-h-7 max-w-full rounded-full border border-[#C43670]/45 bg-[#FBF4EB]/92 px-3 py-0.5 text-center text-xs leading-snug font-semibold text-[#6B1B3D] line-clamp-2"
            >
              {showDuoHints ? (
                <>
                  <span>{meme.p1Hint}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#C43670]">
                    ·
                  </span>
                  <span>{meme.p2Hint}</span>
                </>
              ) : (
                <>
                  {playersMode === 'duo' && meme.players === 'both' && meme.source === 'system' && 'Both players: '}
                  {meme.poseTip}
                </>
              )}
            </p>
          </div>
        ) : null}
      </div>

      {/* Unobstructed Reference Image — Uncropped object-contain on neutral matte #1E1E20 */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pt-1 pb-2.5 sm:px-6 md:pb-28">
        {isDeckLoading && !meme ? (
          <div
            role="status"
            data-deck-loading="true"
            className="flex max-w-xs flex-col items-center gap-2 rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB] px-5 py-4 text-center"
          >
            <Sparkles className="h-5 w-5 text-[#C43670]" aria-hidden="true" />
            <p className="text-sm font-extrabold text-[#6B1B3D]">
              Loading {deckScopeLabel}{' '}
              {deckScope === 'builtin' || deckScope === 'custom' ? 'poses' : 'photos'}…
            </p>
            <p className="text-xs font-semibold text-[#6B1B3D]">
              Fetching your saved pose deck.
            </p>
          </div>
        ) : isImageBroken ? (
          <div
            role="alert"
            data-reference-image-error="true"
            className="flex max-w-xs flex-col items-center gap-2.5 rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB] p-5 text-center"
          >
            <ImageOff className="h-7 w-7 text-[#C43670]" aria-hidden="true" />
            <p className="text-sm font-extrabold text-[#6B1B3D]">
              Couldn&apos;t load preview for {poseTitle}
            </p>
            <p className="text-xs font-semibold text-[#6B1B3D]">
              Check your connection, pick another pose, or switch to Built-in.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={controlsLocked}
                onClick={(event) => onOpenDeck?.(event.currentTarget)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#C43670] px-3.5 py-1.5 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
              >
                <span>Choose Pose</span>
              </button>
              {typeof onUseBuiltinDeck === 'function' ? (
                <button
                  type="button"
                  disabled={controlsLocked}
                  onClick={onUseBuiltinDeck}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                >
                  <span>Use Built-in</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : meme?.imageUrl && !isDeckEmpty ? (
          <div
            data-meme-shuffle-stage={shuffleStageState}
            className="relative flex h-full w-full items-center justify-center"
          >
            {/* Primary accessible image stays first in DOM order */}
            <img
              key={isSpinning ? `shuffle-active-${shuffleStep}` : 'reference-active'}
              src={meme.imageUrl}
              alt={`Reference meme: ${meme.title}`}
              crossOrigin={meme.requiresCors ? 'anonymous' : undefined}
              onError={() => {
                if (!isSpinning) {
                  setFailedImageUrl(meme.imageUrl);
                }
              }}
              data-reference-meme-image="true"
              data-shuffle-card={isSpinning ? 'active' : undefined}
              style={isSpinning ? { '--shuffle-beat-ms': `${beatMs}ms` } : undefined}
              className={`relative z-20 max-h-full max-w-full rounded-[14px] object-contain ${
                isSpinning
                  ? `ring-[3px] ring-[#F3CC97] ${
                      isEvenStep ? 'meme-shuffle-card-in-right' : 'meme-shuffle-card-in-left'
                    }`
                  : isShuffleSettling
                    ? 'meme-shuffle-card-settle ring-[3px] ring-[#F3CC97]/80'
                    : ''
              }`}
            />

            {isSpinning && shuffleMix?.previous?.imageUrl ? (
              <div
                key={`shuffle-out-${shuffleStep}`}
                aria-hidden="true"
                style={{ '--shuffle-beat-ms': `${beatMs}ms` }}
                className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center ${
                  isEvenStep ? 'meme-shuffle-card-out-left' : 'meme-shuffle-card-out-right'
                }`}
              >
                <img
                  src={shuffleMix.previous.imageUrl}
                  alt=""
                  aria-hidden="true"
                  data-shuffle-card="outgoing"
                  crossOrigin={shuffleMix.previous.requiresCors ? 'anonymous' : undefined}
                  className="max-h-[92%] max-w-[92%] rounded-[14px] border-2 border-[#C43670]/75 bg-[#2A2628] object-contain"
                />
              </div>
            ) : null}

            {isSpinning && shuffleMix?.underlay?.imageUrl ? (
              <div
                aria-hidden="true"
                data-shuffle-fan={isEvenStep ? 'left' : 'right'}
                className="meme-shuffle-card-underlay pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
              >
                <img
                  src={shuffleMix.underlay.imageUrl}
                  alt=""
                  aria-hidden="true"
                  data-shuffle-card="underlay"
                  crossOrigin={shuffleMix.underlay.requiresCors ? 'anonymous' : undefined}
                  className="max-h-[86%] max-w-[86%] rounded-[14px] border-2 border-[#FBD9E5]/45 bg-[#2A2628] object-contain"
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex max-w-xs flex-col items-center gap-2.5 rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB] p-5 text-center">
            <StationeryEmptySparkle />
            <p className="text-sm font-extrabold text-[#6B1B3D]">
              No {deckScope === 'builtin' || deckScope === 'custom' ? 'poses' : 'photos'} in{' '}
              {deckScopeLabel} yet
            </p>
            <p className="text-xs leading-relaxed font-semibold text-[#6B1B3D]">
              {deckScope === 'album'
                ? 'Pick another album, or switch to Built-in.'
                : 'Add your own photos, or switch to Built-in.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {deckScope !== 'album' && typeof onOpenUploadTab === 'function' ? (
                <button
                  type="button"
                  onClick={(event) => onOpenUploadTab(event)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#C43670] px-3.5 py-1.5 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] ${PRESS_FX}`}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Photos</span>
                </button>
              ) : null}
              {typeof onUseBuiltinDeck === 'function' ? (
                <button
                  type="button"
                  onClick={onUseBuiltinDeck}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBD9E5] ${PRESS_FX}`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>Use Built-in</span>
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
