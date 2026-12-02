import { MEME_CHALLENGE_FRAME_THEMES } from '@photostudio/shared';
import { Columns2, Grid2x2, Palette, RotateCcw, Rows3, Tag } from 'lucide-react';
import {
  getAvailableLayoutsForShotCount,
  MEME_FRAME_THEME_CONFIGS,
  MEME_LAYOUT_LABELS,
} from '../../lib/meme-compositor';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

function LayoutIcon({ layout }) {
  if (layout === 'vertical_strip') {
    return <Rows3 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />;
  }
  if (layout === 'grid_2x2') {
    return <Grid2x2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />;
  }
  return <Columns2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />;
}

export function MemeReviewControls({
  shots = [],
  layout = 'side_by_side',
  onLayoutChange,
  frameTheme = 'blush_stationery',
  onFrameThemeChange,
  showCaptions = true,
  onShowCaptionsChange,
  onRetakeShot,
  disabled = false,
}) {
  const shotCount = shots.length || 1;
  const availableLayouts = getAvailableLayoutsForShotCount(shotCount);

  return (
    <div
      data-meme-review-controls="true"
      className="space-y-2.5 border-b-2 border-[#C43670]/25 pb-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Output layout" className="flex flex-wrap items-center gap-1.5">
          {availableLayouts.map((layoutId) => {
            const active = layout === layoutId;
            return (
              <button
                key={layoutId}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => onLayoutChange?.(layoutId)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                }`}
              >
                <LayoutIcon layout={layoutId} />
                <span>{MEME_LAYOUT_LABELS[layoutId] || layoutId}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={disabled}
          aria-pressed={showCaptions}
          onClick={() => onShowCaptionsChange?.(!showCaptions)}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border-2 border-[#C43670] px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
            showCaptions
              ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
              : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
          }`}
        >
          <Tag className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
          <span>{showCaptions ? 'Labels: On' : 'Labels: Off'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t-2 border-[#C43670]/20 pt-2">
        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#6B1B3D]">
          <Palette className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
          <span>Frame</span>
        </span>
        <div role="group" aria-label="Booth frame theme" className="flex flex-wrap items-center gap-1.5">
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
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[#C43670] px-3 py-1 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: cfg.canvasBg, borderColor: cfg.border }}
                  className="inline-block h-3.5 w-3.5 rounded-full border-2"
                />
                <span>{cfg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {shotCount > 1 && typeof onRetakeShot === 'function' ? (
        <div className="space-y-1.5 border-t-2 border-[#C43670]/20 pt-2">
          <span className="block text-xs font-extrabold text-[#6B1B3D]">Re-shoot a frame:</span>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {shots.map((shot, idx) => {
              const memeThumb = shot.meme?.thumbnailUrl || shot.meme?.imageUrl || null;
              return (
                <button
                  key={`${shot.meme?.id ?? 'shot'}-${idx}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => onRetakeShot(idx)}
                  className={`inline-flex min-h-11 min-w-0 items-center gap-2 rounded-[16px] border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-1.5 text-left text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB] ${PRESS_FX}`}
                >
                  {memeThumb ? (
                    <img
                      src={memeThumb}
                      alt=""
                      aria-hidden="true"
                      crossOrigin={shot.meme?.requiresCors ? 'anonymous' : undefined}
                      className="h-8 w-8 shrink-0 rounded-[14px] border border-[#C43670]/40 bg-[#1E1E20] object-cover"
                    />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block font-extrabold tabular-nums">Retake #{idx + 1}</span>
                    {shot.meme?.title ? (
                      <span className="block truncate font-semibold text-[#6B1B3D]">
                        {shot.meme.title}
                      </span>
                    ) : null}
                  </span>
                  <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
