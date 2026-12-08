import { Search, X } from 'lucide-react';
import { useId } from 'react';
import { hasActivePhotoFilters } from '../../lib/format';

export function PhotoFilterBar({ filters, onChange, onClear }) {
  const searchId = useId();
  const formatId = useId();
  const sizeId = useId();
  const orientationId = useId();
  const dateModeId = useId();
  const fromId = useId();
  const toId = useId();

  const isFiltered = hasActivePhotoFilters(filters);

  function updateField(key, value) {
    onChange?.({
      ...filters,
      [key]: value,
    });
  }

  return (
    <div
      role="search"
      aria-label="Filter gallery photos"
      className="space-y-3 rounded-[22px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] p-3.5 text-[#6B1B3D]"
    >
      {/* Tier 1: Keyword search + file attributes */}
      <div className="space-y-2.5">
        <div className="relative">
          <label htmlFor={searchId} className="sr-only">
            Search photos
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B1B3D]"
            aria-hidden="true"
          />
          <input
            id={searchId}
            type="search"
            aria-label="Search photos"
            value={filters.q}
            placeholder="Search filename, caption, or tag..."
            onChange={(event) => updateField('q', event.target.value)}
            className="bs-input w-full py-2 pr-3 pl-10 text-base sm:text-xs"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor={formatId} className="block text-xs font-bold text-[#6B1B3D]">
              format
            </label>
            <select
              id={formatId}
              aria-label="Filter by format"
              value={filters.format}
              onChange={(event) => updateField('format', event.target.value)}
              className="bs-input w-full px-3 py-2 text-base sm:text-xs"
            >
              <option value="">All formats</option>
              <option value="jpeg">JPEG</option>
              <option value="png">PNG</option>
              <option value="webp">WebP</option>
              <option value="heic">HEIC / HEIF</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={sizeId} className="block text-xs font-bold text-[#6B1B3D]">
              size
            </label>
            <select
              id={sizeId}
              aria-label="Filter by file size"
              value={filters.sizeBucket}
              onChange={(event) => updateField('sizeBucket', event.target.value)}
              className="bs-input w-full px-3 py-2 text-base sm:text-xs"
            >
              <option value="">All sizes</option>
              <option value="lt_100kb">&lt; 100 KB</option>
              <option value="100kb_1mb">100 KB – 1 MB</option>
              <option value="gt_1mb">&gt; 1 MB</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={orientationId} className="block text-xs font-bold text-[#6B1B3D]">
              orientation
            </label>
            <select
              id={orientationId}
              aria-label="Filter by orientation"
              value={filters.orientation}
              onChange={(event) => updateField('orientation', event.target.value)}
              className="bs-input w-full px-3 py-2 text-base sm:text-xs"
            >
              <option value="">All orientations</option>
              <option value="landscape">Landscape</option>
              <option value="portrait">Portrait</option>
              <option value="square">Square</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tier 2: Date range band */}
      <div className="space-y-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-end">
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor={dateModeId} className="shrink-0 text-xs font-bold text-[#6B1B3D]">
              date by
            </label>
            <select
              id={dateModeId}
              aria-label="Date filter mode"
              value={filters.dateMode}
              onChange={(event) => updateField('dateMode', event.target.value)}
              className="bs-input w-full min-w-0 px-3 py-2 text-base sm:w-auto sm:text-xs"
            >
              <option value="uploaded">Upload date</option>
              <option value="captured">Capture date</option>
            </select>
          </div>

          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor={fromId} className="shrink-0 text-xs font-bold text-[#6B1B3D]">
              from
            </label>
            <input
              id={fromId}
              type="date"
              aria-label="From date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(event) => updateField('from', event.target.value)}
              className="bs-input w-full min-w-0 px-3 py-2 text-base tabular-nums sm:w-auto sm:text-xs"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor={toId} className="shrink-0 text-xs font-bold text-[#6B1B3D]">
              to
            </label>
            <input
              id={toId}
              type="date"
              aria-label="To date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(event) => updateField('to', event.target.value)}
              className="bs-input w-full min-w-0 px-3 py-2 text-base tabular-nums sm:w-auto sm:text-xs"
            />
          </div>

          {isFiltered ? (
            <button
              type="button"
              onClick={onClear}
              className="bs-press-pill bs-focus inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-2 text-xs font-bold text-[#6B1B3D] hover:bg-[#E5B678] sm:ml-auto"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          ) : null}
        </div>

        {filters.dateMode === 'captured' && !filters.from && !filters.to ? (
          <p className="text-xs font-semibold text-[#9B2656]">
            Pick a From or To date to filter by capture date.
          </p>
        ) : null}
      </div>
    </div>
  );
}
