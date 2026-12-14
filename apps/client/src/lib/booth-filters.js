/** Clamps a Photo Booth filter intensity percentage to `[0, 100]`. */
export function clampFilterIntensity(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return 100;
  }
  return Math.min(100, Math.max(0, numeric));
}

/** Builds a CSS / Canvas2D filter string for a given preset ID and intensity (`0–100%`). */
export function buildCssFilterString(presetId = 'original', intensityPercent = 100) {
  const t = clampFilterIntensity(intensityPercent) / 100;
  if (presetId === 'original' || t === 0) {
    return 'none';
  }

  switch (presetId) {
    case 'vivid':
      return `saturate(${(1 + 0.55 * t).toFixed(2)}) contrast(${(1 + 0.15 * t).toFixed(2)})`;
    case 'warm':
      return `sepia(${(0.32 * t).toFixed(2)}) saturate(${(1 + 0.25 * t).toFixed(2)}) brightness(${(1 + 0.04 * t).toFixed(2)})`;
    case 'cool':
      return `hue-rotate(${Math.round(18 * t)}deg) saturate(${(1 + 0.1 * t).toFixed(2)}) brightness(${(1 + 0.03 * t).toFixed(2)})`;
    case 'vintage':
      return `sepia(${(0.5 * t).toFixed(2)}) contrast(${(1 - 0.08 * t).toFixed(2)}) brightness(${(1 + 0.05 * t).toFixed(2)}) saturate(${(1 - 0.15 * t).toFixed(2)})`;
    case 'retro_film':
      return `contrast(${(1 + 0.22 * t).toFixed(2)}) sepia(${(0.28 * t).toFixed(2)}) saturate(${(1 - 0.2 * t).toFixed(2)})`;
    case 'bw':
      return `grayscale(${t.toFixed(2)}) contrast(${(1 + 0.12 * t).toFixed(2)})`;
    case 'sepia':
      return `sepia(${(0.9 * t).toFixed(2)}) contrast(${(1 + 0.05 * t).toFixed(2)})`;
    case 'high_contrast':
      return `contrast(${(1 + 0.48 * t).toFixed(2)}) brightness(${(1 - 0.03 * t).toFixed(2)})`;
    case 'soft_glow':
      return `brightness(${(1 + 0.1 * t).toFixed(2)}) contrast(${(1 - 0.08 * t).toFixed(2)}) saturate(${(1 + 0.12 * t).toFixed(2)})`;
    default:
      return 'none';
  }
}

function getPresetFilterOps(presetId, intensityPercent) {
  const t = clampFilterIntensity(intensityPercent) / 100;
  if (presetId === 'original' || t === 0) {
    return [];
  }

  switch (presetId) {
    case 'vivid':
      return [
        { type: 'saturate', value: 1 + 0.55 * t },
        { type: 'contrast', value: 1 + 0.15 * t },
      ];
    case 'warm':
      return [
        { type: 'sepia', value: 0.32 * t },
        { type: 'saturate', value: 1 + 0.25 * t },
        { type: 'brightness', value: 1 + 0.04 * t },
      ];
    case 'cool':
      return [
        { type: 'hueRotate', value: Math.round(18 * t) },
        { type: 'saturate', value: 1 + 0.1 * t },
        { type: 'brightness', value: 1 + 0.03 * t },
      ];
    case 'vintage':
      return [
        { type: 'sepia', value: 0.5 * t },
        { type: 'contrast', value: 1 - 0.08 * t },
        { type: 'brightness', value: 1 + 0.05 * t },
        { type: 'saturate', value: 1 - 0.15 * t },
      ];
    case 'retro_film':
      return [
        { type: 'contrast', value: 1 + 0.22 * t },
        { type: 'sepia', value: 0.28 * t },
        { type: 'saturate', value: 1 - 0.2 * t },
      ];
    case 'bw':
      return [
        { type: 'grayscale', value: t },
        { type: 'contrast', value: 1 + 0.12 * t },
      ];
    case 'sepia':
      return [
        { type: 'sepia', value: 0.9 * t },
        { type: 'contrast', value: 1 + 0.05 * t },
      ];
    case 'high_contrast':
      return [
        { type: 'contrast', value: 1 + 0.48 * t },
        { type: 'brightness', value: 1 - 0.03 * t },
      ];
    case 'soft_glow':
      return [
        { type: 'brightness', value: 1 + 0.1 * t },
        { type: 'contrast', value: 1 - 0.08 * t },
        { type: 'saturate', value: 1 + 0.12 * t },
      ];
    default:
      return [];
  }
}

/** Feature-detects native Canvas2D `ctx.filter` support (missing on older iOS/macOS Safari). */
export function supportsCanvasFilter(ctx) {
  if (!ctx || !('filter' in ctx)) {
    return false;
  }
  const previous = ctx.filter;
  try {
    ctx.filter = 'contrast(1.1)';
    const supported = typeof ctx.filter === 'string' && ctx.filter.includes('contrast');
    ctx.filter = previous ?? 'none';
    return supported;
  } catch {
    return false;
  }
}

function clampByte(value) {
  if (value <= 0) {
    return 0;
  }
  if (value >= 255) {
    return 255;
  }
  return Math.round(value);
}

/**
 * Software Canvas2D pixel-processing fallback matching W3C Filter Effects Level 1 matrices
 * when `ctx.filter` is unsupported (e.g., Safari < 18 / older iOS WebKit).
 */
export function applyPixelFilterFallback(ctx, width, height, presetId = 'original', intensityPercent = 100) {
  const ops = getPresetFilterOps(presetId, intensityPercent);
  if (ops.length === 0) {
    return true;
  }
  if (
    !ctx ||
    typeof ctx.getImageData !== 'function' ||
    typeof ctx.putImageData !== 'function'
  ) {
    return false;
  }

  let imageData;
  try {
    imageData = ctx.getImageData(0, 0, width, height);
  } catch {
    return false;
  }

  const data = imageData?.data;
  if (!data || data.length < 4) {
    return false;
  }

  const preparedOps = ops.map((op) => {
    if (op.type === 'hueRotate') {
      const rad = (op.value * Math.PI) / 180;
      return { type: 'hueRotate', cos: Math.cos(rad), sin: Math.sin(rad) };
    }
    return op;
  });

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    for (let j = 0; j < preparedOps.length; j += 1) {
      const op = preparedOps[j];
      if (op.type === 'brightness') {
        r *= op.value;
        g *= op.value;
        b *= op.value;
      } else if (op.type === 'contrast') {
        r = (r - 128) * op.value + 128;
        g = (g - 128) * op.value + 128;
        b = (b - 128) * op.value + 128;
      } else if (op.type === 'saturate') {
        const s = op.value;
        const nr = r * (0.213 + 0.787 * s) + g * (0.715 - 0.715 * s) + b * (0.072 - 0.072 * s);
        const ng = r * (0.213 - 0.213 * s) + g * (0.715 + 0.285 * s) + b * (0.072 - 0.072 * s);
        const nb = r * (0.213 - 0.213 * s) + g * (0.715 - 0.715 * s) + b * (0.072 + 0.928 * s);
        r = nr;
        g = ng;
        b = nb;
      } else if (op.type === 'sepia') {
        const inv = 1 - op.value;
        const nr = r * (0.393 + 0.607 * inv) + g * (0.769 - 0.769 * inv) + b * (0.189 - 0.189 * inv);
        const ng = r * (0.349 - 0.349 * inv) + g * (0.686 + 0.314 * inv) + b * (0.168 - 0.168 * inv);
        const nb = r * (0.272 - 0.272 * inv) + g * (0.534 - 0.534 * inv) + b * (0.131 + 0.869 * inv);
        r = nr;
        g = ng;
        b = nb;
      } else if (op.type === 'grayscale') {
        const inv = 1 - op.value;
        const nr = r * (0.2126 + 0.7874 * inv) + g * (0.7152 - 0.7152 * inv) + b * (0.0722 - 0.0722 * inv);
        const ng = r * (0.2126 - 0.2126 * inv) + g * (0.7152 + 0.2848 * inv) + b * (0.0722 - 0.0722 * inv);
        const nb = r * (0.2126 - 0.2126 * inv) + g * (0.7152 - 0.7152 * inv) + b * (0.0722 + 0.9278 * inv);
        r = nr;
        g = ng;
        b = nb;
      } else if (op.type === 'hueRotate') {
        const { cos, sin } = op;
        const nr =
          r * (0.213 + cos * 0.787 - sin * 0.213) +
          g * (0.715 - cos * 0.715 - sin * 0.715) +
          b * (0.072 - cos * 0.072 + sin * 0.928);
        const ng =
          r * (0.213 - cos * 0.213 + sin * 0.143) +
          g * (0.715 + cos * 0.285 + sin * 0.14) +
          b * (0.072 - cos * 0.072 - sin * 0.283);
        const nb =
          r * (0.213 - cos * 0.213 - sin * 0.787) +
          g * (0.715 - cos * 0.715 + sin * 0.715) +
          b * (0.072 + cos * 0.928 + sin * 0.072);
        r = nr;
        g = ng;
        b = nb;
      }
    }

    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
  }

  ctx.putImageData(imageData, 0, 0);
  return true;
}

const DEFAULT_BOOTH_MIME_TYPE = 'image/jpeg';
const DEFAULT_BOOTH_QUALITY = 0.92;
const SUPPORTED_BOOTH_MIMES = new Set(['image/jpeg', 'image/webp', 'image/png']);

function extensionForMime(mimeType) {
  switch (mimeType) {
    case 'image/webp':
      return 'webp';
    case 'image/png':
      return 'png';
    case 'image/jpeg':
    default:
      return 'jpg';
  }
}

function normalizeBoothMimeType(mimeType) {
  return SUPPORTED_BOOTH_MIMES.has(mimeType) ? mimeType : DEFAULT_BOOTH_MIME_TYPE;
}

/** Formats a readable local-time Photo Booth filename (`photostudio-YYYY-MM-DD-HHmm.ext`). */
export function formatBoothFilename(extension = 'jpg', now = new Date()) {
  const date = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const safeExt = String(extension || 'jpg').replace(/^\.+/, '') || 'jpg';
  return `photostudio-${yyyy}-${mm}-${dd}-${hh}${min}.${safeExt}`;
}

function canvasToBlob(canvas, mimeType, quality = DEFAULT_BOOTH_QUALITY) {
  if (typeof canvas?.toBlob !== 'function') {
    return Promise.reject(
      new Error('Browser image encoding is unavailable for Photo Booth capture.')
    );
  }

  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (result) => {
          if (!(result instanceof Blob) || result.size === 0) {
            reject(new Error('Unable to encode captured photo. Please try capturing again.'));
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
          : new Error('Unable to encode captured photo. Please try capturing again.')
      );
    }
  });
}

/**
 * Computes a centered source crop matching CSS `object-cover` for a given viewfinder aspect ratio.
 * Returns the full source frame when `targetAspectRatio` is omitted, invalid, or already matches.
 */
export function computeCoverCropRect(sourceWidth, sourceHeight, targetAspectRatio) {
  if (
    !Number.isFinite(targetAspectRatio) ||
    targetAspectRatio <= 0 ||
    Math.abs(sourceWidth / sourceHeight - targetAspectRatio) < 0.001
  ) {
    return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight };
  }

  const sourceAspect = sourceWidth / sourceHeight;
  if (sourceAspect > targetAspectRatio) {
    const sw = Math.max(1, Math.round(sourceHeight * targetAspectRatio));
    const sx = Math.floor((sourceWidth - sw) / 2);
    return { sx, sy: 0, sw, sh: sourceHeight };
  }

  const sh = Math.max(1, Math.round(sourceWidth / targetAspectRatio));
  const sy = Math.floor((sourceHeight - sh) / 2);
  return { sx: 0, sy, sw: sourceWidth, sh };
}

/**
 * Captures the unfiltered, mirrored, WYSIWYG-cropped camera frame onto `rawCanvas`
 * so filters and intensity can be switched non-destructively after capture.
 * The source can be a live video or a canvas holding a frozen video frame.
 */
export function captureRawBoothFrame({
  video,
  rawCanvas,
  mirrored = true,
  targetAspectRatio = null,
}) {
  if (!video) {
    throw new Error('Camera preview is not ready yet. Wait a moment and try again.');
  }

  const sourceWidth = Number(video.videoWidth ?? video.width);
  const sourceHeight = Number(video.videoHeight ?? video.height);
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    throw new Error(
      'Camera frame is not ready yet. Wait a moment for the live preview to appear, then try again.'
    );
  }

  if (!rawCanvas) {
    throw new Error('Capture surface is unavailable. Reload and try again.');
  }

  const ctx = rawCanvas.getContext?.('2d');
  if (!ctx || typeof ctx.drawImage !== 'function') {
    throw new Error('Unable to initialize the camera capture canvas in this browser.');
  }

  const { sx, sy, sw, sh } = computeCoverCropRect(
    sourceWidth,
    sourceHeight,
    targetAspectRatio
  );
  const isCropped = sx !== 0 || sy !== 0 || sw !== sourceWidth || sh !== sourceHeight;

  rawCanvas.width = sw;
  rawCanvas.height = sh;

  ctx.save?.();
  try {
    if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    if (mirrored) {
      ctx.translate?.(sw, 0);
      ctx.scale?.(-1, 1);
    }
    if (isCropped) {
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
    } else {
      ctx.drawImage(video, 0, 0, sw, sh);
    }
  } finally {
    ctx.restore?.();
  }

  return { width: sw, height: sh };
}

/**
 * Re-renders a previously captured raw frame canvas through a filter preset + intensity
 * and encodes the resulting Blob without needing the live camera stream.
 */
export async function renderFilteredCanvasToBlob({
  sourceCanvas,
  outputCanvas,
  presetId = 'original',
  intensity = 100,
  mimeType = DEFAULT_BOOTH_MIME_TYPE,
  quality = DEFAULT_BOOTH_QUALITY,
  filename = null,
}) {
  const width = Number(sourceCanvas?.width);
  const height = Number(sourceCanvas?.height);
  if (!sourceCanvas || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Captured frame is no longer available. Please take another photo.');
  }

  if (!outputCanvas) {
    throw new Error('Capture surface is unavailable. Reload and try again.');
  }

  const ctx = outputCanvas.getContext?.('2d');
  if (!ctx || typeof ctx.drawImage !== 'function') {
    throw new Error('Unable to initialize the camera capture canvas in this browser.');
  }

  const requestedMime = normalizeBoothMimeType(mimeType);
  const filterString = buildCssFilterString(presetId, intensity);
  const hasFilter = filterString !== 'none';
  const useNativeFilter = hasFilter && supportsCanvasFilter(ctx);
  let filterAppliedVia = hasFilter ? 'native' : 'none';

  outputCanvas.width = width;
  outputCanvas.height = height;

  ctx.save?.();
  try {
    if (requestedMime === 'image/jpeg' && typeof ctx.fillRect === 'function') {
      ctx.fillStyle = '#1E1E20';
      ctx.fillRect(0, 0, width, height);
    }
    if (useNativeFilter) {
      ctx.filter = filterString;
    } else if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    ctx.drawImage(sourceCanvas, 0, 0, width, height);
  } finally {
    ctx.restore?.();
  }

  if (hasFilter && !useNativeFilter) {
    const applied = applyPixelFilterFallback(ctx, width, height, presetId, intensity);
    filterAppliedVia = applied ? 'pixel-fallback' : 'unsupported';
  }

  const blob = await canvasToBlob(outputCanvas, requestedMime, quality);
  const resolvedMime =
    blob.type && SUPPORTED_BOOTH_MIMES.has(blob.type) ? blob.type : requestedMime;
  const resolvedExt = extensionForMime(resolvedMime);
  const resolvedFilename = filename
    ? filename.replace(/\.[^.]+$/, `.${resolvedExt}`)
    : formatBoothFilename(resolvedExt);

  return {
    blob,
    width,
    height,
    filename: resolvedFilename,
    mimeType: resolvedMime,
    filterAppliedVia,
  };
}

/** Captures the live camera `<video>` frame onto `<canvas>` with active filter, mirroring, and WYSIWYG cover crop. */
export async function renderBoothCaptureToBlob({
  video,
  canvas,
  presetId = 'original',
  intensity = 100,
  mirrored = true,
  mimeType = DEFAULT_BOOTH_MIME_TYPE,
  quality = DEFAULT_BOOTH_QUALITY,
  targetAspectRatio = null,
}) {
  if (!video) {
    throw new Error('Camera preview is not ready yet. Wait a moment and try again.');
  }

  const sourceWidth = Number(video.videoWidth);
  const sourceHeight = Number(video.videoHeight);
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    throw new Error(
      'Camera frame is not ready yet. Wait a moment for the live preview to appear, then try again.'
    );
  }

  if (!canvas) {
    throw new Error('Capture surface is unavailable. Reload and try again.');
  }

  const ctx = canvas.getContext?.('2d');
  if (!ctx || typeof ctx.drawImage !== 'function') {
    throw new Error('Unable to initialize the camera capture canvas in this browser.');
  }

  const { sx, sy, sw, sh } = computeCoverCropRect(
    sourceWidth,
    sourceHeight,
    targetAspectRatio
  );
  const isCropped = sx !== 0 || sy !== 0 || sw !== sourceWidth || sh !== sourceHeight;

  const requestedMime = normalizeBoothMimeType(mimeType);
  const filterString = buildCssFilterString(presetId, intensity);
  const hasFilter = filterString !== 'none';
  const useNativeFilter = hasFilter && supportsCanvasFilter(ctx);
  let filterAppliedVia = hasFilter ? 'native' : 'none';

  canvas.width = sw;
  canvas.height = sh;

  ctx.save?.();
  try {
    if (requestedMime === 'image/jpeg' && typeof ctx.fillRect === 'function') {
      ctx.fillStyle = '#1E1E20';
      ctx.fillRect(0, 0, sw, sh);
    }
    if (useNativeFilter) {
      ctx.filter = filterString;
    } else if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    if (mirrored) {
      ctx.translate?.(sw, 0);
      ctx.scale?.(-1, 1);
    }
    if (isCropped) {
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
    } else {
      ctx.drawImage(video, 0, 0, sw, sh);
    }
  } finally {
    ctx.restore?.();
  }

  if (hasFilter && !useNativeFilter) {
    const applied = applyPixelFilterFallback(ctx, sw, sh, presetId, intensity);
    filterAppliedVia = applied ? 'pixel-fallback' : 'unsupported';
  }

  const blob = await canvasToBlob(canvas, requestedMime, quality);
  const resolvedMime =
    blob.type && SUPPORTED_BOOTH_MIMES.has(blob.type) ? blob.type : requestedMime;

  return {
    blob,
    width: sw,
    height: sh,
    filename: formatBoothFilename(extensionForMime(resolvedMime)),
    mimeType: resolvedMime,
    filterAppliedVia,
  };
}
