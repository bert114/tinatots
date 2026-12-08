import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { AlertTriangle, HardDrive } from 'lucide-react';
import { formatBytes } from '../../lib/format';

// design_direction.md §4.5 SegmentedMeter progression: Raspberry Rose → Tickle Me Pink → Blush → Sunset.
const GAUGE_SEGMENTS = ['bg-[#C43670]', 'bg-[#F283AF]', 'bg-[#FBD9E5]', 'bg-[#F3CC97]'];

export function QuotaBadge({ user, isLoading, isError }) {
  if (isError && !user) {
    return (
      <div
        role="status"
        className="flex min-w-0 items-center gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-2.5 py-1.5 text-xs font-bold text-[#9B2656] sm:px-3 sm:py-2"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
        <span className="truncate">Unable to sync storage</span>
      </div>
    );
  }

  const usedBytes = user?.storageUsedBytes ?? 0;
  const quotaBytes = user?.storageQuotaBytes ?? DEFAULT_QUOTA_BYTES;
  const percent = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;

  const isCritical = percent >= 95;
  const isWarning = !isCritical && percent >= 80;

  const containerTone = isCritical
    ? 'bg-[#F9C6D8]'
    : isWarning
      ? 'bg-[#F3CC97]'
      : 'bg-[#FBD9E5]';

  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-[16px] border-[2.5px] border-[#C43670] px-2.5 py-1.5 text-xs text-[#9B2656] sm:gap-2.5 sm:px-3 sm:py-2 ${containerTone}`}
    >
      <span
        aria-hidden="true"
        className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-[10px] border-2 border-[#C43670] bg-[#FBF4EB] sm:inline-flex"
      >
        <HardDrive className="h-3.5 w-3.5 text-[#C43670]" />
      </span>
      <div className="min-w-0 space-y-1 sm:min-w-[152px]">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <span className="hidden font-extrabold text-[#9B2656] sm:inline">
            {isCritical ? 'Storage full' : isWarning ? 'Storage high' : 'Storage'}
          </span>
          <span className="truncate font-bold tabular-nums text-[#9B2656]">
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
          className="flex h-3.5 w-full min-w-[76px] gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] p-0.5"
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
          <p role="status" className="truncate text-xs font-bold text-[#9B2656]">
            Unable to sync storage
          </p>
        ) : null}
      </div>
    </div>
  );
}
