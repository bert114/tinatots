import {
  BOOTH_FILTER_PRESETS,
  COMPRESS_OUTPUT_FORMATS,
  DEFAULT_EDITOR_ADJUSTMENTS,
  EDITOR_ASPECT_PRESETS,
  EDITOR_EMOJI_CATALOG,
  TARGET_KB_PRESETS,
} from '@photostudio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  FlipHorizontal,
  FlipVertical,
  Gauge,
  Layers,
  Lock,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Sliders,
  Trash2,
  Unlock,
  Undo2,
  X,
} from 'lucide-react';
import { useId, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { buildCssFilterString } from '../../lib/booth-filters';
import { formatBytes } from '../../lib/format';
import { compressToTargetKb, computeResizedDimensions } from '../../lib/target-kb';

const EMOJI_CATEGORIES = ['All', 'Smileys', 'Hearts', 'Celebration', 'Objects', 'Symbols'];

function buildCompositeCssFilter(adjustments) {
  const presetFilter = buildCssFilterString(
    adjustments.filterPreset,
    adjustments.filterIntensity
  );
  const parts = [];
  if (presetFilter !== 'none') {
    parts.push(presetFilter);
  }
  const brightnessPct = Math.max(20, 100 + adjustments.brightness + adjustments.exposure * 0.6);
  const contrastPct = Math.max(20, 100 + adjustments.contrast);
  const saturatePct = Math.max(0, 100 + adjustments.saturation);

  if (brightnessPct !== 100) {
    parts.push(`brightness(${brightnessPct.toFixed(0)}%)`);
  }
  if (contrastPct !== 100) {
    parts.push(`contrast(${contrastPct.toFixed(0)}%)`);
  }
  if (saturatePct !== 100) {
    parts.push(`saturate(${saturatePct.toFixed(0)}%)`);
  }
  if (adjustments.warmth > 0) {
    parts.push(`sepia(${(adjustments.warmth * 0.4).toFixed(0)}%)`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function createLayerId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function StudioWorkspace({ photo, initialProject, onClose, onPhotoUpdated }) {
  const api = useApiClient();
  const queryClient = useQueryClient();

  const textInputId = useId();
  const textColorId = useId();
  const emojiSearchId = useId();
  const overlayUrlId = useId();
  const aspectPresetId = useId();
  const resizeWidthId = useId();
  const resizeHeightId = useId();
  const resizePctId = useId();
  const lockAspectId = useId();
  const targetKbId = useId();
  const outputFormatId = useId();

  const initialSnapshot = {
    adjustments: {
      ...DEFAULT_EDITOR_ADJUSTMENTS,
      ...(initialProject?.adjustments ?? {}),
    },
    layers: initialProject?.layers ?? [],
  };

  const [history, setHistory] = useState([initialSnapshot]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [activeTab, setActiveTab] = useState('adjust');
  const [showOriginal, setShowOriginal] = useState(false);

  const [textDraft, setTextDraft] = useState('');
  const [textColor, setTextColor] = useState('#ffffff');
  const [overlayUrl, setOverlayUrl] = useState('');
  const [emojiSearch, setEmojiSearch] = useState('');
  const [emojiCategory, setEmojiCategory] = useState('All');

  const sourceW = Math.max(16, Number(photo.width) || 1280);
  const sourceH = Math.max(16, Number(photo.height) || 720);
  const [resizeWidth, setResizeWidth] = useState(sourceW);
  const [resizeHeight, setResizeHeight] = useState(sourceH);
  const [scalePercent, setScalePercent] = useState(100);
  const [lockAspect, setLockAspect] = useState(true);
  const [targetKb, setTargetKb] = useState(100);
  const [outputFormat, setOutputFormat] = useState('image/webp');
  const [compressionPreview, setCompressionPreview] = useState(null);
  const [versionNotice, setVersionNotice] = useState('');

  const current = history[historyIndex] ?? initialSnapshot;

  function commitSnapshot(nextAdjustments, nextLayers) {
    const nextEntry = {
      adjustments: nextAdjustments,
      layers: nextLayers,
    };
    const truncated = history.slice(0, historyIndex + 1);
    setHistory([...truncated, nextEntry]);
    setHistoryIndex(truncated.length);
  }

  function updateAdjustment(key, value) {
    commitSnapshot({ ...current.adjustments, [key]: value }, current.layers);
  }

  function addLayer(layer) {
    commitSnapshot(current.adjustments, [...current.layers, layer]);
  }

  function moveLayer(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= current.layers.length) {
      return;
    }
    const next = [...current.layers];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    commitSnapshot(current.adjustments, next);
  }

  function duplicateLayer(layer) {
    addLayer({
      ...layer,
      id: createLayerId(layer.type),
      x: Math.min(90, (layer.x ?? 50) + 6),
      y: Math.min(90, (layer.y ?? 50) + 6),
      locked: false,
    });
  }

  function toggleLayerLock(layerId) {
    commitSnapshot(
      current.adjustments,
      current.layers.map((l) => (l.id === layerId ? { ...l, locked: !l.locked } : l))
    );
  }

  function removeLayer(layerId) {
    commitSnapshot(
      current.adjustments,
      current.layers.filter((l) => l.id !== layerId)
    );
  }

  const saveMutation = useMutation({
    mutationFn: (payload) => api.photos.saveEditor(photo.id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['photo-editor', photo.id] });
    },
  });

  const saveVersionMutation = useMutation({
    mutationFn: (payload) => api.photos.saveVersion(photo.id, payload),
    onSuccess: async (data, variables) => {
      if (data?.user) {
        queryClient.setQueriesData({ queryKey: ['auth', 'me'] }, data.user);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['photo-editor', photo.id] }),
      ]);
      if (variables.mode === 'copy') {
        setVersionNotice(`Saved copy "${data.photo.filename}"`);
      } else if (variables.mode === 'revert') {
        setVersionNotice('Reverted to original photo');
        onPhotoUpdated?.(data.photo);
      } else {
        setVersionNotice('Saved edited version (original preserved for Revert)');
        onPhotoUpdated?.(data.photo);
      }
    },
  });

  async function handleRunCompressionPreview() {
    const result = await compressToTargetKb({
      sourceBytes: photo.sizeBytes,
      targetWidth: resizeWidth,
      targetHeight: resizeHeight,
      targetKb,
      format: outputFormat,
      autoScale: true,
    });
    setCompressionPreview(result);
  }

  const activeAdjustments = showOriginal ? DEFAULT_EDITOR_ADJUSTMENTS : current.adjustments;
  const activeLayers = showOriginal ? [] : current.layers;
  const imageSrc = photo.viewUrl ?? photo.thumbnailUrl;

  const filteredEmojis = EDITOR_EMOJI_CATALOG.filter((item) => {
    const matchesCategory = emojiCategory === 'All' || item.category === emojiCategory;
    const query = emojiSearch.trim().toLowerCase();
    const matchesSearch = !query || item.name.toLowerCase().includes(query) || item.emoji === query;
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Studio Editor — {photo.filename}</h2>
          <p className="text-[11px] text-zinc-400">
            Non-destructive edits saved separately from your original image
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={historyIndex === 0}
            onClick={() => setHistoryIndex((prev) => Math.max(0, prev - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            disabled={historyIndex >= history.length - 1}
            onClick={() => setHistoryIndex((prev) => Math.min(history.length - 1, prev + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Redo</span>
          </button>
          <button
            type="button"
            aria-pressed={showOriginal}
            onClick={() => setShowOriginal((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              showOriginal
                ? 'border-amber-500/70 bg-amber-950/60 text-amber-200'
                : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showOriginal ? 'Viewing Original' : 'Before / After'}</span>
          </button>
          <button
            type="button"
            onClick={() => commitSnapshot(DEFAULT_EDITOR_ADJUSTMENTS, [])}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset All</span>
          </button>
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() =>
              saveMutation.mutate({
                adjustments: current.adjustments,
                layers: current.layers,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-sky-400 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{saveMutation.isPending ? 'Saving...' : 'Save Project'}</span>
          </button>
          <button
            type="button"
            aria-label="Close Studio Editor"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {saveMutation.isSuccess ? (
        <div
          role="status"
          className="border-b border-emerald-900/60 bg-emerald-950/40 px-4 py-2 text-xs text-emerald-200"
        >
          Project saved non-destructively
        </div>
      ) : saveMutation.error ? (
        <div
          role="alert"
          className="border-b border-rose-900/60 bg-rose-950/40 px-4 py-2 text-xs text-rose-200"
        >
          {saveMutation.error.message || 'Unable to save Studio Editor project'}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <div className="relative flex min-h-[280px] flex-1 items-center justify-center overflow-hidden bg-zinc-950 p-6">
          <div
            aria-label="Studio Editor canvas"
            data-aspect={activeAdjustments.aspectPreset}
            className="relative flex max-h-[65vh] max-w-full items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-black"
          >
            {imageSrc ? (
              <img
                src={imageSrc}
                alt={photo.filename}
                crossOrigin="anonymous"
                style={{
                  filter: buildCompositeCssFilter(activeAdjustments),
                  transform: `rotate(${activeAdjustments.rotation + activeAdjustments.fineAngle}deg) scaleX(${
                    activeAdjustments.flipH ? -1 : 1
                  }) scaleY(${activeAdjustments.flipV ? -1 : 1})`,
                }}
                className="max-h-[60vh] w-auto object-contain transition-transform duration-150"
              />
            ) : null}

            {activeAdjustments.vignette > 0 ? (
              <div
                aria-hidden="true"
                style={{
                  boxShadow: `inset 0 0 ${Math.round(activeAdjustments.vignette * 1.4)}px rgba(0,0,0,0.85)`,
                }}
                className="pointer-events-none absolute inset-0"
              />
            ) : null}

            {activeLayers.map((layer) => (
              <div
                key={layer.id}
                style={{
                  left: `${layer.x}%`,
                  top: `${layer.y}%`,
                  opacity: layer.opacity,
                  transform: `translate(-50%, -50%) scale(${layer.scale}) rotate(${layer.rotation}deg)`,
                }}
                className="pointer-events-none absolute select-none"
              >
                {layer.type === 'text' ? (
                  <span style={{ color: layer.color }} className="text-lg font-bold drop-shadow">
                    {layer.text}
                  </span>
                ) : layer.type === 'emoji' ? (
                  <span className="text-3xl">{layer.emoji}</span>
                ) : layer.type === 'shape' ? (
                  <div
                    style={{
                      borderColor: layer.color,
                      borderRadius:
                        layer.shapeType === 'circle' ? '9999px' : `${layer.cornerRadius}px`,
                    }}
                    className="h-16 w-16 border-2 bg-white/10"
                  />
                ) : layer.type === 'photo' && layer.overlayUrl ? (
                  <img
                    src={layer.overlayUrl}
                    alt="Overlay layer"
                    crossOrigin="anonymous"
                    style={{ borderRadius: `${layer.cornerRadius}px` }}
                    className="h-20 w-20 object-cover shadow-lg"
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <aside className="flex w-full shrink-0 flex-col border-t border-zinc-800 bg-zinc-900/40 lg:w-96 lg:border-t-0 lg:border-l">
          <div className="grid grid-cols-3 border-b border-zinc-800 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('adjust')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-medium ${
                activeTab === 'adjust' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Adjust &amp; Transform</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('layers')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-medium ${
                activeTab === 'layers' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Layers &amp; Emojis ({current.layers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-medium ${
                activeTab === 'export' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resize &amp; Target-KB</span>
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {activeTab === 'export' ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="block text-[11px] font-semibold tracking-wide text-zinc-300 uppercase">
                    Pixel Resize
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {EDITOR_ASPECT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          const dims = computeResizedDimensions({
                            sourceWidth: sourceW,
                            sourceHeight: sourceH,
                            preset,
                          });
                          setResizeWidth(dims.width);
                          setResizeHeight(dims.height);
                        }}
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor={resizeWidthId} className="block text-[11px] text-zinc-400">
                        Width (px)
                      </label>
                      <input
                        id={resizeWidthId}
                        aria-label="Resize width"
                        type="number"
                        min={16}
                        max={10000}
                        value={resizeWidth}
                        onChange={(event) => {
                          const dims = computeResizedDimensions({
                            sourceWidth: sourceW,
                            sourceHeight: sourceH,
                            targetWidth: event.target.value,
                            targetHeight: resizeHeight,
                            lockAspect,
                            changedAxis: 'width',
                          });
                          setResizeWidth(dims.width);
                          setResizeHeight(dims.height);
                        }}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={resizeHeightId} className="block text-[11px] text-zinc-400">
                        Height (px)
                      </label>
                      <input
                        id={resizeHeightId}
                        aria-label="Resize height"
                        type="number"
                        min={16}
                        max={10000}
                        value={resizeHeight}
                        onChange={(event) => {
                          const dims = computeResizedDimensions({
                            sourceWidth: sourceW,
                            sourceHeight: sourceH,
                            targetWidth: resizeWidth,
                            targetHeight: event.target.value,
                            lockAspect,
                            changedAxis: 'height',
                          });
                          setResizeWidth(dims.width);
                          setResizeHeight(dims.height);
                        }}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <label htmlFor={resizePctId} className="text-zinc-400">
                        Scale Percentage
                      </label>
                      <span className="tabular-nums text-zinc-300">{scalePercent}%</span>
                    </div>
                    <input
                      id={resizePctId}
                      aria-label="Resize percentage"
                      type="range"
                      min={10}
                      max={200}
                      value={scalePercent}
                      onChange={(event) => {
                        const pct = Number(event.target.value);
                        setScalePercent(pct);
                        const dims = computeResizedDimensions({
                          sourceWidth: sourceW,
                          sourceHeight: sourceH,
                          scalePercent: pct,
                        });
                        setResizeWidth(dims.width);
                        setResizeHeight(dims.height);
                      }}
                      className="w-full accent-sky-400"
                    />
                  </div>

                  <label htmlFor={lockAspectId} className="flex items-center gap-2 text-xs text-zinc-300">
                    <input
                      id={lockAspectId}
                      aria-label="Lock aspect ratio"
                      type="checkbox"
                      checked={lockAspect}
                      onChange={(event) => setLockAspect(event.target.checked)}
                      className="accent-sky-400"
                    />
                    <span>Lock Aspect Ratio</span>
                  </label>
                </div>

                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  <span className="block text-[11px] font-semibold tracking-wide text-zinc-300 uppercase">
                    Target-KB Compressor
                  </span>

                  <div className="flex flex-wrap gap-1.5">
                    {TARGET_KB_PRESETS.map((kb) => (
                      <button
                        key={kb}
                        type="button"
                        onClick={() => setTargetKb(kb)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          Number(targetKb) === kb
                            ? 'border-sky-500 bg-sky-950/60 text-sky-200'
                            : 'border-zinc-700 bg-zinc-950 text-zinc-300'
                        }`}
                      >
                        {kb} KB
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor={targetKbId} className="block text-[11px] text-zinc-400">
                        Target KB
                      </label>
                      <input
                        id={targetKbId}
                        aria-label="Target size (KB)"
                        type="number"
                        min={5}
                        max={20480}
                        value={targetKb}
                        onChange={(event) => setTargetKb(Number(event.target.value))}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={outputFormatId} className="block text-[11px] text-zinc-400">
                        Format
                      </label>
                      <select
                        id={outputFormatId}
                        aria-label="Output format"
                        value={outputFormat}
                        onChange={(event) => setOutputFormat(event.target.value)}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                      >
                        {COMPRESS_OUTPUT_FORMATS.map((fmt) => (
                          <option key={fmt} value={fmt}>
                            {fmt === 'image/jpeg' ? 'JPEG' : 'WebP'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {photo.mimeType === 'image/png' && outputFormat === 'image/jpeg' ? (
                    <p className="rounded-lg border border-amber-900/50 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200">
                      JPEG fills PNG transparency with white. Choose WebP to preserve alpha.
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => void handleRunCompressionPreview()}
                    className="w-full rounded-lg border border-sky-700/70 bg-sky-950/60 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-900/70"
                  >
                    Optimize to Target KB
                  </button>

                  {compressionPreview ? (
                    <div className="space-y-1 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Original</span>
                        <span className="font-medium text-zinc-200">
                          {formatBytes(photo.sizeBytes)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Compressed</span>
                        <span className="font-semibold text-emerald-400">
                          {formatBytes(compressionPreview.sizeBytes)} ({compressionPreview.savingsPercent}% saved)
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Dimensions</span>
                        <span className="text-zinc-300">
                          {compressionPreview.width} × {compressionPreview.height} px
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  {versionNotice ? (
                    <p role="status" className="text-xs text-emerald-400">
                      {versionNotice}
                    </p>
                  ) : null}
                  {saveVersionMutation.error ? (
                    <p role="alert" className="text-xs text-rose-400">
                      {saveVersionMutation.error.message || 'Unable to save photo version'}
                    </p>
                  ) : null}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={saveVersionMutation.isPending}
                      onClick={() =>
                        saveVersionMutation.mutate({
                          mode: 'copy',
                          format: outputFormat,
                          targetKb,
                          width: resizeWidth,
                          height: resizeHeight,
                          adjustments: current.adjustments,
                        })
                      }
                      className="rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-sky-400 disabled:opacity-60"
                    >
                      Save as Copy
                    </button>
                    <button
                      type="button"
                      disabled={saveVersionMutation.isPending}
                      onClick={() =>
                        saveVersionMutation.mutate({
                          mode: 'overwrite',
                          format: outputFormat,
                          targetKb,
                          width: resizeWidth,
                          height: resizeHeight,
                          adjustments: current.adjustments,
                        })
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-800 disabled:opacity-60"
                    >
                      Overwrite Photo
                    </button>
                  </div>

                  {photo.editedBytes > 0 ? (
                    <button
                      type="button"
                      disabled={saveVersionMutation.isPending}
                      onClick={() => saveVersionMutation.mutate({ mode: 'revert' })}
                      className="w-full rounded-lg border border-amber-800/70 bg-amber-950/50 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-900/60 disabled:opacity-60"
                    >
                      Revert to Original
                    </button>
                  ) : null}
                </div>
              </div>
            ) : activeTab === 'adjust' ? (
              <>
                <div className="space-y-2">
                  {[
                    { key: 'brightness', label: 'Brightness', min: -100, max: 100 },
                    { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
                    { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
                    { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
                    { key: 'warmth', label: 'Warmth', min: -100, max: 100 },
                    { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
                    { key: 'fineAngle', label: 'Fine Angle', min: -45, max: 45 },
                  ].map((slider) => (
                    <div key={slider.key} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <label htmlFor={`adj-${slider.key}`} className="text-zinc-300">
                          {slider.label}
                        </label>
                        <span className="tabular-nums text-zinc-400">
                          {current.adjustments[slider.key]}
                        </span>
                      </div>
                      <input
                        id={`adj-${slider.key}`}
                        aria-label={slider.label}
                        type="range"
                        min={slider.min}
                        max={slider.max}
                        value={current.adjustments[slider.key]}
                        onChange={(event) => updateAdjustment(slider.key, Number(event.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateAdjustment('rotation', (current.adjustments.rotation + 90) % 360)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Rotate 90°</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={current.adjustments.flipH}
                      onClick={() => updateAdjustment('flipH', !current.adjustments.flipH)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      <FlipHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Flip H</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={current.adjustments.flipV}
                      onClick={() => updateAdjustment('flipV', !current.adjustments.flipV)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      <FlipVertical className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Flip V</span>
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor={aspectPresetId} className="block text-[11px] text-zinc-400">
                      Aspect Ratio Preset
                    </label>
                    <select
                      id={aspectPresetId}
                      value={current.adjustments.aspectPreset}
                      onChange={(event) => updateAdjustment('aspectPreset', event.target.value)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                      {EDITOR_ASPECT_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[11px] text-zinc-400">Filter Preset</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {BOOTH_FILTER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => updateAdjustment('filterPreset', preset.id)}
                          className={`rounded-lg border px-2 py-1 text-left text-[11px] ${
                            current.adjustments.filterPreset === preset.id
                              ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <label htmlFor={textInputId} className="block text-[11px] font-medium text-zinc-300">
                    Add Text Overlay
                  </label>
                  <div className="flex gap-2">
                    <input
                      id={textInputId}
                      type="text"
                      value={textDraft}
                      placeholder="Enter text..."
                      onChange={(event) => setTextDraft(event.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                    <input
                      id={textColorId}
                      aria-label="Text color"
                      type="color"
                      value={textColor}
                      onChange={(event) => setTextColor(event.target.value)}
                      className="h-8 w-9 rounded border border-zinc-800 bg-zinc-950 p-0.5"
                    />
                    <button
                      type="button"
                      disabled={!textDraft.trim()}
                      onClick={() => {
                        addLayer({
                          id: createLayerId('text'),
                          type: 'text',
                          text: textDraft.trim(),
                          color: textColor,
                          x: 50,
                          y: 50,
                          scale: 1,
                          rotation: 0,
                          opacity: 1,
                          locked: false,
                        });
                        setTextDraft('');
                      }}
                      className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
                    >
                      Add Text
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-zinc-800 pt-3">
                  <span className="block text-[11px] font-medium text-zinc-300">
                    Add Shape / Frame
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {['rectangle', 'circle', 'frame'].map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() =>
                          addLayer({
                            id: createLayerId('shape'),
                            type: 'shape',
                            shapeType: shape,
                            color: '#38bdf8',
                            x: 50,
                            y: 50,
                            scale: 1,
                            rotation: 0,
                            opacity: 1,
                            cornerRadius: shape === 'frame' ? 12 : 0,
                            locked: false,
                          })
                        }
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] capitalize text-zinc-200 hover:bg-zinc-800"
                      >
                        + {shape}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-zinc-800 pt-3">
                  <label htmlFor={overlayUrlId} className="block text-[11px] font-medium text-zinc-300">
                    Add Photo Overlay (PiP URL)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id={overlayUrlId}
                      type="url"
                      value={overlayUrl}
                      placeholder="https://..."
                      onChange={(event) => setOverlayUrl(event.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                    <button
                      type="button"
                      disabled={!overlayUrl.trim()}
                      onClick={() => {
                        addLayer({
                          id: createLayerId('photo'),
                          type: 'photo',
                          overlayUrl: overlayUrl.trim(),
                          x: 70,
                          y: 70,
                          scale: 1,
                          rotation: 0,
                          opacity: 1,
                          cornerRadius: 8,
                          locked: false,
                        });
                        setOverlayUrl('');
                      }}
                      className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
                    >
                      Add Photo
                    </button>
                  </div>
                </div>

                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  <label htmlFor={emojiSearchId} className="block text-[11px] font-medium text-zinc-300">
                    Emoji Picker
                  </label>
                  <input
                    id={emojiSearchId}
                    aria-label="Search emojis"
                    type="search"
                    value={emojiSearch}
                    placeholder="Search emojis (e.g. party, heart)..."
                    onChange={(event) => setEmojiSearch(event.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                  <div className="flex flex-wrap gap-1">
                    {EMOJI_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEmojiCategory(cat)}
                        className={`rounded-md px-2 py-0.5 text-[10px] ${
                          emojiCategory === cat
                            ? 'bg-sky-600 text-white'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {filteredEmojis.map((item) => (
                      <button
                        key={item.emoji}
                        type="button"
                        aria-label={`Add emoji ${item.emoji}`}
                        onClick={() =>
                          addLayer({
                            id: createLayerId('emoji'),
                            type: 'emoji',
                            emoji: item.emoji,
                            x: 50,
                            y: 50,
                            scale: 1,
                            rotation: 0,
                            opacity: 1,
                            locked: false,
                          })
                        }
                        className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-base hover:border-sky-500"
                      >
                        {item.emoji}
                      </button>
                    ))}
                  </div>
                </div>

                {current.layers.length > 0 ? (
                  <div className="space-y-1.5 border-t border-zinc-800 pt-3">
                    <span className="block text-[11px] font-medium text-zinc-300">Layer Stack</span>
                    <ul className="space-y-1.5">
                      {current.layers.map((layer, idx) => (
                        <li
                          key={layer.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate text-zinc-200">
                            {layer.type === 'text'
                              ? `Text: ${layer.text}`
                              : layer.type === 'emoji'
                                ? `Emoji: ${layer.emoji}`
                                : `${layer.type}`}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              aria-label="Bring Forward"
                              disabled={idx === current.layers.length - 1}
                              onClick={() => moveLayer(idx, 1)}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 disabled:opacity-40"
                            >
                              <ArrowUp className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label="Send Backward"
                              disabled={idx === 0}
                              onClick={() => moveLayer(idx, -1)}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 disabled:opacity-40"
                            >
                              <ArrowDown className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label="Duplicate layer"
                              onClick={() => duplicateLayer(layer)}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800"
                            >
                              <Copy className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'}
                              onClick={() => toggleLayerLock(layer.id)}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800"
                            >
                              {layer.locked ? (
                                <Lock className="h-3 w-3 text-amber-400" aria-hidden="true" />
                              ) : (
                                <Unlock className="h-3 w-3" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              aria-label="Delete layer"
                              onClick={() => removeLayer(layer.id)}
                              className="rounded p-1 text-rose-400 hover:bg-zinc-800"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export function StudioEditorModal({ photo, onClose, onPhotoUpdated }) {
  const api = useApiClient();

  const editorQuery = useQuery({
    queryKey: ['photo-editor', photo?.id],
    queryFn: () => api.photos.getEditor(photo.id),
    enabled: Boolean(photo?.id),
    retry: false,
  });

  if (!photo) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Studio Editor: ${photo.filename}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-xs"
    >
      {editorQuery.isLoading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 px-6 py-4 text-xs text-zinc-300">
          Loading Studio Editor...
        </div>
      ) : (
        <StudioWorkspace
          key={editorQuery.data?.project?.updatedAt ?? photo.id}
          photo={photo}
          initialProject={editorQuery.data?.project ?? null}
          onClose={onClose}
          onPhotoUpdated={onPhotoUpdated}
        />
      )}
    </div>
  );
}
