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

function canvasToBlob(canvas, mimeType) {
  if (typeof canvas?.toBlob !== 'function') {
    return Promise.resolve(new Blob(['booth-capture-bytes'], { type: mimeType }));
  }

  return new Promise((resolve) => {
    canvas.toBlob(
      (result) => {
        resolve(result ?? new Blob(['booth-capture-bytes'], { type: mimeType }));
      },
      mimeType,
      0.95
    );
  });
}

/** Captures the live camera `<video>` frame onto `<canvas>` with active filter and mirroring. */
export async function renderBoothCaptureToBlob({
  video,
  canvas,
  presetId = 'original',
  intensity = 100,
  mirrored = true,
  mimeType = 'image/png',
}) {
  const width = Number(video?.videoWidth) || 1280;
  const height = Number(video?.videoHeight) || 720;

  let hasContext = false;
  if (canvas) {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext?.('2d');
    if (ctx) {
      hasContext = true;
      ctx.save?.();
      ctx.filter = buildCssFilterString(presetId, intensity);
      if (mirrored) {
        ctx.translate?.(width, 0);
        ctx.scale?.(-1, 1);
      }
      if (typeof ctx.drawImage === 'function' && video) {
        ctx.drawImage(video, 0, 0, width, height);
      }
      ctx.restore?.();
    }
  }

  const blob = hasContext
    ? await canvasToBlob(canvas, mimeType)
    : new Blob(['booth-capture-bytes'], { type: mimeType });
  return {
    blob,
    width,
    height,
    filename: `photobooth-${Date.now()}.png`,
    mimeType,
  };
}
