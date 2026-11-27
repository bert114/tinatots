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
      className="space-y-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-3.5"
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <label htmlFor={searchId} className="sr-only">
            Search photos
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            id={searchId}
            type="search"
            aria-label="Search photos"
            value={filters.q}
            placeholder="Search filename, caption, or tag..."
            onChange={(event) => updateField('q', event.target.value)}
            className="min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pr-3 pl-9 text-base text-zinc-100 placeholder:text-zinc-400 focus:border-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:text-xs"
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
            className="min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-base text-zinc-100 focus:border-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:text-xs"
          >
            <option value="">All Formats</option>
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
            className="min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-base text-zinc-100 focus:border-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:text-xs"
          >
            <option value="">All Sizes</option>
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
            className="min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-base text-zinc-100 focus:border-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:text-xs"
          >
            <option value="">All Orientations</option>
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
            <option value="square">Square</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2">
          <label htmlFor={dateModeId} className="text-xs font-medium text-zinc-400">
            Date By
          </label>
          <select
            id={dateModeId}
            aria-label="Date filter mode"
            value={filters.dateMode}
            onChange={(event) => updateField('dateMode', event.target.value)}
            className="min-h-11 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:text-xs"
          >
            <option value="uploaded">Upload Date</option>
            <option value="captured">Capture Date</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor={fromId} className="text-xs font-medium text-zinc-400">
            From
          </label>
          <input
            id={fromId}
            type="date"
            aria-label="From date"
            value={filters.from}
            onChange={(event) => updateField('from', event.target.value)}
            className="min-h-11 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:text-xs"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor={toId} className="text-xs font-medium text-zinc-400">
            To
          </label>
          <input
            id={toId}
            type="date"
            aria-label="To date"
            value={filters.to}
            onChange={(event) => updateField('to', event.target.value)}
            className="min-h-11 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-zinc-100 focus:border-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:text-xs"
          />
        </div>

        {isFiltered ? (
          <button
            type="button"
            onClick={onClear}
            className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Filters</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
