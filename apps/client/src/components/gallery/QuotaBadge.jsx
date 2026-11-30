import { DEFAULT_QUOTA_BYTES } from '@photostudio/shared';
import { AlertTriangle, HardDrive } from 'lucide-react';
import { formatBytes } from '../../lib/format';

// DESIGN.md §5/§8 4-segment swatch capsule gauge: Sunset → Blush → Tickle Me Pink → Raspberry Rose.
const GAUGE_SEGMENTS = ['bg-[#F3CC97]', 'bg-[#FBD9E5]', 'bg-[#F283AF]', 'bg-[#C43670]'];

export function QuotaBadge({ user, isLoading, isError }) {
  if (isError && !user) {
    return (
      <div
        role="status"
        className="flex min-w-0 items-center gap-2 rounded-2xl border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-1.5 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:px-3 sm:py-2"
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
    ? 'bg-[#FBC2D6]'
    : isWarning
      ? 'bg-[#F3CC97]'
      : 'bg-[#FBF4EB]';

  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-2xl border-2 border-[#C43670] px-2.5 py-1.5 text-xs text-[#6B1B3D] shadow-[0_2px_0_#C43670] sm:gap-3 sm:px-3 sm:py-2 ${containerTone}`}
    >
      <HardDrive className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
      <div className="min-w-0 space-y-1 sm:min-w-[150px]">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <span className="hidden font-extrabold text-[#C43670] sm:inline">
            {isCritical ? 'Storage full' : isWarning ? 'Storage high' : 'Storage'}
          </span>
          <span className="truncate font-bold tabular-nums">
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
          className="flex h-3 w-full min-w-[80px] gap-0.5 rounded-full border-[1.5px] border-[#C43670] bg-[#FBF4EB] p-0.5"
        >
          {GAUGE_SEGMENTS.map((tone, index) => {
            const segmentFill = Math.max(0, Math.min(100, (percent - index * 25) * 4));
            return (
              <span key={tone} className="relative h-full flex-1 overflow-hidden rounded-full">
                <span
                  className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 motion-reduce:transition-none ${tone}`}
                  style={{ width: `${segmentFill}%` }}
                />
              </span>
            );
          })}
        </div>
        {isError ? (
          <p role="status" className="truncate text-xs font-bold text-[#6B1B3D]">
            Unable to sync storage
          </p>
        ) : null}
      </div>
    </div>
  );
}
