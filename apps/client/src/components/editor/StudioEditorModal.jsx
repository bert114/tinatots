import { changeSurface } from '../../lib/surface-motion';
import {
  BOOTH_FILTER_PRESETS,
  COMPRESS_OUTPUT_FORMATS,
  DEFAULT_EDITOR_ADJUSTMENTS,
  EDITOR_ASPECT_PRESETS,
  EDITOR_COLLAGE_TEMPLATES,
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
  LayoutGrid,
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
import { useId, useRef, useState } from 'react';
import { BoothPrintEditor } from './BoothPrintEditor';
import { isBoothPrint } from '../../lib/booth-print';
import { useApiClient } from '../../lib/api';
import { buildCssFilterString } from '../../lib/booth-filters';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';
import { formatBytes } from '../../lib/format';
import { compressToTargetKb, computeResizedDimensions } from '../../lib/target-kb';

const EMOJI_CATEGORIES = ['All', 'Smileys', 'Hearts', 'Celebration', 'Objects', 'Symbols'];

const COLLAGE_GRID_CLASSES = {
  none: 'grid-cols-1 grid-rows-1',
  side_by_side_2: 'grid-cols-2 grid-rows-1',
  stack_2: 'grid-cols-1 grid-rows-2',
  feature_left_3: 'grid-cols-2 grid-rows-2',
  grid_2x2: 'grid-cols-2 grid-rows-2',
};

function getCollageSlotSpanClass(slotMeta) {
  if (!slotMeta) {
    return '';
  }
  const col = slotMeta.colSpan === 2 ? 'col-span-2' : '';
  const row = slotMeta.rowSpan === 2 ? 'row-span-2' : '';
  return `${col} ${row}`.trim();
}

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
  function selectTool(tab) {
    if (tab === activeTab) return;
    const order = ['adjust', 'layers', 'export'];
    changeSurface('tools', () => setActiveTab(tab), { backwards: order.indexOf(tab) < order.indexOf(activeTab) });
  }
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

  const activeCollageTemplateId = current.adjustments.collageTemplate ?? 'none';

  const libraryPhotosQuery = useQuery({
    queryKey: ['editor-collage-library'],
    queryFn: () => api.photos.list({ limit: 24 }),
    enabled: activeTab === 'layers' && activeCollageTemplateId !== 'none',
    staleTime: 60_000,
  });

  function handleSelectCollageTemplate(templateId) {
    const targetTemplate =
      EDITOR_COLLAGE_TEMPLATES.find((item) => item.id === templateId) ?? EDITOR_COLLAGE_TEMPLATES[0];
    const existingSlots = Array.isArray(current.adjustments.collageSlots)
      ? current.adjustments.collageSlots
      : [];
    const trimmedSlots =
      targetTemplate.id === 'none'
        ? []
        : existingSlots.filter(
            (slot) => slot.slotIndex >= 1 && slot.slotIndex < targetTemplate.slotCount
          );
    commitSnapshot(
      {
        ...current.adjustments,
        collageTemplate: targetTemplate.id,
        collageSlots: trimmedSlots,
      },
      current.layers
    );
  }

  function handleAssignCollageSlot(slotIndex, selectedPhoto) {
    if (!selectedPhoto) {
      return;
    }
    const slotUrl = selectedPhoto.viewUrl ?? selectedPhoto.thumbnailUrl;
    if (!slotUrl) {
      return;
    }
    const existingSlots = Array.isArray(current.adjustments.collageSlots)
      ? current.adjustments.collageSlots
      : [];
    const nextSlots = [
      ...existingSlots.filter((item) => item.slotIndex !== slotIndex),
      {
        slotIndex,
        photoId: selectedPhoto.id,
        url: slotUrl,
        filename: selectedPhoto.filename ?? '',
      },
    ].sort((a, b) => a.slotIndex - b.slotIndex);
    commitSnapshot(
      {
        ...current.adjustments,
        collageSlots: nextSlots,
      },
      current.layers
    );
  }

  function handleClearCollageSlot(slotIndex) {
    const existingSlots = Array.isArray(current.adjustments.collageSlots)
      ? current.adjustments.collageSlots
      : [];
    commitSnapshot(
      {
        ...current.adjustments,
        collageSlots: existingSlots.filter((item) => item.slotIndex !== slotIndex),
      },
      current.layers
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
  const stageTemplate =
    EDITOR_COLLAGE_TEMPLATES.find(
      (item) => item.id === (activeAdjustments.collageTemplate ?? 'none')
    ) ?? EDITOR_COLLAGE_TEMPLATES[0];
  const activeCollageSlots = Array.isArray(activeAdjustments.collageSlots)
    ? activeAdjustments.collageSlots
    : [];
  const inspectorTemplate =
    EDITOR_COLLAGE_TEMPLATES.find((item) => item.id === activeCollageTemplateId) ??
    EDITOR_COLLAGE_TEMPLATES[0];
  const inspectorSlots = Array.isArray(current.adjustments.collageSlots)
    ? current.adjustments.collageSlots
    : [];
  const assignableLibraryPhotos = (libraryPhotosQuery.data?.photos ?? []).filter(
    (item) => item.id !== photo.id && Boolean(item.viewUrl ?? item.thumbnailUrl)
  );

  const filteredEmojis = EDITOR_EMOJI_CATALOG.filter((item) => {
    const matchesCategory = emojiCategory === 'All' || item.category === emojiCategory;
    const query = emojiSearch.trim().toLowerCase();
    const matchesSearch = !query || item.name.toLowerCase().includes(query) || item.emoji === query;
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="studio-workspace flex w-full max-w-6xl flex-col overflow-hidden border-ink bg-paper text-berry">
      <div className="studio-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-ink px-4 py-3">
        <div>
          <h2 className="break-all font-display text-xl font-semibold text-berry">Studio Editor — {photo.filename}</h2>
          <p className="text-xs text-berry">
            Non-destructive edits saved separately from your original image
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={historyIndex === 0}
            onClick={() => setHistoryIndex((prev) => Math.max(0, prev - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry hover:bg-blush disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            disabled={historyIndex >= history.length - 1}
            onClick={() => setHistoryIndex((prev) => Math.min(history.length - 1, prev + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry hover:bg-blush disabled:opacity-40"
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
                ? 'border-ink bg-sunset text-berry'
                : 'border-ink bg-paper text-berry hover:bg-blush'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showOriginal ? 'Viewing Original' : 'Before / After'}</span>
          </button>
          <button
            type="button"
            onClick={() => commitSnapshot(DEFAULT_EDITOR_ADJUSTMENTS, [])}
            className="inline-flex items-center gap-1 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry hover:bg-blush"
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-1.5 text-xs font-semibold text-paper hover:bg-berry disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{saveMutation.isPending ? 'Saving...' : 'Save Project'}</span>
          </button>
          <button
            type="button"
            aria-label="Close Studio Editor"
            onClick={onClose}
            className="rounded-lg p-1.5 text-berry hover:bg-blush hover:text-berry"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {saveMutation.isSuccess ? (
        <div
          role="status"
          className="border-b border-ink bg-sunset px-4 py-2 text-xs text-berry"
        >
          Project saved non-destructively
        </div>
      ) : saveMutation.error ? (
        <div
          role="alert"
          className="border-b border-ink bg-blush px-4 py-2 text-xs text-berry"
        >
          {saveMutation.error.message || 'Unable to save Studio Editor project'}
        </div>
      ) : null}

      <div className="studio-body flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="studio-stage relative flex flex-1 items-center justify-center overflow-hidden bg-matte p-3 lg:p-6">
          <div
            aria-label="Studio Editor canvas"
            data-aspect={activeAdjustments.aspectPreset}
            data-collage-template={stageTemplate.id}
            className="studio-image relative flex max-h-[65vh] max-w-full items-center justify-center overflow-hidden rounded-xl border border-ink bg-matte"
          >
            {stageTemplate.id === 'none' ? (
              imageSrc ? (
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
              ) : null
            ) : (
              <div
                data-testid="collage-stage-grid"
                className={`grid aspect-square w-[min(480px,80vw)] max-h-[60vh] gap-1.5 bg-[#1E1E20] p-1.5 ${
                  COLLAGE_GRID_CLASSES[stageTemplate.id] ?? 'grid-cols-2 grid-rows-2'
                }`}
              >
                {stageTemplate.slots.map((slotMeta, idx) => {
                  const spanClass = getCollageSlotSpanClass(slotMeta);
                  if (idx === 0) {
                    return (
                      <div
                        key="collage-slot-0"
                        data-collage-slot="0"
                        className={`relative overflow-hidden rounded-md bg-[#2A2A2E] ${spanClass}`}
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
                            className="h-full w-full object-cover transition-transform duration-150"
                          />
                        ) : null}
                      </div>
                    );
                  }
                  const assigned = activeCollageSlots.find((item) => item.slotIndex === idx);
                  return (
                    <div
                      key={`collage-slot-${idx}`}
                      data-collage-slot={String(idx)}
                      className={`relative flex items-center justify-center overflow-hidden rounded-md bg-[#2A2A2E] text-xs font-medium text-[#FBF4EB]/75 ${spanClass}`}
                    >
                      {assigned ? (
                        <img
                          src={assigned.url}
                          alt={assigned.filename || `Collage slot ${idx + 1}`}
                          crossOrigin="anonymous"
                          style={{
                            filter: buildCompositeCssFilter(activeAdjustments),
                          }}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span>Slot {idx + 1}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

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

        <aside className="studio-inspector flex min-h-0 w-full shrink-0 flex-col border-t border-ink bg-blush lg:w-96 lg:border-t-0 lg:border-l">
          <div className="grid grid-cols-3 gap-1 border-b border-ink p-2">
            <button
              type="button"
              onClick={() => selectTool('adjust')}
              aria-pressed={activeTab === 'adjust'}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-medium ${
                activeTab === 'adjust' ? 'bg-sunset text-berry' : 'text-berry'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Adjust &amp; Transform</span>
            </button>
            <button
              type="button"
              onClick={() => selectTool('layers')}
              aria-pressed={activeTab === 'layers'}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-medium ${
                activeTab === 'layers' ? 'bg-sunset text-berry' : 'text-berry'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Layers &amp; Emojis ({current.layers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => selectTool('export')}
              aria-pressed={activeTab === 'export'}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-medium ${
                activeTab === 'export' ? 'bg-sunset text-berry' : 'text-berry'
              }`}
            >
              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resize &amp; Target-KB</span>
            </button>
          </div>

          <div data-editor-tools="" className="flex-1 space-y-4 overflow-x-clip overflow-y-auto p-4">
            {activeTab === 'export' ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold tracking-wide text-berry uppercase">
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
                        className="rounded-lg border border-ink bg-paper px-2 py-1 text-xs text-berry hover:bg-blush"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor={resizeWidthId} className="block text-xs text-berry">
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
                        className="w-full rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={resizeHeightId} className="block text-xs text-berry">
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
                        className="w-full rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <label htmlFor={resizePctId} className="text-berry">
                        Scale Percentage
                      </label>
                      <span className="tabular-nums text-berry">{scalePercent}%</span>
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
                      className="w-full accent-ink"
                    />
                  </div>

                  <label htmlFor={lockAspectId} className="flex items-center gap-2 text-xs text-berry">
                    <input
                      id={lockAspectId}
                      aria-label="Lock aspect ratio"
                      type="checkbox"
                      checked={lockAspect}
                      onChange={(event) => setLockAspect(event.target.checked)}
                      className="accent-ink"
                    />
                    <span>Lock Aspect Ratio</span>
                  </label>
                </div>

                <div className="space-y-2 border-t border-ink pt-3">
                  <span className="block text-xs font-semibold tracking-wide text-berry uppercase">
                    Target-KB Compressor
                  </span>

                  <div className="flex flex-wrap gap-1.5">
                    {TARGET_KB_PRESETS.map((kb) => (
                      <button
                        key={kb}
                        type="button"
                        onClick={() => setTargetKb(kb)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          Number(targetKb) === kb
                            ? 'border-ink bg-sunset text-berry'
                            : 'border-ink bg-paper text-berry'
                        }`}
                      >
                        {kb} KB
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor={targetKbId} className="block text-xs text-berry">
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
                        className="w-full rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={outputFormatId} className="block text-xs text-berry">
                        Format
                      </label>
                      <select
                        id={outputFormatId}
                        aria-label="Output format"
                        value={outputFormat}
                        onChange={(event) => setOutputFormat(event.target.value)}
                        className="w-full rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry"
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
                    <p className="rounded-lg border border-ink bg-sunset px-2.5 py-1.5 text-xs text-berry">
                      JPEG fills PNG transparency with white. Choose WebP to preserve alpha.
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => void handleRunCompressionPreview()}
                    className="w-full rounded-lg border border-ink bg-sunset px-3 py-2 text-xs font-medium text-berry hover:bg-sunset"
                  >
                    Optimize to Target KB
                  </button>

                  {compressionPreview ? (
                    <div className="space-y-1 rounded-xl border border-ink bg-paper p-3 text-xs">
                      <div className="flex justify-between">
                        <span className="text-berry">Original</span>
                        <span className="font-medium text-berry">
                          {formatBytes(photo.sizeBytes)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-berry">Compressed</span>
                        <span className="font-semibold text-berry">
                          {formatBytes(compressionPreview.sizeBytes)} ({compressionPreview.savingsPercent}% saved)
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-berry">Dimensions</span>
                        <span className="text-berry">
                          {compressionPreview.width} × {compressionPreview.height} px
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2 border-t border-ink pt-3">
                  {versionNotice ? (
                    <p role="status" className="text-xs text-berry">
                      {versionNotice}
                    </p>
                  ) : null}
                  {saveVersionMutation.error ? (
                    <p role="alert" className="text-xs text-berry">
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
                      className="rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-paper hover:bg-berry disabled:opacity-60"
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
                      className="rounded-lg border border-ink bg-paper px-3 py-2 text-xs font-medium text-berry hover:bg-blush disabled:opacity-60"
                    >
                      Overwrite Photo
                    </button>
                  </div>

                  {photo.editedBytes > 0 ? (
                    <button
                      type="button"
                      disabled={saveVersionMutation.isPending}
                      onClick={() => saveVersionMutation.mutate({ mode: 'revert' })}
                      className="w-full rounded-lg border border-ink bg-sunset px-3 py-2 text-xs font-medium text-berry hover:bg-sunset disabled:opacity-60"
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
                      <div className="flex justify-between text-xs">
                        <label htmlFor={`adj-${slider.key}`} className="text-berry">
                          {slider.label}
                        </label>
                        <span className="tabular-nums text-berry">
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
                        className="w-full accent-ink"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2 border-t border-ink pt-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateAdjustment('rotation', (current.adjustments.rotation + 90) % 360)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry hover:bg-blush"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Rotate 90°</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={current.adjustments.flipH}
                      onClick={() => updateAdjustment('flipH', !current.adjustments.flipH)}
                      className="inline-flex items-center gap-1 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry hover:bg-blush"
                    >
                      <FlipHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Flip H</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={current.adjustments.flipV}
                      onClick={() => updateAdjustment('flipV', !current.adjustments.flipV)}
                      className="inline-flex items-center gap-1 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry hover:bg-blush"
                    >
                      <FlipVertical className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Flip V</span>
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor={aspectPresetId} className="block text-xs text-berry">
                      Aspect Ratio Preset
                    </label>
                    <select
                      id={aspectPresetId}
                      value={current.adjustments.aspectPreset}
                      onChange={(event) => updateAdjustment('aspectPreset', event.target.value)}
                      className="w-full rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry"
                    >
                      {EDITOR_ASPECT_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <span className="block text-xs text-berry">Filter Preset</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {BOOTH_FILTER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => updateAdjustment('filterPreset', preset.id)}
                          className={`rounded-lg border px-2 py-1 text-left text-xs ${
                            current.adjustments.filterPreset === preset.id
                              ? 'border-ink bg-sunset text-berry'
                              : 'border-ink bg-paper text-berry'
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
                <div className="space-y-2 border-b border-ink pb-3">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-berry">
                    <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Collage Templates</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {EDITOR_COLLAGE_TEMPLATES.map((tpl) => {
                      const isSelected = activeCollageTemplateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelectCollageTemplate(tpl.id)}
                          className={`rounded-lg border px-2 py-1.5 text-left text-xs ${
                            isSelected
                              ? 'border-ink bg-sunset font-semibold text-berry'
                              : 'border-ink bg-paper text-berry hover:bg-blush'
                          }`}
                        >
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>

                  {inspectorTemplate.id !== 'none' ? (
                    <div className="space-y-2 pt-1">
                      <span className="block text-xs font-medium text-berry">Collage Slots</span>
                      {libraryPhotosQuery.isLoading ? (
                        <p role="status" className="text-xs text-berry">
                          Loading library photos…
                        </p>
                      ) : libraryPhotosQuery.error ? (
                        <p role="alert" className="text-xs text-berry">
                          Unable to load library photos for collage slots.
                        </p>
                      ) : null}
                      {Array.from(
                        { length: Math.max(0, inspectorTemplate.slotCount - 1) },
                        (_, offset) => offset + 1
                      ).map((slotIndex) => {
                        const assigned = inspectorSlots.find(
                          (item) => item.slotIndex === slotIndex
                        );
                        return (
                          <div key={slotIndex} className="flex items-center gap-1.5">
                            <select
                              aria-label={`Slot ${slotIndex + 1} photo`}
                              value={assigned?.photoId ?? ''}
                              onChange={(event) => {
                                const nextId = event.target.value;
                                if (!nextId) {
                                  handleClearCollageSlot(slotIndex);
                                  return;
                                }
                                const chosen = assignableLibraryPhotos.find(
                                  (item) => item.id === nextId
                                );
                                handleAssignCollageSlot(slotIndex, chosen);
                              }}
                              className="min-w-0 flex-1 rounded-lg border border-ink bg-paper px-2 py-1.5 text-xs text-berry"
                            >
                              <option value="">
                                {`Slot ${slotIndex + 1}: Choose photo...`}
                              </option>
                              {assigned &&
                              !assignableLibraryPhotos.some(
                                (item) => item.id === assigned.photoId
                              ) ? (
                                <option value={assigned.photoId}>
                                  {assigned.filename || assigned.photoId}
                                </option>
                              ) : null}
                              {assignableLibraryPhotos.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.filename}
                                </option>
                              ))}
                            </select>
                            {assigned ? (
                              <button
                                type="button"
                                aria-label={`Clear Slot ${slotIndex + 1}`}
                                onClick={() => handleClearCollageSlot(slotIndex)}
                                className="rounded-lg border border-ink bg-paper px-2 py-1.5 text-xs text-berry hover:bg-blush"
                              >
                                Clear
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <label htmlFor={textInputId} className="block text-xs font-medium text-berry">
                    Add Text Overlay
                  </label>
                  <div className="flex gap-2">
                    <input
                      id={textInputId}
                      type="text"
                      value={textDraft}
                      placeholder="Enter text..."
                      onChange={(event) => setTextDraft(event.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry"
                    />
                    <input
                      id={textColorId}
                      aria-label="Text color"
                      type="color"
                      value={textColor}
                      onChange={(event) => setTextColor(event.target.value)}
                      className="h-8 w-9 rounded border border-ink bg-paper p-0.5"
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
                      className="rounded-lg bg-blush px-3 py-1.5 text-xs font-medium text-berry hover:bg-sunset disabled:opacity-50"
                    >
                      Add Text
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-ink pt-3">
                  <span className="block text-xs font-medium text-berry">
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
                        className="rounded-lg border border-ink bg-paper px-2.5 py-1 text-xs capitalize text-berry hover:bg-blush"
                      >
                        + {shape}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-ink pt-3">
                  <label htmlFor={overlayUrlId} className="block text-xs font-medium text-berry">
                    Add Photo Overlay (PiP URL)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id={overlayUrlId}
                      type="url"
                      value={overlayUrl}
                      placeholder="https://..."
                      onChange={(event) => setOverlayUrl(event.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry"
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
                      className="rounded-lg bg-blush px-3 py-1.5 text-xs font-medium text-berry hover:bg-sunset disabled:opacity-50"
                    >
                      Add Photo
                    </button>
                  </div>
                </div>

                <div className="space-y-2 border-t border-ink pt-3">
                  <label htmlFor={emojiSearchId} className="block text-xs font-medium text-berry">
                    Emoji Picker
                  </label>
                  <input
                    id={emojiSearchId}
                    aria-label="Search emojis"
                    type="search"
                    value={emojiSearch}
                    placeholder="Search emojis (e.g. party, heart)..."
                    onChange={(event) => setEmojiSearch(event.target.value)}
                    className="w-full rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs text-berry"
                  />
                  <div className="flex flex-wrap gap-1">
                    {EMOJI_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEmojiCategory(cat)}
                        className={`rounded-md px-2 py-0.5 text-xs ${
                          emojiCategory === cat
                            ? 'bg-ink text-paper'
                            : 'bg-blush text-berry'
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
                        className="rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-base hover:border-ink"
                      >
                        {item.emoji}
                      </button>
                    ))}
                  </div>
                </div>

                {current.layers.length > 0 ? (
                  <div className="space-y-1.5 border-t border-ink pt-3">
                    <span className="block text-xs font-medium text-berry">Layer Stack</span>
                    <ul className="space-y-1.5">
                      {current.layers.map((layer, idx) => (
                        <li
                          key={layer.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink bg-paper px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate text-berry">
                            {layer.type === 'text'
                              ? `Text: ${layer.text}`
                              : layer.type === 'emoji'
                                ? `Emoji: ${layer.emoji}`
                                : `${layer.type}`}
                          </span>
                          <div className="flex max-w-full flex-wrap items-center gap-1">
                            <button
                              type="button"
                              aria-label="Bring Forward"
                              disabled={idx === current.layers.length - 1}
                              onClick={() => moveLayer(idx, 1)}
                              className="rounded p-1 text-berry hover:bg-blush disabled:opacity-40"
                            >
                              <ArrowUp className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label="Send Backward"
                              disabled={idx === 0}
                              onClick={() => moveLayer(idx, -1)}
                              className="rounded p-1 text-berry hover:bg-blush disabled:opacity-40"
                            >
                              <ArrowDown className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label="Duplicate layer"
                              onClick={() => duplicateLayer(layer)}
                              className="rounded p-1 text-berry hover:bg-blush"
                            >
                              <Copy className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'}
                              onClick={() => toggleLayerLock(layer.id)}
                              className="rounded p-1 text-berry hover:bg-blush"
                            >
                              {layer.locked ? (
                                <Lock className="h-3 w-3 text-berry" aria-hidden="true" />
                              ) : (
                                <Unlock className="h-3 w-3" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              aria-label="Delete layer"
                              onClick={() => removeLayer(layer.id)}
                              className="rounded p-1 text-berry hover:bg-blush"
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

  const [studioPhotoId, setStudioPhotoId] = useState(null);
  const printMode = isBoothPrint(photo?.filename) && studioPhotoId !== photo?.id;
  const dialogRef = useRef(null);
  useDialogFocusTrap({ isOpen: Boolean(photo), dialogRef, onClose });

  const editorQuery = useQuery({
    queryKey: ['photo-editor', photo?.id],
    queryFn: () => api.photos.getEditor(photo.id),
    enabled: Boolean(photo?.id) && !printMode,
    retry: false,
  });

  if (!photo) {
    return null;
  }

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      data-studio-dialog=""
      aria-label={`Studio Editor: ${photo.filename}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-matte/85 sm:p-3"
    >
      {printMode ? (
        <BoothPrintEditor key={photo.id} photo={photo} onClose={onClose} onOpenStudio={() => setStudioPhotoId(photo.id)} />
      ) : editorQuery.isLoading ? (
        <div className="rounded-2xl border border-ink bg-paper px-6 py-4 text-xs text-berry">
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
