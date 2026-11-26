/** Canonical pixel dimensions for Studio Editor quick size presets (SIZE-02). */
export const RESIZE_PRESET_DIMENSIONS = {
  original: null,
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '4:3': { width: 1600, height: 1200 },
  passport: { width: 600, height: 600 },
};

/** Computes target pixel dimensions from presets, scale %, or aspect-locked width/height edits. */
export function computeResizedDimensions({
  sourceWidth = 1280,
  sourceHeight = 720,
  targetWidth,
  targetHeight,
  scalePercent,
  lockAspect = true,
  changedAxis = 'width',
  preset = null,
}) {
  const srcW = Math.max(16, Number(sourceWidth) || 1280);
  const srcH = Math.max(16, Number(sourceHeight) || 720);

  if (preset && preset !== 'original' && RESIZE_PRESET_DIMENSIONS[preset]) {
    return { ...RESIZE_PRESET_DIMENSIONS[preset] };
  }
  if (preset === 'original') {
    return { width: srcW, height: srcH };
  }

  if (scalePercent !== undefined && scalePercent !== null) {
    const pct = Math.min(200, Math.max(10, Number(scalePercent) || 100));
    return {
      width: Math.max(16, Math.round((srcW * pct) / 100)),
      height: Math.max(16, Math.round((srcH * pct) / 100)),
    };
  }

  let nextW = Math.max(16, Math.round(Number(targetWidth) || srcW));
  let nextH = Math.max(16, Math.round(Number(targetHeight) || srcH));

  if (lockAspect) {
    if (changedAxis === 'height') {
      nextW = Math.max(16, Math.round((nextH * srcW) / srcH));
    } else {
      nextH = Math.max(16, Math.round((nextW * srcH) / srcW));
    }
  }

  return { width: nextW, height: nextH };
}

function defaultSyntheticEncoder({ width, height, quality, format }) {
  const factor = format === 'image/jpeg' ? 0.24 : 0.19;
  const approxBytes = Math.max(
    1024,
    Math.round(width * height * factor * Math.max(0.12, quality))
  );
  return Promise.resolve(new Blob([new Uint8Array(approxBytes)], { type: format }));
}

/**
 * Runs binary-search quality + optional 0.85x auto-scale downsampling until output is <= targetKb * 1024.
 */
export async function compressToTargetKb({
  sourceBytes = 0,
  targetWidth = 1280,
  targetHeight = 720,
  targetKb = 100,
  format = 'image/webp',
  autoScale = true,
  encodeFn = defaultSyntheticEncoder,
}) {
  const safeTargetKb = Math.max(5, Number(targetKb) || 100);
  const targetBytes = safeTargetKb * 1024;
  let scale = 1;
  const maxSteps = autoScale ? 6 : 1;

  let chosen = null;
  for (let step = 0; step < maxSteps; step += 1) {
    const w = Math.max(16, Math.round(targetWidth * scale));
    const h = Math.max(16, Math.round(targetHeight * scale));

    let low = 0.15;
    let high = 0.95;
    let bestAtScale = null;
    let smallestAtScale = null;

    for (let iter = 0; iter < 7; iter += 1) {
      const mid = Number(((low + high) / 2).toFixed(3));
      const blob = await encodeFn({ width: w, height: h, quality: mid, format });
      const sizeBytes = blob?.size ?? 0;

      if (!smallestAtScale || sizeBytes < smallestAtScale.sizeBytes) {
        smallestAtScale = { blob, sizeBytes, quality: mid, width: w, height: h };
      }

      if (sizeBytes <= targetBytes) {
        bestAtScale = { blob, sizeBytes, quality: mid, width: w, height: h };
        low = mid + 0.01;
      } else {
        high = mid - 0.01;
      }
    }

    if (bestAtScale) {
      chosen = bestAtScale;
      break;
    }
    chosen = smallestAtScale;
    scale *= 0.85;
  }

  const savingsPercent =
    sourceBytes > 0
      ? Math.max(0, Math.round(((sourceBytes - chosen.sizeBytes) / sourceBytes) * 100))
      : 0;

  return {
    ...chosen,
    targetBytes,
    withinTarget: chosen.sizeBytes <= targetBytes,
    savingsPercent,
  };
}
