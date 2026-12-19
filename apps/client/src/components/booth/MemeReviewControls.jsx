import { MEME_CHALLENGE_FRAME_THEMES } from '@photostudio/shared';
import { Check, Columns2, Grid2x2, ImageOff, RotateCcw, Rows3 } from 'lucide-react';
import { useState } from 'react';
import {
  getAvailableLayoutsForShotCount,
  MEME_FRAME_THEME_CONFIGS,
  MEME_LAYOUT_LABELS,
} from '../../lib/meme-compositor';

const PRESS_FX =
  'transition-[transform,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[1px] motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

function LayoutIcon({ layout }) {
  if (layout === 'vertical_strip') {
    return <Rows3 className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />;
  }
  if (layout === 'grid_2x2') {
    return <Grid2x2 className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />;
  }
  return <Columns2 className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />;
}

/**
 * Dedicated per-shot retake selector kept independent of styling tabs so users can inspect
 * their own captured thumbnails and reshoot individual strip frames anytime during Review.
 */
export function MemeRetakeShotsPanel({
  shots = [],
  onRetakeShot,
  disabled = false,
  showShortcutHints = true,
}) {
  const [brokenThumbs, setBrokenThumbs] = useState(() => new Set());
  if (!Array.isArray(shots) || shots.length <= 1 || typeof onRetakeShot !== 'function') {
    return null;
  }

  return (
    <div data-meme-retake-shots="true" className="grid grid-cols-1 gap-0.5">
      {shots.map((shot, idx) => {
        const capturedThumb = shot.capturedThumbUrl || null;
        const fallbackThumb = shot.meme?.thumbnailUrl || shot.meme?.imageUrl || null;
        const thumbSrc = capturedThumb || fallbackThumb;
        const isCapturedThumb = Boolean(capturedThumb && !brokenThumbs.has(capturedThumb));
        const activeSrc = isCapturedThumb
          ? capturedThumb
          : fallbackThumb && !brokenThumbs.has(fallbackThumb)
            ? fallbackThumb
            : null;
        const needsCors = !isCapturedThumb && Boolean(shot.meme?.requiresCors);

        return (
          <button
            key={`${shot.meme?.id ?? 'shot'}-${idx}`}
            type="button"
            disabled={disabled}
            data-retake-shot-btn={idx + 1}
            data-shot-thumb-kind={isCapturedThumb ? 'captured' : activeSrc ? 'reference' : 'none'}
            onClick={() => onRetakeShot(idx)}
            className={`inline-flex min-h-11 min-w-0 items-center gap-2.5 rounded-[12px] border border-transparent bg-transparent px-1.5 py-1 text-left text-xs font-semibold text-[#6B1B3D] hover:border-[#C43670]/25 hover:bg-[#FBF4EB]/75 disabled:hover:border-transparent disabled:hover:bg-transparent ${PRESS_FX}`}
          >
            {activeSrc ? (
              <img
                src={activeSrc}
                alt=""
                aria-hidden="true"
                crossOrigin={needsCors ? 'anonymous' : undefined}
                onError={() =>
                  setBrokenThumbs((prev) => {
                    const next = new Set(prev);
                    next.add(thumbSrc);
                    return next;
                  })
                }
                className="h-9 w-9 shrink-0 rounded-[10px] border border-[#9B5672]/25 bg-[#1E1E20] object-contain"
              />
            ) : (
              <span
                aria-hidden="true"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#9B5672]/25 bg-[#FBD9E5]/60 text-[#6B1B3D]"
              >
                <ImageOff className="h-4 w-4" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold tabular-nums text-[#6B1B3D]">
                Retake #{idx + 1}
              </span>
              {shot.meme?.title ? (
                <span className="block truncate text-xs leading-snug font-normal text-[#9B5672]">
                  {shot.meme.title}
                </span>
              ) : null}
            </span>
            {showShortcutHints && idx < 4 ? (
              <kbd
                aria-hidden="true"
                className="hidden shrink-0 rounded-md border border-[#9B5672]/25 bg-[#FBD9E5]/45 px-1.5 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-[#6B1B3D] [@media(hover:hover)_and_(pointer:fine)]:inline-flex"
              >
                {idx + 1}
              </kbd>
            ) : null}
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#9B5672]" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export function MemeReviewControls({
  shots = [],
  playersMode = 'solo',
  layout = 'side_by_side',
  onLayoutChange,
  frameTheme = 'blush_stationery',
  onFrameThemeChange,
  showCaptions = true,
  onShowCaptionsChange,
  disabled = false,
}) {
  const shotCount = shots.length || 1;
  const availableLayouts = getAvailableLayoutsForShotCount(shotCount);
  const photoTag = playersMode === 'duo' ? 'US' : 'ME';
  const artifactNoun = shotCount > 1 ? 'strip' : 'photo';

  return (
    <div data-meme-review-controls="true" className="space-y-2.5">
      <div className="space-y-1">
        <h3 className="text-xs font-semibold text-[#9B5672]">
          Layout
        </h3>
        <div
          role="group"
          aria-label="Output layout"
          className={`grid gap-1 rounded-[12px] bg-[#FBD9E5]/35 p-1 ${
            availableLayouts.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          {availableLayouts.map((layoutId) => {
            const active = layout === layoutId;
            return (
              <button
                key={layoutId}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => onLayoutChange?.(layoutId)}
                className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-xs text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'border border-[#C43670]/50 bg-[#FBF4EB] font-bold'
                    : 'border border-transparent bg-transparent font-medium hover:bg-[#FBF4EB]/60 disabled:hover:bg-transparent'
                }`}
              >
                <LayoutIcon layout={layoutId} />
                <span className="truncate">{MEME_LAYOUT_LABELS[layoutId] || layoutId}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1">
        <h3 className="text-xs font-semibold text-[#9B5672]">
          Frame
        </h3>
        <div
          role="group"
          aria-label="Booth frame theme"
          className="grid grid-cols-3 gap-1.5"
        >
          {MEME_CHALLENGE_FRAME_THEMES.map((themeId) => {
            const cfg = MEME_FRAME_THEME_CONFIGS[themeId];
            if (!cfg) {
              return null;
            }
            const active = frameTheme === themeId;
            return (
              <button
                key={themeId}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => onFrameThemeChange?.(themeId)}
                className={`inline-flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-[12px] px-2 py-1.5 text-center text-xs text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'border-[1.5px] border-[#C43670] bg-[#FBF4EB] font-bold shadow-[0_2px_0_rgba(196,54,112,0.22)]'
                    : 'border border-transparent bg-[#FBF4EB]/55 font-medium hover:bg-[#FBF4EB] disabled:hover:bg-[#FBF4EB]/55'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: cfg.canvasBg, borderColor: cfg.border }}
                  className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border-[1.5px]"
                />
                <span className="w-full truncate leading-tight">{cfg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <button
          type="button"
          role="switch"
          data-captions-switch="true"
          disabled={disabled}
          aria-checked={showCaptions}
          aria-label="Badges & Captions"
          onClick={() => onShowCaptionsChange?.(!showCaptions)}
          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] px-1 py-1.5 text-left text-[#6B1B3D] hover:bg-[#FBD9E5]/35 disabled:hover:bg-transparent ${PRESS_FX}`}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <span className="block text-xs font-semibold text-[#6B1B3D]">
              Badges &amp; Captions
            </span>
            <span className="block text-[11px] leading-snug font-normal text-[#9B5672]">
              Shows MEME/{photoTag} tags and pose captions on your {artifactNoun}.
            </span>
          </div>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 motion-reduce:transition-none ${
              showCaptions ? 'bg-[#C43670]' : 'bg-[#9B5672]/30'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-[#FBF4EB] transition-transform duration-150 motion-reduce:transition-none ${
                showCaptions ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
}

/** Compact Back/Cancel + Done bar for committing or reverting optional Meme Review edits. */
export function MemeReviewPanelActions({ onCancel, onDone, disabled = false }) {
  return (
    <div
      data-review-panel-actions="true"
      className="flex items-center justify-end gap-2 border-t border-[#C43670]/15 bg-[#FBF4EB]/65 px-3.5 py-2"
    >
      <button
        type="button"
        disabled={disabled}
        onClick={onCancel}
        className={`inline-flex min-h-11 items-center justify-center rounded-[14px] border border-[#C43670]/45 bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_rgba(196,54,112,0.2)] hover:border-[#C43670] hover:bg-[#FBD9E5]/55 ${PRESS_FX}`}
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onDone}
        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#C43670] px-4 py-1.5 text-xs font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`}
      >
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Done</span>
      </button>
    </div>
  );
}
