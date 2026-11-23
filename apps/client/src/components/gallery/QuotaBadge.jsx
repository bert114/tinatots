import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { HardDrive } from 'lucide-react';
import { formatBytes } from '../../lib/format';

export function QuotaBadge({ user, isLoading, isError }) {
  const usedBytes = user?.storageUsedBytes ?? 0;
  const quotaBytes = user?.storageQuotaBytes ?? DEFAULT_QUOTA_BYTES;
  const percent = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2 text-xs text-zinc-300">
      <HardDrive className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
      <div className="min-w-[140px] space-y-1">
        <div className="flex items-center justify-between gap-3">
          <span className="font-medium text-zinc-200">Storage</span>
          <span className="tabular-nums text-zinc-400">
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
          className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800"
        >
          <div
            className="h-full rounded-full bg-sky-500 transition-[width]"
            style={{ width: `${percent}%` }}
          />
        </div>
        {isError ? (
          <p className="text-[11px] text-amber-400">Quota sync unavailable offline</p>
        ) : null}
      </div>
    </div>
  );
}
