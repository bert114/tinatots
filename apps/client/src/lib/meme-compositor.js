import {
  applyPixelFilterFallback,
  buildCssFilterString,
  computeCoverCropRect,
  supportsCanvasFilter,
} from './booth-filters';

const DEFAULT_MIME = 'image/jpeg';
const DEFAULT_QUALITY = 0.92;
const SUPPORTED_MIMES = new Set(['image/jpeg', 'image/webp', 'image/png']);
const CANVAS_FONT_FAMILY = "'Nunito', 'Arial Rounded MT Bold', 'Segoe UI', sans-serif";

export const MEME_LAYOUT_LABELS = {
  side_by_side: 'Side-by-Side',
  vertical_strip: 'Vertical Strip',
  grid_2x2: '2×2 Grid',
};

export const MEME_FRAME_THEME_CONFIGS = {
  blush_stationery: {
    id: 'blush_stationery',
    label: 'Stationery Blush',
    canvasBg: '#FBF4EB',
    bandBg: '#FBD9E5',
    cardBg: '#FBF4EB',
    slotBg: '#1E1E20',
    border: '#C43670',
    ink: '#6B1B3D',
    mutedInk: '#6B1B3D',
    badgeMemeBg: '#F3CC97',
    badgeMemeInk: '#6B1B3D',
    badgePhotoBg: '#C43670',
    badgePhotoInk: '#FBF4EB',
    sprockets: false,
  },
  classic_cream: {
    id: 'classic_cream',
    label: 'Classic Cream',
    canvasBg: '#FAF5EB',
    bandBg: '#F1E6D4',
    cardBg: '#FAF5EB',
    slotBg: '#23201E',
    border: '#3C2F2B',
    ink: '#2B2220',
    mutedInk: '#6E5C55',
    badgeMemeBg: '#E8C08B',
    badgeMemeInk: '#2B2220',
    badgePhotoBg: '#3C2F2B',
    badgePhotoInk: '#FAF5EB',
    sprockets: false,
  },
  midnight_film: {
    id: 'midnight_film',
    label: 'Midnight Film',
    canvasBg: '#1E1E20',
    bandBg: '#2A2A2E',
    cardBg: '#26262A',
    slotBg: '#141416',
    border: '#F283AF',
    ink: '#FBF4EB',
    mutedInk: '#D8BFD0',
    badgeMemeBg: '#F3CC97',
    badgeMemeInk: '#1E1E20',
    badgePhotoBg: '#F283AF',
    badgePhotoInk: '#1E1E20',
    sprockets: true,
  },
};

/** Returns valid export layouts for a given shot count (`1`, `3`, or `4`). */
export function getAvailableLayoutsForShotCount(shotCount = 1) {
  const count = Number(shotCount) || 1;
  if (count <= 1) {
    return ['side_by_side', 'vertical_strip'];
  }
  if (count === 4) {
    return ['vertical_strip', 'side_by_side', 'grid_2x2'];
  }
  return ['vertical_strip', 'side_by_side'];
}

/** Returns the default layout for a given shot count. */
export function getDefaultLayoutForShotCount(shotCount = 1) {
  return Number(shotCount) > 1 ? 'vertical_strip' : 'side_by_side';
}

/** Resolves a valid layout for `shotCount`, falling back cleanly if unsupported (e.g. `grid_2x2` on 3 shots). */
export function resolveLayoutForShotCount(layout, shotCount = 1) {
  const allowed = getAvailableLayoutsForShotCount(shotCount);
  return allowed.includes(layout) ? layout : getDefaultLayoutForShotCount(shotCount);
}

/**
 * Computes deterministic output dimensions and slot rectangles for Meme Challenge layouts.
 * Every slot entry provides `{ index, memeRect, photoRect, captionRect, cardRect? }`.
 */
export function computeMemeLayoutGeometry({ shotCount = 1, layout = 'side_by_side' } = {}) {
  const count = Math.max(1, Number(shotCount) || 1);
  const resolvedLayout = resolveLayoutForShotCount(layout, count);

  if (count === 1 && resolvedLayout === 'side_by_side') {
    return {
      layout: 'side_by_side',
      width: 1280,
      height: 840,
      headerHeight: 108,
      footerHeight: 74,
      slots: [
        {
          index: 0,
          memeRect: { x: 48, y: 128, w: 572, h: 572 },
          photoRect: { x: 660, y: 128, w: 572, h: 572 },
          captionRect: { x: 48, y: 712, w: 1184, h: 42 },
        },
      ],
    };
  }

  if (count === 1 && resolvedLayout === 'vertical_strip') {
    return {
      layout: 'vertical_strip',
      width: 1080,
      height: 1920,
      headerHeight: 124,
      footerHeight: 92,
      slotRadius: 20,
      slots: [
        {
          index: 0,
          memeRect: { x: 72, y: 150, w: 936, h: 794 },
          photoRect: { x: 72, y: 1010, w: 936, h: 794 },
          captionRect: { x: 72, y: 954, w: 936, h: 48 },
        },
      ],
    };
  }

  if (resolvedLayout === 'grid_2x2' && count === 4) {
    const width = 1600;
    const height = 1176;
    const headerHeight = 122;
    const footerHeight = 102;
    const padX = 48;
    const gapX = 32;
    const gapY = 28;
    const cellW = 736;
    const cellH = 438;
    const innerPad = 16;
    const innerGap = 14;
    const slotW = (cellW - innerPad * 2 - innerGap) / 2;
    const slotH = slotW;
    const startY = headerHeight + 24;

    const slots = Array.from({ length: 4 }, (_, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const cardX = padX + col * (cellW + gapX);
      const cardY = startY + row * (cellH + gapY);
      return {
        index,
        cardRect: { x: cardX, y: cardY, w: cellW, h: cellH },
        memeRect: { x: cardX + innerPad, y: cardY + innerPad, w: slotW, h: slotH },
        photoRect: {
          x: cardX + innerPad + slotW + innerGap,
          y: cardY + innerPad,
          w: slotW,
          h: slotH,
        },
        captionRect: {
          x: cardX + innerPad,
          y: cardY + innerPad + slotH + 14,
          w: cellW - innerPad * 2,
          h: 47,
        },
      };
    });

    return { layout: 'grid_2x2', width, height, headerHeight, footerHeight, slotRadius: 14, slots };
  }

  if (resolvedLayout === 'side_by_side') {
    const isPair = count === 2;
    const width = count >= 4 ? 1920 : isPair ? 1400 : 1680;
    const height = count >= 4 ? 1020 : isPair ? 1120 : 1060;
    const headerHeight = 110;
    const footerHeight = 88;
    const padX = count >= 4 ? 56 : isPair ? 64 : 54;
    const gapX = count >= 4 ? 28 : isPair ? 40 : 36;
    const colW = Math.floor((width - padX * 2 - gapX * (count - 1)) / count);
    const slotH = count >= 4 ? 356 : isPair ? 416 : 374;
    const topY = headerHeight + 22;
    const captionY = topY + slotH + 8;
    const bottomY = captionY + 42;

    const slots = Array.from({ length: count }, (_, index) => {
      const x = padX + index * (colW + gapX);
      return {
        index,
        memeRect: { x, y: topY, w: colW, h: slotH },
        photoRect: { x, y: bottomY, w: colW, h: slotH },
        captionRect: { x, y: captionY, w: colW, h: 34 },
      };
    });

    return { layout: 'side_by_side', width, height, headerHeight, footerHeight, slots };
  }

  // Default: Multi-shot classic vertical photo booth strip (3 or 4 paired rows)
  const width = 1080;
  const headerHeight = 112;
  const footerHeight = 84;
  const padX = 48;
  const gapX = 24;
  const slotW = (width - padX * 2 - gapX) / 2;
  const slotH = 436;
  const colHeaderY = headerHeight + 18;
  const colHeaderH = 44;
  const captionH = 48;
  const rowGap = 22;
  const rowStep = slotH + captionH + rowGap;
  const startY = colHeaderY + colHeaderH + 14;
  const height = startY + count * rowStep - rowGap + 18 + footerHeight;

  const columnHeaderRects = {
    meme: { x: padX, y: colHeaderY, w: slotW, h: colHeaderH },
    photo: { x: padX + slotW + gapX, y: colHeaderY, w: slotW, h: colHeaderH },
  };

  const slots = Array.from({ length: count }, (_, index) => {
    const y = startY + index * rowStep;
    return {
      index,
      memeRect: { x: padX, y, w: slotW, h: slotH },
      photoRect: { x: padX + slotW + gapX, y, w: slotW, h: slotH },
      captionRect: { x: padX, y: y + slotH + 8, w: width - padX * 2, h: captionH - 8 },
    };
  });

  return {
    layout: 'vertical_strip',
    width,
    height,
    headerHeight,
    footerHeight,
    columnHeaderRects,
    slots,
  };
}

/** Computes aspect-fit (contain) draw rectangle inside a destination box so meme text is never clipped. */
export function computeContainDrawRect(sourceWidth, sourceHeight, destRect) {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    return { dx: destRect.x, dy: destRect.y, dw: destRect.w, dh: destRect.h };
  }

  const scale = Math.min(destRect.w / sourceWidth, destRect.h / sourceHeight);
  const dw = Math.max(1, Math.round(sourceWidth * scale));
  const dh = Math.max(1, Math.round(sourceHeight * scale));
  const dx = Math.round(destRect.x + (destRect.w - dw) / 2);
  const dy = Math.round(destRect.y + (destRect.h - dh) / 2);
  return { dx, dy, dw, dh };
}

function extensionForMime(mimeType) {
  if (mimeType === 'image/webp') {
    return 'webp';
  }
  if (mimeType === 'image/png') {
    return 'png';
  }
  return 'jpg';
}

/** Formats a readable local-time Meme Challenge export filename. */
export function formatMemeChallengeFilename({
  playersMode = 'solo',
  shotCount = 1,
  extension = 'jpg',
  now = new Date(),
} = {}) {
  const date = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const modeToken = playersMode === 'duo' ? 'duo' : 'solo';
  const shotsToken = Number(shotCount) > 1 ? `${Number(shotCount)}strip` : '1shot';
  const safeExt = String(extension || 'jpg').replace(/^\.+/, '') || 'jpg';
  return `photostudio-meme-${modeToken}-${shotsToken}-${yyyy}-${mm}-${dd}-${hh}${min}.${safeExt}`;
}

function drawRoundedRectPath(ctx, x, y, w, h, radius) {
  if (typeof ctx.beginPath !== 'function') {
    return false;
  }
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return true;
  }
  if (
    typeof ctx.moveTo === 'function' &&
    typeof ctx.lineTo === 'function' &&
    typeof ctx.quadraticCurveTo === 'function'
  ) {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath?.();
    return true;
  }
  return false;
}

function fillRoundedBox(ctx, x, y, w, h, radius, fillStyle, strokeStyle = null, lineWidth = 0) {
  ctx.save?.();
  try {
    if (drawRoundedRectPath(ctx, x, y, w, h, radius)) {
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill?.();
      }
      if (strokeStyle && lineWidth > 0) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke?.();
      }
    } else {
      if (fillStyle && typeof ctx.fillRect === 'function') {
        ctx.fillStyle = fillStyle;
        ctx.fillRect(x, y, w, h);
      }
      if (strokeStyle && lineWidth > 0 && typeof ctx.strokeRect === 'function') {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.strokeRect(x, y, w, h);
      }
    }
  } finally {
    ctx.restore?.();
  }
}

function drawBadgePill(
  ctx,
  { x, y, text, bg, ink, border, compact = false, centeredInW = null, minWidth = null }
) {
  if (typeof ctx.fillText !== 'function') {
    return;
  }
  const fontSize = compact ? 18 : 22;
  const pillH = compact ? 32 : 38;
  const minW = minWidth ?? (compact ? 68 : 86);
  const padX = compact ? 22 : 28;
  const radius = Math.round(pillH / 2);
  ctx.save?.();
  try {
    ctx.font = `900 ${fontSize}px ${CANVAS_FONT_FAMILY}`;
    const measured =
      typeof ctx.measureText === 'function'
        ? ctx.measureText(text).width
        : text.length * (compact ? 11 : 13);
    const pillW = Math.max(minW, Math.round(measured + padX));
    const drawX =
      typeof centeredInW === 'number' ? Math.round(x + (centeredInW - pillW) / 2) : x;
    fillRoundedBox(ctx, drawX, y, pillW, pillH, radius, bg, border, compact ? 2.5 : 3);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, drawX + pillW / 2, y + pillH / 2 + 0.5);
  } finally {
    ctx.restore?.();
  }
}

function drawFourPointSparkle(ctx, cx, cy, outerR, fill, stroke) {
  if (
    typeof ctx.beginPath !== 'function' ||
    typeof ctx.moveTo !== 'function' ||
    typeof ctx.lineTo !== 'function'
  ) {
    return;
  }
  const innerR = outerR * 0.34;
  ctx.save?.();
  try {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / 4 - Math.PI / 2;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath?.();
    ctx.fillStyle = fill;
    ctx.fill?.();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke?.();
  } finally {
    ctx.restore?.();
  }
}

function drawClampedText(ctx, text, x, y, maxWidth, { align = 'center', font, color }) {
  if (typeof ctx.fillText !== 'function' || !text) {
    return;
  }
  ctx.save?.();
  try {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    let label = String(text);
    if (typeof ctx.measureText === 'function' && maxWidth > 40) {
      while (label.length > 3 && ctx.measureText(label).width > maxWidth) {
        label = `${label.slice(0, -2).trimEnd()}…`;
      }
    }
    ctx.fillText(label, x, y, maxWidth);
  } finally {
    ctx.restore?.();
  }
}

function drawFilmSprockets(ctx, width, height, color) {
  if (typeof ctx.fillRect !== 'function') {
    return;
  }
  const holeW = 14;
  const holeH = 22;
  const stepY = 54;
  for (let y = 32; y < height - 32; y += stepY) {
    fillRoundedBox(ctx, 14, y, holeW, holeH, 4, color);
    fillRoundedBox(ctx, width - 14 - holeW, y, holeW, holeH, 4, color);
  }
}

function drawMemeImageInSlot(ctx, memeImage, rect, theme, slotRadius = 20) {
  fillRoundedBox(ctx, rect.x, rect.y, rect.w, rect.h, slotRadius, theme.slotBg);
  if (!memeImage) {
    fillRoundedBox(ctx, rect.x, rect.y, rect.w, rect.h, slotRadius, null, theme.border, 4);
    return;
  }

  const srcW = Number(memeImage.naturalWidth || memeImage.width || 640);
  const srcH = Number(memeImage.naturalHeight || memeImage.height || 640);
  const { dx, dy, dw, dh } = computeContainDrawRect(srcW, srcH, rect);

  ctx.save?.();
  try {
    if (drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, slotRadius)) {
      ctx.clip?.();
    }
    if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    ctx.drawImage(memeImage, dx, dy, dw, dh);
  } finally {
    ctx.restore?.();
  }

  fillRoundedBox(ctx, rect.x, rect.y, rect.w, rect.h, slotRadius, null, theme.border, 4);
}

function renderFilteredPhotoSource({ rawCanvas, presetId, intensity, createScratchCanvas }) {
  const filterString = buildCssFilterString(presetId, intensity);
  const hasFilter = filterString !== 'none';
  if (!hasFilter) {
    return { source: rawCanvas, filterAppliedVia: 'none', useNativeOnMain: false };
  }

  const scratch = createScratchCanvas?.();
  if (!scratch) {
    return { source: rawCanvas, filterAppliedVia: 'unsupported', useNativeOnMain: false };
  }

  const width = Number(rawCanvas?.width || 0);
  const height = Number(rawCanvas?.height || 0);
  if (width <= 0 || height <= 0) {
    return { source: rawCanvas, filterAppliedVia: 'unsupported', useNativeOnMain: false };
  }

  scratch.width = width;
  scratch.height = height;
  const sCtx = scratch.getContext?.('2d');
  if (!sCtx || typeof sCtx.drawImage !== 'function') {
    return { source: rawCanvas, filterAppliedVia: 'unsupported', useNativeOnMain: false };
  }

  if ('filter' in sCtx) {
    sCtx.filter = 'none';
  }
  sCtx.drawImage(rawCanvas, 0, 0, width, height);
  const applied = applyPixelFilterFallback(sCtx, width, height, presetId, intensity);
  return {
    source: scratch,
    filterAppliedVia: applied ? 'pixel-fallback' : 'unsupported',
    useNativeOnMain: false,
  };
}

function drawUserPhotoInSlot(
  ctx,
  rawCanvas,
  rect,
  theme,
  { presetId, intensity, useNativeFilter, createScratchCanvas, slotRadius = 20 }
) {
  fillRoundedBox(ctx, rect.x, rect.y, rect.w, rect.h, slotRadius, theme.slotBg);
  if (!rawCanvas) {
    fillRoundedBox(ctx, rect.x, rect.y, rect.w, rect.h, slotRadius, null, theme.border, 4);
    return 'none';
  }

  const filterString = buildCssFilterString(presetId, intensity);
  const hasFilter = filterString !== 'none';
  let drawSource = rawCanvas;
  let filterAppliedVia = hasFilter ? 'native' : 'none';

  if (hasFilter && !useNativeFilter) {
    const fallback = renderFilteredPhotoSource({
      rawCanvas,
      presetId,
      intensity,
      createScratchCanvas,
    });
    drawSource = fallback.source;
    filterAppliedVia = fallback.filterAppliedVia;
  }

  const srcW = Number(drawSource.width || rect.w);
  const srcH = Number(drawSource.height || rect.h);
  const targetAspect = rect.w / rect.h;
  const { sx, sy, sw, sh } = computeCoverCropRect(srcW, srcH, targetAspect);

  ctx.save?.();
  try {
    if (drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, slotRadius)) {
      ctx.clip?.();
    }
    if (hasFilter && useNativeFilter) {
      ctx.filter = filterString;
    } else if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    ctx.drawImage(drawSource, sx, sy, sw, sh, rect.x, rect.y, rect.w, rect.h);
  } finally {
    if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    ctx.restore?.();
  }

  fillRoundedBox(ctx, rect.x, rect.y, rect.w, rect.h, slotRadius, null, theme.border, 4);
  return filterAppliedVia;
}

function canvasToBlob(canvas, mimeType, quality) {
  if (typeof canvas?.toBlob !== 'function') {
    return Promise.reject(
      new Error('Browser image encoding is unavailable for Meme Challenge export.')
    );
  }

  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (result) => {
          if (!(result instanceof Blob) || result.size === 0) {
            reject(new Error('Unable to encode Meme Challenge photo. Please try again.'));
            return;
          }
          resolve(result);
        },
        mimeType,
        quality
      );
    } catch (err) {
      reject(
        err instanceof Error
          ? err
          : new Error('Unable to encode Meme Challenge photo. Please try again.')
      );
    }
  });
}

function formatStampDate(now = new Date()) {
  const date = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Composes 1, 3, or 4 paired `{ meme, memeImage, rawCanvas }` shots into a shareable/downloadable
 * Meme Challenge photo booth output Blob without tinting reference memes.
 */
export async function composeMemeChallengeToBlob({
  shots = [],
  layout = 'side_by_side',
  frameTheme = 'blush_stationery',
  playersMode = 'solo',
  presetId = 'original',
  intensity = 100,
  showCaptions = true,
  mimeType = DEFAULT_MIME,
  quality = DEFAULT_QUALITY,
  filename = null,
  outputCanvas = null,
  createScratchCanvas = () =>
    typeof document !== 'undefined' ? document.createElement('canvas') : null,
  now = new Date(),
} = {}) {
  if (!Array.isArray(shots) || shots.length === 0) {
    throw new Error('Capture at least one shot before exporting a Meme Challenge.');
  }

  const canvas =
    outputCanvas ?? (typeof document !== 'undefined' ? document.createElement('canvas') : null);
  if (!canvas) {
    throw new Error('Export canvas surface is unavailable.');
  }

  const ctx = canvas.getContext?.('2d');
  if (!ctx || typeof ctx.drawImage !== 'function') {
    throw new Error('Unable to initialize the Meme Challenge export canvas.');
  }

  const theme = MEME_FRAME_THEME_CONFIGS[frameTheme] ?? MEME_FRAME_THEME_CONFIGS.blush_stationery;
  const geometry = computeMemeLayoutGeometry({ shotCount: shots.length, layout });
  const requestedMime = SUPPORTED_MIMES.has(mimeType) ? mimeType : DEFAULT_MIME;
  const useNativeFilter = supportsCanvasFilter(ctx);
  const photoBadgeLabel = playersMode === 'duo' ? 'US' : 'ME';

  canvas.width = geometry.width;
  canvas.height = geometry.height;

  ctx.save?.();
  try {
    if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    // Base backdrop
    ctx.fillStyle = theme.canvasBg;
    ctx.fillRect?.(0, 0, geometry.width, geometry.height);

    // Header band
    ctx.fillStyle = theme.bandBg;
    ctx.fillRect?.(0, 0, geometry.width, geometry.headerHeight);
    ctx.fillStyle = theme.border;
    ctx.fillRect?.(0, geometry.headerHeight - 4, geometry.width, 4);

    // Footer band
    const footerY = geometry.height - geometry.footerHeight;
    ctx.fillStyle = theme.bandBg;
    ctx.fillRect?.(0, footerY, geometry.width, geometry.footerHeight);
    ctx.fillStyle = theme.border;
    ctx.fillRect?.(0, footerY, geometry.width, 4);

    if (theme.sprockets) {
      drawFilmSprockets(ctx, geometry.width, geometry.height, '#3B3B42');
    } else if (frameTheme === 'blush_stationery') {
      const headerCy = geometry.headerHeight / 2;
      const footerCy = footerY + geometry.footerHeight / 2;
      drawFourPointSparkle(ctx, 48, headerCy, 12, theme.badgeMemeBg, theme.border);
      drawFourPointSparkle(ctx, geometry.width - 48, headerCy, 12, theme.badgeMemeBg, theme.border);
      drawFourPointSparkle(ctx, 48, footerCy, 10, theme.badgeMemeBg, theme.border);
      drawFourPointSparkle(ctx, geometry.width - 48, footerCy, 10, theme.badgeMemeBg, theme.border);
    }

    // Header title
    const headerTitle =
      playersMode === 'duo'
        ? 'PhotoStudio · Duo Meme Challenge'
        : 'PhotoStudio · Meme Challenge';
    drawClampedText(ctx, headerTitle, geometry.width / 2, geometry.headerHeight / 2, geometry.width - 140, {
      align: 'center',
      font: `900 ${geometry.width >= 1400 ? 40 : 36}px ${CANVAS_FONT_FAMILY}`,
      color: theme.ink,
    });

    if (showCaptions && geometry.columnHeaderRects) {
      const { meme: memeColRect, photo: photoColRect } = geometry.columnHeaderRects;
      const pillY = Math.round(memeColRect.y + (memeColRect.h - 38) / 2);
      drawBadgePill(ctx, {
        x: memeColRect.x,
        y: pillY,
        centeredInW: memeColRect.w,
        minWidth: 112,
        text: 'MEME',
        bg: theme.badgeMemeBg,
        ink: theme.badgeMemeInk,
        border: theme.border,
      });
      drawBadgePill(ctx, {
        x: photoColRect.x,
        y: pillY,
        centeredInW: photoColRect.w,
        minWidth: 112,
        text: photoBadgeLabel,
        bg: theme.badgePhotoBg,
        ink: theme.badgePhotoInk,
        border: theme.border,
      });
    }

    let filterAppliedVia = 'none';
    const slotRadius = geometry.slotRadius ?? 20;

    for (const slot of geometry.slots) {
      const shot = shots[slot.index];
      if (!shot) {
        continue;
      }

      if (slot.cardRect) {
        fillRoundedBox(
          ctx,
          slot.cardRect.x,
          slot.cardRect.y,
          slot.cardRect.w,
          slot.cardRect.h,
          24,
          theme.cardBg,
          theme.border,
          4
        );
      }

      // Draw reference meme (never filtered)
      drawMemeImageInSlot(ctx, shot.memeImage, slot.memeRect, theme, slotRadius);

      // Draw user recreation (filtered with active booth preset + intensity)
      const applied = drawUserPhotoInSlot(ctx, shot.rawCanvas, slot.photoRect, theme, {
        presetId,
        intensity,
        useNativeFilter,
        createScratchCanvas,
        slotRadius,
      });
      if (applied !== 'none') {
        filterAppliedVia = applied;
      }

      if (showCaptions) {
        if (geometry.columnHeaderRects) {
          drawBadgePill(ctx, {
            x: slot.memeRect.x + 12,
            y: slot.memeRect.y + 12,
            minWidth: 56,
            text: `#${slot.index + 1}`,
            bg: theme.badgeMemeBg,
            ink: theme.badgeMemeInk,
            border: theme.border,
          });
        } else {
          const prefix = shots.length > 1 ? `#${slot.index + 1} ` : '';
          const isCompactSlot = slot.memeRect.w < 360 || slot.memeRect.h < 360;
          const badgeInset = isCompactSlot ? 10 : 12;
          const pillH = isCompactSlot ? 32 : 38;
          drawBadgePill(ctx, {
            x: slot.memeRect.x + badgeInset,
            y: slot.memeRect.y + badgeInset,
            text: `${prefix}MEME`,
            bg: theme.badgeMemeBg,
            ink: theme.badgeMemeInk,
            border: theme.border,
            compact: isCompactSlot,
          });
          drawBadgePill(ctx, {
            x: slot.photoRect.x + badgeInset,
            y: slot.photoRect.y + slot.photoRect.h - pillH - badgeInset,
            text: `${prefix}${photoBadgeLabel}`,
            bg: theme.badgePhotoBg,
            ink: theme.badgePhotoInk,
            border: theme.border,
            compact: isCompactSlot,
          });
        }

        const captionTitle = shot.meme?.title || `Pose #${slot.index + 1}`;
        const captionText = shots.length > 1 ? `#${slot.index + 1} · ${captionTitle}` : captionTitle;
        drawClampedText(
          ctx,
          captionText,
          slot.captionRect.x + slot.captionRect.w / 2,
          slot.captionRect.y + slot.captionRect.h / 2,
          slot.captionRect.w - 16,
          {
            align: 'center',
            font: `800 ${geometry.layout === 'side_by_side' && shots.length >= 4 ? 24 : 28}px ${CANVAS_FONT_FAMILY}`,
            color: theme.ink,
          }
        );
      }
    }

    // Footer stamp
    const footerSummary = `${playersMode === 'duo' ? 'Duo Mode' : 'Solo Mode'} · ${
      shots.length === 1 ? 'Single Shot' : `${shots.length}-Shot Strip`
    } · ${formatStampDate(now)}`;
    drawClampedText(
      ctx,
      footerSummary,
      geometry.width / 2,
      footerY + geometry.footerHeight / 2,
      geometry.width - 120,
      {
        align: 'center',
        font: `800 24px ${CANVAS_FONT_FAMILY}`,
        color: theme.mutedInk,
      }
    );

    // Outer frame ink border
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 8;
    ctx.strokeRect?.(4, 4, geometry.width - 8, geometry.height - 8);

    const blob = await canvasToBlob(canvas, requestedMime, quality);
    const resolvedMime = blob.type && SUPPORTED_MIMES.has(blob.type) ? blob.type : requestedMime;
    const resolvedExt = extensionForMime(resolvedMime);
    const resolvedFilename = filename
      ? filename.replace(/\.[^.]+$/, `.${resolvedExt}`)
      : formatMemeChallengeFilename({
          playersMode,
          shotCount: shots.length,
          extension: resolvedExt,
          now,
        });

    return {
      blob,
      width: geometry.width,
      height: geometry.height,
      layout: geometry.layout,
      filename: resolvedFilename,
      mimeType: resolvedMime,
      filterAppliedVia,
    };
  } finally {
    if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    ctx.restore?.();
  }
}
