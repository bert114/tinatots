import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { AlertTriangle, HardDrive } from 'lucide-react';
import { formatBytes } from '../../lib/format';

export function QuotaBadge({ user, isLoading, isError }) {
  if (isError && !user) {
    return (
      <div
        role="status"
        className="flex min-w-0 items-center gap-2 rounded-xl border border-amber-800/70 bg-amber-950/35 px-2.5 py-1.5 text-xs text-amber-200 sm:px-3 sm:py-2"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
        <span className="truncate font-medium">Unable to sync storage</span>
      </div>
    );
  }

  const usedBytes = user?.storageUsedBytes ?? 0;
  const quotaBytes = user?.storageQuotaBytes ?? DEFAULT_QUOTA_BYTES;
  const percent = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;

  const isCritical = percent >= 95;
  const isWarning = !isCritical && percent >= 80;

  const containerTone = isCritical
    ? 'border-rose-800/70 bg-rose-950/30 text-rose-100'
    : isWarning
      ? 'border-amber-800/70 bg-amber-950/25 text-amber-100'
      : 'border-zinc-800 bg-zinc-900/80 text-zinc-300';

  const iconTone = isCritical
    ? 'text-rose-400'
    : isWarning
      ? 'text-amber-400'
      : 'text-sky-400';

  const barTone = isCritical
    ? 'bg-rose-500'
    : isWarning
      ? 'bg-amber-400'
      : 'bg-sky-500';

  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs sm:gap-3 sm:px-3 sm:py-2 ${containerTone}`}
    >
      <HardDrive className={`h-4 w-4 shrink-0 ${iconTone}`} aria-hidden="true" />
      <div className="min-w-0 space-y-1 sm:min-w-[140px]">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <span className="hidden font-medium text-zinc-100 sm:inline">
            {isCritical ? 'Storage full' : isWarning ? 'Storage high' : 'Storage'}
          </span>
          <span className="truncate tabular-nums text-zinc-300 sm:text-zinc-300">
            {isLoading && !user
              ? 'Syncing...'
              : `${formatBytes(usedBytes)} / ${formatBytes(quotaBytes)}`}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Storage quota"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 w-full min-w-[72px] overflow-hidden rounded-full bg-zinc-800"
        >
          <div
            className={`h-full rounded-full transition-[width] ${barTone}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        {isError ? (
          <p role="status" className="truncate text-xs text-amber-300">
            Unable to sync storage
          </p>
        ) : null}
      </div>
    </div>
  );
}
