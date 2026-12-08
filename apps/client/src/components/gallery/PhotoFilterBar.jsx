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
      className="space-y-3 rounded-[22px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] p-3.5 text-[#9B2656]"
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <label htmlFor={searchId} className="sr-only">
            Search photos
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C43670]"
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

        <div>
          <label htmlFor={formatId} className="sr-only">
            Filter by format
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

        <div>
          <label htmlFor={sizeId} className="sr-only">
            Filter by file size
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

        <div>
          <label htmlFor={orientationId} className="sr-only">
            Filter by orientation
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

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2">
          <label htmlFor={dateModeId} className="text-xs font-bold text-[#9B2656]">
            Date by
          </label>
          <select
            id={dateModeId}
            aria-label="Date filter mode"
            value={filters.dateMode}
            onChange={(event) => updateField('dateMode', event.target.value)}
            className="bs-input px-3 py-2 text-base sm:text-xs"
          >
            <option value="uploaded">Upload date</option>
            <option value="captured">Capture date</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor={fromId} className="text-xs font-bold text-[#9B2656]">
            From
          </label>
          <input
            id={fromId}
            type="date"
            aria-label="From date"
            value={filters.from}
            onChange={(event) => updateField('from', event.target.value)}
            className="bs-input px-3 py-2 text-base tabular-nums sm:text-xs"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor={toId} className="text-xs font-bold text-[#9B2656]">
            To
          </label>
          <input
            id={toId}
            type="date"
            aria-label="To date"
            value={filters.to}
            onChange={(event) => updateField('to', event.target.value)}
            className="bs-input px-3 py-2 text-base tabular-nums sm:text-xs"
          />
        </div>

        {isFiltered ? (
          <button
            type="button"
            onClick={onClear}
            className="bs-press bs-focus ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-2 text-xs font-bold text-[#9B2656] hover:bg-[#E5B678]"
          >
            <X className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
            <span>Clear Filters</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
