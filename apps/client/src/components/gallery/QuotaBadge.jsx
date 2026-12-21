import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { AlertTriangle, HardDrive, RotateCw } from 'lucide-react';
import { formatBytes } from '../../lib/format';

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
            ? 'bs-meter-card flex-row items-center justify-between gap-2.5 text-xs font-bold text-[#6B1B3D]'
            : 'flex min-w-0 max-w-[196px] items-center gap-1.5 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-2.5 py-1 text-xs font-bold text-[#6B1B3D] sm:max-w-none sm:gap-2 sm:px-3 sm:py-1.5'
        }
        data-tone={isDeck ? 'error' : undefined}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
            <span className="min-w-0 truncate" title="Unable to sync storage">
              Unable to sync storage
            </span>
          </div>
          {isDeck ? (
            <div className="bs-hmeter-track" data-error="true" aria-hidden="true" />
          ) : null}
        </div>
        {onRetry ? (
          <button
            type="button"
            aria-label="Retry storage sync"
            title="Retry storage sync"
            onClick={onRetry}
            className="bs-press bs-focus inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            {isDeck ? <span>Retry</span> : null}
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
    const meterTone = isCritical ? 'critical' : isWarning ? 'warning' : 'calm';
    return (
      <section aria-label="Storage vault meter" className="bs-meter-card" data-tone={meterTone}>
        <div className="flex items-center justify-between gap-2 text-xs text-[#6B1B3D]">
          <div className="flex min-w-0 items-center gap-1.5">
            {isCritical || isWarning ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#C43670]" aria-hidden="true" />
            )}
            <span className="shrink-0 font-extrabold text-[#6B1B3D]">{statusLabel}</span>
            <span aria-hidden="true" className="shrink-0 text-[#C43670]">
              ·
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-[#6B1B3D]">
              {usageLabel}
            </span>
          </div>
          <span
            className={`bs-meter-percent shrink-0 rounded-full border-[1.5px] border-[#C43670] px-1.5 py-0.5 text-[11px] font-extrabold leading-none tabular-nums ${
              isCritical ? 'bg-[#C43670] text-[#FBF4EB]' : 'bg-[#FBF4EB] text-[#6B1B3D]'
            }`}
          >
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
          className="bs-hmeter-track"
        >
          {GAUGE_SEGMENTS.map((tone, index) => {
            const segmentFill = Math.max(0, Math.min(100, (percent - index * 25) * 4));
            const isFilled = segmentFill > 0;
            const fillTone = isCritical ? 'bg-[#6B1B3D]' : tone;
            return (
              <span
                key={tone}
                className="bs-hmeter-slot"
                data-filled={isFilled ? 'true' : 'false'}
              >
                {isFilled ? (
                  <span
                    className={`bs-hmeter-fill ${fillTone}`}
                    data-warning={isWarning ? 'true' : 'false'}
                    style={{ width: `${Math.max(18, segmentFill)}%` }}
                  />
                ) : null}
              </span>
            );
          })}
        </div>

        {isError ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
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
      </section>
    );
  }

  const containerTone = isCritical
    ? 'bg-[#F9C6D8]'
    : isWarning
      ? 'bg-[#F3CC97]'
      : 'bg-[#FBF4EB]';

  return (
    <div
      className={`flex min-w-0 max-w-[180px] items-center gap-1.5 rounded-[14px] border-[2.5px] border-[#C43670] px-2 py-1 text-xs text-[#6B1B3D] sm:max-w-none sm:gap-2.5 sm:px-3 sm:py-1 ${containerTone}`}
    >
      <span
        aria-hidden="true"
        className={`h-6 w-6 shrink-0 items-center justify-center rounded-[8px] border-2 border-[#C43670] bg-[#FBD9E5] text-[#6B1B3D] ${
          isCritical || isWarning ? 'inline-flex' : 'hidden sm:inline-flex'
        }`}
      >
        {isCritical || isWarning ? (
          <AlertTriangle className="h-3.5 w-3.5" />
        ) : (
          <HardDrive className="h-3.5 w-3.5" />
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-1 sm:min-w-[148px]">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <span className="sr-only font-extrabold text-[#6B1B3D] sm:not-sr-only">
            {statusLabel}
          </span>
          <span className="font-bold tabular-nums sm:hidden" aria-hidden="true">
            {isLoading && !user ? 'Syncing…' : `${percent}% used`}
          </span>
          <span className="sr-only font-bold tabular-nums text-[#6B1B3D] sm:not-sr-only">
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
          className="grid h-2.5 w-full min-w-[64px] grid-cols-4 gap-0.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] p-[1.5px]"
        >
          {GAUGE_SEGMENTS.map((tone, index) => {
            const segmentFill = Math.max(0, Math.min(100, (percent - index * 25) * 4));
            const isFilled = segmentFill > 0;
            const fillTone = isCritical ? 'bg-[#6B1B3D]' : tone;
            return (
              <span key={tone} className="bs-quota-bar h-full">
                {isFilled ? (
                  <span
                    className={`bs-quota-fill ${fillTone}`}
                    style={{ width: `${Math.max(16, segmentFill)}%` }}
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
