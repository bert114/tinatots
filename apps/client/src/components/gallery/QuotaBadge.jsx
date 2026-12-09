import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { AlertTriangle, HardDrive, RotateCw } from 'lucide-react';
import { formatBytes } from '../../lib/format';
import { FoxMascot } from '../landing/StorybookIllustrations';

// Calm-to-urgent progression (DESIGN.md §5): Sunset -> Cherry Blossom -> Tickle Me Pink -> Raspberry Rose.
const GAUGE_SEGMENTS = ['bg-[#F3CC97]', 'bg-[#F9C6D8]', 'bg-[#F283AF]', 'bg-[#C43670]'];

export function QuotaBadge({ user, isLoading, isError, onRetry, variant = 'inline' }) {
  const isDeck = variant === 'deck';

  if (isError && !user) {
    return (
      <div
        role="status"
        className={
          isDeck
            ? 'bs-meter-card flex-row items-center justify-between gap-2.5 bg-[#F3CC97] text-xs font-bold text-[#6B1B3D]'
            : 'flex min-w-0 max-w-[196px] items-center gap-1.5 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-2.5 py-1 text-xs font-bold text-[#6B1B3D] sm:max-w-none sm:gap-2 sm:px-3 sm:py-1.5'
        }
      >
        <div className="flex min-w-0 items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
          <span className="min-w-0 truncate" title="Unable to sync storage">
            Unable to sync storage
          </span>
        </div>
        {onRetry ? (
          <button
            type="button"
            aria-label="Retry storage sync"
            title="Retry storage sync"
            onClick={onRetry}
            className="bs-press bs-focus inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBD9E5]"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    );
  }

  const usedBytes = user?.storageUsedBytes ?? 0;
  const quotaBytes = user?.storageQuotaBytes ?? DEFAULT_QUOTA_BYTES;
  const percent = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;

  const isCritical = percent >= 95;
  const isWarning = !isCritical && percent >= 80;
  const statusLabel = isCritical ? 'Storage full' : isWarning ? 'Storage high' : 'Storage';
  const usageLabel =
    isLoading && !user ? 'Syncing…' : `${formatBytes(usedBytes)} / ${formatBytes(quotaBytes)}`;

  if (isDeck) {
    const waveTone = isCritical ? 'critical' : isWarning ? 'warning' : 'calm';
    return (
      <section aria-label="Storage vault meter" className="bs-meter-card" data-tone={waveTone}>
        <span className="bs-meter-card-wave" aria-hidden="true" />
        <FoxMascot className="bs-meter-fox hidden md:block" />

        <div className="flex items-center justify-between gap-2 text-xs text-[#6B1B3D]">
          <div className="flex min-w-0 items-center gap-1.5">
            {isCritical || isWarning ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            )}
            <span className="bs-font-display truncate text-sm font-semibold text-[#6B1B3D]">
              {statusLabel}
            </span>
          </div>
          <span className="shrink-0 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-2 py-0.5 text-xs font-bold tabular-nums text-[#6B1B3D]">
            {isLoading && !user ? '…' : `${percent}%`}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Storage quota"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${usageLabel} (${percent}%)`}
          className="bs-vmeter-track"
        >
          {GAUGE_SEGMENTS.map((tone, index) => {
            const segmentFill = Math.max(0, Math.min(100, (percent - index * 25) * 4));
            const isFilled = segmentFill > 0;
            const isPartial = segmentFill > 0 && segmentFill < 100;
            return (
              <span
                key={tone}
                className="bs-vbar-slot"
                data-filled={isFilled ? 'true' : 'false'}
              >
                {isFilled ? (
                  <span
                    className={`bs-vbar-fill ${tone}`}
                    data-partial={isPartial ? 'true' : 'false'}
                    style={{ height: `${Math.max(18, segmentFill)}%` }}
                  />
                ) : null}
              </span>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="min-w-0 truncate font-bold tabular-nums text-[#6B1B3D]">
            {usageLabel}
          </span>
          {isError ? (
            <div className="flex items-center gap-1.5">
              <p role="status" className="min-w-0 truncate text-xs font-bold text-[#6B1B3D]">
                Unable to sync storage
              </p>
              {onRetry ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="bs-press bs-focus inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97]"
                >
                  Retry
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  const containerTone = isCritical
    ? 'bg-[#F9C6D8]'
    : isWarning
      ? 'bg-[#F3CC97]'
      : 'bg-[#FBD9E5]';

  return (
    <div
      className={`flex min-w-0 max-w-[180px] items-center gap-1.5 rounded-[16px] border-[2.5px] border-[#C43670] px-2 py-1 text-xs text-[#6B1B3D] sm:max-w-none sm:gap-2.5 sm:px-3 sm:py-1.5 ${containerTone}`}
    >
      <span
        aria-hidden="true"
        className={`h-7 w-7 shrink-0 items-center justify-center rounded-[10px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] ${
          isCritical || isWarning ? 'inline-flex' : 'hidden sm:inline-flex'
        }`}
      >
        {isCritical || isWarning ? (
          <AlertTriangle className="h-3.5 w-3.5" />
        ) : (
          <HardDrive className="h-3.5 w-3.5" />
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-1 sm:min-w-[152px]">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <span className="sr-only font-extrabold text-[#6B1B3D] sm:not-sr-only">
            {statusLabel}
          </span>
          <span className="font-bold tabular-nums sm:hidden" aria-hidden="true">
            {isLoading && !user ? 'Syncing…' : `${percent}% used`}
          </span>
          <span className="sr-only font-bold tabular-nums text-berry sm:not-sr-only">
            {usageLabel}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Storage quota"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${usageLabel} (${percent}%)`}
          className="flex h-3.5 w-full min-w-[64px] gap-1 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] p-0.5"
        >
          {GAUGE_SEGMENTS.map((tone, index) => {
            const segmentFill = Math.max(0, Math.min(100, (percent - index * 25) * 4));
            const isFilled = segmentFill > 0;
            const isPartial = segmentFill > 0 && segmentFill < 100;
            return (
              <span
                key={tone}
                className="bs-quota-bar h-full flex-1"
                data-filled={isFilled ? 'true' : 'false'}
              >
                {isFilled ? (
                  <span
                    className={`bs-quota-fill ${tone}`}
                    data-partial={isPartial ? 'true' : 'false'}
                    style={{ width: `${Math.max(18, segmentFill)}%` }}
                  />
                ) : null}
              </span>
            );
          })}
        </div>
        {isError ? (
          <div className="flex items-center gap-1.5">
            <p role="status" className="min-w-0 truncate text-xs font-bold text-[#6B1B3D]">
              Unable to sync storage
            </p>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="bs-press bs-focus inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97]"
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
