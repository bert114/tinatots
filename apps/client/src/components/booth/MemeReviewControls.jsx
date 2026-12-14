import { MEME_CHALLENGE_FRAME_THEMES } from '@photostudio/shared';
import { Check, Columns2, Grid2x2, ImageOff, Palette, RotateCcw, Rows3, Tag } from 'lucide-react';
import { useState } from 'react';
import {
  getAvailableLayoutsForShotCount,
  MEME_FRAME_THEME_CONFIGS,
  MEME_LAYOUT_LABELS,
} from '../../lib/meme-compositor';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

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
  playersMode = 'solo',
  layout = 'side_by_side',
  onLayoutChange,
  frameTheme = 'blush_stationery',
  onFrameThemeChange,
  showCaptions = true,
  onShowCaptionsChange,
  onRetakeShot,
  disabled = false,
}) {
  const [brokenThumbs, setBrokenThumbs] = useState(() => new Set());
  const shotCount = shots.length || 1;
  const availableLayouts = getAvailableLayoutsForShotCount(shotCount);
  const photoTag = playersMode === 'duo' ? 'US' : 'ME';
  const artifactNoun = shotCount > 1 ? 'strip' : 'photo';

  return (
    <div data-meme-review-controls="true" className="space-y-4">
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase">
          Layout
        </h3>
        <div role="group" aria-label="Output layout" className="flex flex-wrap items-center gap-2">
          {availableLayouts.map((layoutId) => {
            const active = layout === layoutId;
            return (
              <button
                key={layoutId}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => onLayoutChange?.(layoutId)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                }`}
              >
                <LayoutIcon layout={layoutId} />
                <span>{MEME_LAYOUT_LABELS[layoutId] || layoutId}</span>
                {active ? (
                  <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 border-t-2 border-[#C43670]/25 pt-3">
        <h3 className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase">
          <Palette className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
          <span>Frame</span>
        </h3>
        <div role="group" aria-label="Booth frame theme" className="flex flex-wrap items-center gap-2">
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
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                  active
                    ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: cfg.canvasBg, borderColor: cfg.border }}
                  className="inline-block h-3.5 w-3.5 rounded-full border-2"
                />
                <span>{cfg.label}</span>
                {active ? (
                  <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={showCaptions}
            onClick={() => onShowCaptionsChange?.(!showCaptions)}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 px-3 py-1.5 text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
              showCaptions
                ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
            }`}
          >
            <Tag className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>{showCaptions ? 'Badges & Captions: On' : 'Badges & Captions: Off'}</span>
            {showCaptions ? (
              <Check className="h-3.5 w-3.5 shrink-0 stroke-[3] text-[#C43670]" aria-hidden="true" />
            ) : null}
          </button>
          <p className="text-xs font-semibold text-[#6B1B3D]">
            Shows MEME/{photoTag} tags and pose captions on your {artifactNoun}.
          </p>
        </div>
      </div>

      {shotCount > 1 && typeof onRetakeShot === 'function' ? (
        <div className="space-y-2 border-t-2 border-[#C43670]/25 pt-3">
          <h3 className="text-xs font-extrabold tracking-wide text-[#6B1B3D] uppercase">
            Retake a shot
          </h3>
          <div className="grid grid-cols-1 gap-2">
            {shots.map((shot, idx) => {
              const memeThumb = shot.meme?.thumbnailUrl || shot.meme?.imageUrl || null;
              const isBroken = Boolean(memeThumb && brokenThumbs.has(memeThumb));
              return (
                <button
                  key={`${shot.meme?.id ?? 'shot'}-${idx}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => onRetakeShot(idx)}
                  className={`inline-flex min-h-11 min-w-0 items-center gap-2.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-2.5 py-2 text-left text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB] ${PRESS_FX}`}
                >
                  {memeThumb && !isBroken ? (
                    <img
                      src={memeThumb}
                      alt=""
                      aria-hidden="true"
                      crossOrigin={shot.meme?.requiresCors ? 'anonymous' : undefined}
                      onError={() =>
                        setBrokenThumbs((prev) => {
                          const next = new Set(prev);
                          next.add(memeThumb);
                          return next;
                        })
                      }
                      className="h-10 w-10 shrink-0 rounded-[12px] border-2 border-[#9B5672] bg-[#1E1E20] object-contain"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#9B5672] bg-[#FBD9E5] text-[#6B1B3D]"
                    >
                      <ImageOff className="h-4 w-4" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-extrabold tabular-nums">
                      Retake #{idx + 1}
                    </span>
                    {shot.meme?.title ? (
                      <span className="block truncate text-xs leading-snug font-semibold text-[#6B1B3D]">
                        {shot.meme.title}
                      </span>
                    ) : null}
                  </span>
                  <RotateCcw className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
