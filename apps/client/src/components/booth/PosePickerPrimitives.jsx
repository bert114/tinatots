import { Check, ChevronLeft, ChevronRight, Heart, ImageOff, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  PICKER_FOCUS_RING,
  PICKER_INSET_FOCUS_RING,
  PICKER_PRESS_FX,
  POSE_SOURCE_HELP_COPY,
} from '../../lib/pose-picker-config';

export function StationeryEmptyAccent({ className = 'mx-auto mb-1' }) {
  return (
    <svg
      width="48"
      height="38"
      viewBox="0 0 48 38"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="4"
        y="7"
        width="38"
        height="26"
        rx="9"
        fill="#FBF4EB"
        stroke="#C43670"
        strokeWidth="2"
      />
      <circle cx="17" cy="19" r="4" fill="#F3CC97" stroke="#C43670" strokeWidth="1.8" />
      <path
        d="M11 29L19 21L26 26L31 22L37 29"
        stroke="#6B1B3D"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M41 3L42.3 7L46 8.3L42.3 9.6L41 13.5L39.7 9.6L36 8.3L39.7 7L41 3Z"
        fill="#F3CC97"
        stroke="#C43670"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PosePickerTabHelp({ sourceId, dataAttr = 'picker' }) {
  const copy = POSE_SOURCE_HELP_COPY[sourceId] || POSE_SOURCE_HELP_COPY.builtin;
  const dataProps =
    dataAttr === 'setup'
      ? { 'data-setup-tab-help': 'true' }
      : { 'data-picker-tab-help': 'true' };

  return (
    <p
      {...dataProps}
      data-my-mix-hint="true"
      className="flex items-start gap-1.5 text-xs leading-snug font-semibold text-[#6B1B3D]"
    >
      <Heart
        className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-[#C43670]/15 text-[#C43670]"
        aria-hidden="true"
      />
      <span>{copy}</span>
    </p>
  );
}

export function PosePickerCollectionSelect({
  id,
  packs = [],
  selectedPackId,
  disabled = false,
  onChange,
  fullWidth = false,
}) {
  if (!Array.isArray(packs) || packs.length < 2) {
    return null;
  }

  return (
    <div
      className={`flex min-w-0 max-w-full items-center gap-2 text-xs font-extrabold text-[#6B1B3D] ${
        fullWidth ? 'w-full' : 'flex-1 sm:flex-none'
      }`}
    >
      <label htmlFor={id} className="shrink-0">
        Collection
      </label>
      <select
        id={id}
        data-picker-collection-select="true"
        disabled={disabled}
        value={selectedPackId}
        onChange={(event) => onChange?.(event.target.value)}
        className={`min-h-11 min-w-0 max-w-full flex-1 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-base font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:text-xs ${
          fullWidth ? '' : 'sm:flex-none'
        } ${PICKER_FOCUS_RING}`}
      >
        {packs.map((pack) => (
          <option key={pack.id} value={pack.id}>
            {pack.label}
          </option>
        ))}
        <option value="all">All collections</option>
      </select>
    </div>
  );
}

export function PosePickerPagination({
  safePage,
  totalPages,
  onPageChange,
  variant = 'picker',
}) {
  if (totalPages <= 1) {
    return null;
  }

  const navDataProps =
    variant === 'setup'
      ? { 'data-setup-pagination': 'true', 'data-picker-pagination': 'true' }
      : { 'data-picker-pagination': 'true' };

  return (
    <nav
      aria-label="Pose list pagination"
      {...navDataProps}
      className="flex items-center justify-between gap-2 pt-1"
    >
      <button
        type="button"
        disabled={safePage <= 1}
        aria-label="Previous page"
        onClick={() => onPageChange(Math.max(1, safePage - 1))}
        className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] disabled:shadow-none ${PICKER_PRESS_FX}`}
      >
        <ChevronLeft className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
        <span>Previous</span>
      </button>

      <span
        data-setup-page-indicator={variant === 'setup' ? 'true' : undefined}
        data-picker-page-indicator="true"
        className="text-xs font-extrabold tabular-nums text-[#6B1B3D]"
      >
        Page {safePage} of {totalPages}
      </span>

      <button
        type="button"
        disabled={safePage >= totalPages}
        aria-label="Next page"
        onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
        className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] disabled:shadow-none ${PICKER_PRESS_FX}`}
      >
        <span>Next</span>
        <ChevronRight className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
      </button>
    </nav>
  );
}

export function PosePickerTile({
  item,
  thumbUrl,
  metaLabel,
  isSelected = false,
  slotNumber = null,
  showSlotNumber = false,
  isInMix = false,
  disabled = false,
  ariaLabel,
  crossOrigin,
  lazy = false,
  tileTestId,
  mixToggleTestId,
  onSelect,
  onToggleMix,
  onRemove,
}) {
  const [isBroken, setIsBroken] = useState(false);
  const resolvedSrc = thumbUrl || item?.thumbnailUrl || item?.imageUrl || '';
  const hasHeart = typeof onToggleMix === 'function';
  const caption = item.packId === 'main_lab' ? item.caption : null;

  return (
    <div
      data-meme-tile="true"
      data-pose-tile="true"
      className={`group relative flex flex-col rounded-[14px] border-2 text-left text-[#6B1B3D] transition-colors ${
        isSelected
          ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
          : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]/60'
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        data-setup-pic-tile={tileTestId}
        data-shot-number={slotNumber ?? undefined}
        aria-pressed={isSelected}
        aria-label={ariaLabel || item.title}
        aria-description={caption || undefined}
        onClick={() => onSelect?.(item)}
        className={`flex min-h-11 w-full flex-col rounded-[12px] text-left disabled:cursor-not-allowed disabled:opacity-55 ${PICKER_INSET_FOCUS_RING}`}
      >
        <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-t-[12px] bg-[#1E1E20]">
          {resolvedSrc && !isBroken ? (
            <img
              src={resolvedSrc}
              alt=""
              aria-hidden="true"
              loading={lazy ? 'lazy' : undefined}
              crossOrigin={crossOrigin}
              onError={() => setIsBroken(true)}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="flex flex-col items-center gap-1 px-2 text-center text-xs font-bold text-[#FBF4EB]">
              <ImageOff className="h-5 w-5 text-[#F3CC97]" aria-hidden="true" />
              <span>Preview unavailable</span>
            </span>
          )}
          {isSelected ? (
            <span
              data-shot-badge={slotNumber ?? undefined}
              data-pose-selected-badge="true"
              aria-hidden="true"
              className="absolute top-2 left-2 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-[#FBF4EB] bg-[#C43670] px-1.5 text-xs leading-none font-extrabold tabular-nums text-[#FBF4EB]"
            >
              {showSlotNumber && slotNumber !== null ? (
                slotNumber
              ) : (
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              )}
            </span>
          ) : (
            <span
              data-pose-unselected-badge="true"
              aria-hidden="true"
              className="absolute top-2 left-2 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#C43670]"
            >
              <Plus className="h-3.5 w-3.5" />
            </span>
          )}
        </span>
        <span
          className={`block w-full min-w-0 py-2 pl-2.5 ${hasHeart ? 'pr-12' : 'pr-2.5'}`}
        >
          <span className={`block text-xs font-extrabold text-[#6B1B3D] ${caption ? 'break-words' : 'truncate'}`}>
            {item.title}
          </span>
          {caption ? (
            <span className="block text-xs leading-snug text-[#6B1B3D]">{caption}</span>
          ) : metaLabel ? (
            <span
              className={`block truncate text-xs font-semibold ${
                isSelected ? 'text-[#6B1B3D]' : 'text-[#9B5672] group-hover:text-[#6B1B3D]'
              }`}
            >
              {metaLabel}
            </span>
          ) : null}
        </span>
      </button>

      {typeof onRemove === 'function' ? (
        <button
          type="button"
          disabled={disabled}
          aria-label={`Remove ${item.title}`}
          onClick={() => onRemove(item.id)}
          className={`absolute top-1.5 right-1.5 z-10 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBC2D6] ${PICKER_PRESS_FX}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}

      {hasHeart ? (
        <button
          type="button"
          disabled={disabled}
          data-setup-mix-toggle={mixToggleTestId}
          aria-pressed={isInMix}
          aria-label={`${isInMix ? 'Remove' : 'Add'} ${item.title} ${
            isInMix ? 'from' : 'to'
          } My Mix`}
          title={isInMix ? 'Remove from My Mix' : 'Save to My Mix'}
          onClick={() => onToggleMix(item)}
          className={`absolute right-0.5 bottom-0.5 z-10 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[12px] text-[#6B1B3D] transition-colors active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-55 motion-reduce:transition-none motion-reduce:active:translate-y-0 ${PICKER_INSET_FOCUS_RING} ${
            isInMix
              ? isSelected
                ? 'bg-[#FBF4EB]'
                : 'bg-[#F3CC97]'
              : 'hover:bg-[#FBD9E5]'
          }`}
        >
          <Heart
            className={`h-4 w-4 text-[#C43670] ${isInMix ? 'fill-[#C43670]' : ''}`}
            aria-hidden="true"
          />
        </button>
      ) : null}
    </div>
  );
}
