import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { AlertTriangle, HardDrive, RotateCw } from 'lucide-react';
import { formatBytes } from '../../lib/format';

// Calm-to-urgent progression (DESIGN.md §5): Sunset → Cherry Blossom → Tickle Me Pink → Raspberry Rose.
const GAUGE_SEGMENTS = ['bg-[#F3CC97]', 'bg-[#F9C6D8]', 'bg-[#F283AF]', 'bg-[#C43670]'];

export function QuotaBadge({ user, isLoading, isError, onRetry }) {
  if (isError && !user) {
    return (
      <div
        role="status"
        className="flex min-w-0 max-w-[172px] items-center gap-1.5 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-2 py-1 text-xs font-bold text-[#6B1B3D] sm:max-w-none sm:gap-2 sm:px-3 sm:py-1.5"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
        <span className="min-w-0 truncate" title="Unable to sync storage">
          Unable to sync storage
        </span>
        {onRetry ? (
          <button
            type="button"
            aria-label="Retry storage sync"
            title="Retry storage sync"
            onClick={onRetry}
            className="bs-press bs-focus inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBD9E5]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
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

  const containerTone = isCritical
    ? 'bg-[#F9C6D8]'
    : isWarning
      ? 'bg-[#F3CC97]'
      : 'bg-[#FBD9E5]';

  return (
    <div
      className={`flex min-w-0 max-w-[168px] items-center gap-1.5 rounded-[16px] border-[2.5px] border-[#C43670] px-2 py-1 text-xs text-[#6B1B3D] sm:max-w-none sm:gap-2.5 sm:px-3 sm:py-1.5 ${containerTone}`}
    >
      <span
        aria-hidden="true"
        className={`h-7 w-7 shrink-0 items-center justify-center rounded-[10px] border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] ${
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
          <span className="min-w-0 truncate font-bold tabular-nums text-[#6B1B3D]">
            {isLoading && !user
              ? 'Syncing…'
              : `${formatBytes(usedBytes)} / ${formatBytes(quotaBytes)}`}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Storage quota"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="flex h-3.5 w-full min-w-[64px] gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] p-0.5"
        >
          {GAUGE_SEGMENTS.map((tone, index) => {
            const segmentFill = Math.max(0, Math.min(100, (percent - index * 25) * 4));
            return (
              <span key={tone} className="bs-quota-bar h-full flex-1">
                <span
                  className={`bs-quota-fill ${tone}`}
                  style={{ width: `${segmentFill}%` }}
                />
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
                className="bs-focus shrink-0 text-xs font-extrabold underline text-[#6B1B3D]"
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
