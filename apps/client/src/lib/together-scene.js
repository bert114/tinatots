import {
  TOGETHER_DEFAULT_HOST_TRANSFORM,
  TOGETHER_TRANSFORM_LIMITS,
} from '@photostudio/shared';
import { buildCssFilterString } from './booth-filters';

export const TOGETHER_STAGE_WIDTH = 1200;
export const TOGETHER_STAGE_HEIGHT = 800;

export const TOGETHER_SCENE_PALETTES = Object.freeze({
  cozy_cafe: {
    id: 'cozy_cafe',
    label: 'Cozy Café',
    skyTop: '#F9DFC4',
    skyBottom: '#F3CC97',
    accent: '#C43670',
    floor: '#C98A63',
    detail: '#6B1B3D',
  },
  sunset_beach: {
    id: 'sunset_beach',
    label: 'Sunset Beach',
    skyTop: '#F79D7E',
    skyBottom: '#F8D49A',
    accent: '#D95B43',
    floor: '#E5B97E',
    detail: '#6B1B3D',
  },
  cherry_blossom_garden: {
    id: 'cherry_blossom_garden',
    label: 'Cherry Blossom Garden',
    skyTop: '#FBD9E5',
    skyBottom: '#FBF4EB',
    accent: '#C43670',
    floor: '#9FD3A8',
    detail: '#6B1B3D',
  },
  romantic_evening_sky: {
    id: 'romantic_evening_sky',
    label: 'Romantic Evening Sky',
    skyTop: '#3B2C5A',
    skyBottom: '#9B5672',
    accent: '#F3CC97',
    floor: '#291D42',
    detail: '#FBF4EB',
  },
  classic_photo_studio: {
    id: 'classic_photo_studio',
    label: 'Classic Photo Studio',
    skyTop: '#F5ECE2',
    skyBottom: '#E9DCD0',
    accent: '#C43670',
    floor: '#D9C7B8',
    detail: '#6B1B3D',
  },
  cozy_living_room: {
    id: 'cozy_living_room',
    label: 'Cozy Living Room',
    skyTop: '#F6E4CF',
    skyBottom: '#EBC8A2',
    accent: '#C43670',
    floor: '#B98766',
    detail: '#6B1B3D',
  },
});

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(num * 1000) / 1000));
}

/** Clamps any partial transform into the shared Together Booth bounds. */
export function clampTogetherTransform(
  transform = TOGETHER_DEFAULT_HOST_TRANSFORM,
  fallback = TOGETHER_DEFAULT_HOST_TRANSFORM
) {
  return {
    x: clampNumber(
      transform?.x,
      TOGETHER_TRANSFORM_LIMITS.minX,
      TOGETHER_TRANSFORM_LIMITS.maxX,
      fallback.x
    ),
    y: clampNumber(
      transform?.y,
      TOGETHER_TRANSFORM_LIMITS.minY,
      TOGETHER_TRANSFORM_LIMITS.maxY,
      fallback.y
    ),
    scale: clampNumber(
      transform?.scale,
      TOGETHER_TRANSFORM_LIMITS.minScale,
      TOGETHER_TRANSFORM_LIMITS.maxScale,
      fallback.scale
    ),
    mirrored: Boolean(transform?.mirrored ?? fallback.mirrored),
  };
}

/** Applies a viewport pointer drag delta (in CSS px) onto a clamped normalized transform (`TOG-06`). */
export function applyPointerDragToTransform(
  startTransform = TOGETHER_DEFAULT_HOST_TRANSFORM,
  {
    dxPx = 0,
    dyPx = 0,
    stageWidthPx = TOGETHER_STAGE_WIDTH,
    stageHeightPx = TOGETHER_STAGE_HEIGHT,
  } = {}
) {
  const safeW = Math.max(1, Number(stageWidthPx) || TOGETHER_STAGE_WIDTH);
  const safeH = Math.max(1, Number(stageHeightPx) || TOGETHER_STAGE_HEIGHT);
  const baseX = Number(startTransform?.x) || 0;
  const baseY = Number(startTransform?.y) || 0;
  return clampTogetherTransform(
    {
      ...startTransform,
      x: baseX + (Number(dxPx) || 0) / safeW,
      y: baseY + (Number(dyPx) || 0) / safeH,
    },
    startTransform
  );
}

/** Applies a two-finger pinch distance ratio onto a clamped participant scale (`TOG-06`). */
export function applyPinchScaleToTransform(
  startTransform = TOGETHER_DEFAULT_HOST_TRANSFORM,
  { startDistancePx = 0, currentDistancePx = 0 } = {}
) {
  const startDist = Number(startDistancePx);
  const currDist = Number(currentDistancePx);
  if (!Number.isFinite(startDist) || startDist <= 0 || !Number.isFinite(currDist) || currDist <= 0) {
    return clampTogetherTransform(startTransform, startTransform);
  }
  const baseScale = Number(startTransform?.scale) || 1;
  return clampTogetherTransform(
    {
      ...startTransform,
      scale: baseScale * (currDist / startDist),
    },
    startTransform
  );
}

/**
 * Computes fixed logical scene coordinates (`1200x800` default) for one participant,
 * preserving left/right placement and center overlap regardless of viewport orientation.
 */
export function computeParticipantStageBox(
  transform,
  stageWidth = TOGETHER_STAGE_WIDTH,
  stageHeight = TOGETHER_STAGE_HEIGHT
) {
  const clamped = clampTogetherTransform(transform);
  const baseWidth = stageWidth * 0.44;
  const baseHeight = stageHeight * 0.72;
  const width = Math.round(baseWidth * clamped.scale);
  const height = Math.round(baseHeight * clamped.scale);
  const cx = Math.round(stageWidth * (0.5 + clamped.x));
  const cy = Math.round(stageHeight * (0.58 + clamped.y));
  const left = Math.round(cx - width / 2);
  const top = Math.round(cy - height / 2);
  const right = left + width;
  const bottom = top + height;
  const centerLineX = stageWidth / 2;

  return {
    cx,
    cy,
    width,
    height,
    left,
    top,
    right,
    bottom,
    mirrored: clamped.mirrored,
    overlapCenter: left <= centerLineX && right >= centerLineX,
  };
}

/** Fits the full continuous 3:2 scene inside any portrait or landscape viewport without cropping. */
export function fitStageToViewport(
  viewportWidth,
  viewportHeight,
  stageWidth = TOGETHER_STAGE_WIDTH,
  stageHeight = TOGETHER_STAGE_HEIGHT
) {
  const safeW = Math.max(1, Number(viewportWidth) || stageWidth);
  const safeH = Math.max(1, Number(viewportHeight) || stageHeight);
  const scale = Math.min(safeW / stageWidth, safeH / stageHeight);
  return {
    width: Math.floor(stageWidth * scale),
    height: Math.floor(stageHeight * scale),
    scale,
  };
}

function getDrawableDimensions(drawable) {
  const width = Number(drawable?.naturalWidth || drawable?.videoWidth || drawable?.width || 0);
  const height = Number(drawable?.naturalHeight || drawable?.videoHeight || drawable?.height || 0);
  return { width, height };
}

function drawParticipantCutout(
  ctx,
  slot,
  role,
  stageWidth,
  stageHeight,
  palette,
  cutoutDrawable = null
) {
  const box = computeParticipantStageBox(slot.transform, stageWidth, stageHeight);
  ctx.save();
  ctx.translate(box.cx, box.cy);
  if (box.mirrored) {
    ctx.scale(-1, 1);
  }

  const headRadius = Math.round(box.width * 0.17);
  const bodyWidth = Math.round(box.width * 0.46);
  const bodyHeight = Math.round(box.height * 0.46);

  const canRenderCutout =
    Boolean(cutoutDrawable) &&
    slot.cameraState !== 'off' &&
    slot.cameraState !== 'paused_error';

  if (canRenderCutout) {
    const { width: srcW, height: srcH } = getDrawableDimensions(cutoutDrawable);
    if (srcW > 0 && srcH > 0) {
      const fitScale = Math.min(box.width / srcW, box.height / srcH);
      const drawW = Math.round(srcW * fitScale);
      const drawH = Math.round(srcH * fitScale);
      ctx.drawImage(
        cutoutDrawable,
        -Math.round(drawW / 2),
        -Math.round(drawH / 2),
        drawW,
        drawH
      );
      ctx.restore();
      return;
    }
  }

  if (slot.cameraState === 'sharing') {
    ctx.fillStyle = role === 'host' ? '#C43670' : '#6B1B3D';
    ctx.beginPath();
    ctx.arc(0, -Math.round(box.height * 0.16), headRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(
      -Math.round(bodyWidth / 2),
      -Math.round(box.height * 0.02),
      bodyWidth,
      bodyHeight,
      Math.round(bodyWidth * 0.35)
    );
    ctx.fill();
  } else {
    ctx.strokeStyle = palette.detail;
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(
      -Math.round(bodyWidth / 2),
      -Math.round(box.height * 0.28),
      bodyWidth,
      Math.round(box.height * 0.62)
    );
  }

  ctx.restore();
}

function drawHeartShape(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const topY = cy - size * 0.25;
  ctx.moveTo?.(cx, topY + size * 0.85);
  ctx.bezierCurveTo?.(cx - size, topY + size * 0.25, cx - size * 0.65, topY - size * 0.55, cx, topY);
  ctx.bezierCurveTo?.(cx + size * 0.65, topY - size * 0.55, cx + size, topY + size * 0.25, cx, topY + size * 0.85);
  ctx.fill?.();
  ctx.restore();
}

function drawSparkleShape(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo?.(cx, cy - size);
  ctx.lineTo?.(cx + size * 0.28, cy - size * 0.28);
  ctx.lineTo?.(cx + size, cy);
  ctx.lineTo?.(cx + size * 0.28, cy + size * 0.28);
  ctx.lineTo?.(cx, cy + size);
  ctx.lineTo?.(cx - size * 0.28, cy + size * 0.28);
  ctx.lineTo?.(cx - size, cy);
  ctx.lineTo?.(cx - size * 0.28, cy - size * 0.28);
  ctx.closePath?.();
  ctx.fill?.();
  ctx.restore();
}

/** Draws coordinated vector props anchored to active participant stage boxes (`TOG-14`). */
export function drawTogetherPropOverlay(ctx, propId, stage, width, height) {
  if (!ctx || !propId || propId === 'none' || !stage) {
    return;
  }
  const slots = [stage.host, stage.guest].filter(Boolean);
  for (const slot of slots) {
    const box = computeParticipantStageBox(slot.transform, width, height);
    if (propId === 'hearts_halo') {
      const haloY = Math.max(24, box.top + Math.round(box.height * 0.08));
      drawHeartShape(ctx, box.cx - Math.round(box.width * 0.14), haloY + 8, 16, '#F283AF');
      drawHeartShape(ctx, box.cx, haloY - 4, 20, '#C43670');
      drawHeartShape(ctx, box.cx + Math.round(box.width * 0.14), haloY + 8, 16, '#F283AF');
    } else if (propId === 'sparkle_stars') {
      const topY = Math.max(20, box.top + Math.round(box.height * 0.12));
      drawSparkleShape(ctx, box.cx - Math.round(box.width * 0.22), topY, 16, '#F3CC97');
      drawSparkleShape(ctx, box.cx + Math.round(box.width * 0.22), topY + 22, 14, '#FFFFFF');
      drawSparkleShape(ctx, box.cx, topY - 12, 12, '#F283AF');
    } else if (propId === 'blossom_petals') {
      ctx.save();
      ctx.fillStyle = '#FBD9E5';
      for (const offset of [-0.26, -0.09, 0.11, 0.26]) {
        const px = box.cx + Math.round(box.width * offset);
        const py = Math.max(18, box.top + Math.round(box.height * (0.1 + Math.abs(offset) * 0.25)));
        ctx.beginPath();
        ctx.ellipse?.(px, py, 11, 6, offset * 2.2, 0, Math.PI * 2);
        ctx.fill?.();
      }
      ctx.restore();
    } else if (propId === 'matching_shades') {
      ctx.save();
      ctx.translate(box.cx, box.top + Math.round(box.height * 0.25));
      if (box.mirrored) {
        ctx.scale(-1, 1);
      }
      const lensW = Math.max(24, Math.round(box.width * 0.13));
      const lensH = Math.max(14, Math.round(lensW * 0.56));
      const gap = Math.max(8, Math.round(lensW * 0.35));
      ctx.fillStyle = '#1E1E20';
      ctx.strokeStyle = '#F3CC97';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect?.(-gap / 2 - lensW, -lensH / 2, lensW, lensH, 6);
      ctx.roundRect?.(gap / 2, -lensH / 2, lensW, lensH, 6);
      ctx.fill?.();
      ctx.stroke?.();
      ctx.beginPath();
      ctx.moveTo?.(-gap / 2, -2);
      ctx.lineTo?.(gap / 2, -2);
      ctx.stroke?.();
      ctx.restore();
    }
  }
}

/** Draws crisp themed frame borders over live preview and finished captures (`TOG-14`). */
export function drawTogetherFrameOverlay(ctx, frameId, width, height) {
  if (!ctx || !frameId || frameId === 'none') {
    return;
  }
  ctx.save();
  ctx.setLineDash?.([]);
  if (frameId === 'blossom_border') {
    ctx.strokeStyle = '#FBF4EB';
    ctx.lineWidth = 28;
    ctx.strokeRect?.(14, 14, width - 28, height - 28);
    ctx.strokeStyle = '#C43670';
    ctx.lineWidth = 6;
    ctx.strokeRect?.(28, 28, width - 56, height - 56);
  } else if (frameId === 'polaroid_clean') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, 24);
    ctx.fillRect(0, height - 54, width, 54);
    ctx.fillRect(0, 0, 24, height);
    ctx.fillRect(width - 24, 0, 24, height);
    ctx.strokeStyle = '#E5D8CC';
    ctx.lineWidth = 2;
    ctx.strokeRect?.(24, 24, width - 48, height - 78);
  } else if (frameId === 'film_strip') {
    const rail = 34;
    ctx.fillStyle = '#1E1E20';
    ctx.fillRect(0, 0, rail, height);
    ctx.fillRect(width - rail, 0, rail, height);
    ctx.strokeStyle = '#1E1E20';
    ctx.lineWidth = 8;
    ctx.strokeRect?.(rail, 4, width - rail * 2, height - 8);
    ctx.fillStyle = '#FBF4EB';
    for (let y = 24; y < height - 24; y += 56) {
      ctx.fillRect(10, y, 14, 26);
      ctx.fillRect(width - 24, y, 14, 26);
    }
  } else if (frameId === 'evening_gold') {
    ctx.strokeStyle = '#3B2C5A';
    ctx.lineWidth = 24;
    ctx.strokeRect?.(12, 12, width - 24, height - 24);
    ctx.strokeStyle = '#F3CC97';
    ctx.lineWidth = 5;
    ctx.strokeRect?.(26, 26, width - 52, height - 52);
  }
  ctx.restore();
}

/** Renders the continuous Together Booth backdrop and both participants onto a Canvas2D context. */
export function renderTogetherSceneCanvas(
  ctx,
  {
    stage,
    width = TOGETHER_STAGE_WIDTH,
    height = TOGETHER_STAGE_HEIGHT,
    cutouts = {},
    includeFrame = true,
  } = {}
) {
  if (!ctx || !stage) {
    return;
  }

  const palette = TOGETHER_SCENE_PALETTES[stage.sceneId] ?? TOGETHER_SCENE_PALETTES.cozy_cafe;
  const cssFilter = buildCssFilterString(stage.filterId || 'original', 100);

  ctx.save();
  if ('filter' in ctx || typeof ctx.filter === 'string' || cssFilter !== 'none') {
    ctx.filter = cssFilter;
  }

  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, palette.skyTop);
  gradient.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = palette.floor;
  ctx.fillRect(0, Math.round(height * 0.72), width, Math.round(height * 0.28));

  ctx.fillStyle = palette.accent;
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.arc(Math.round(width * 0.5), Math.round(height * 0.42), Math.round(height * 0.24), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (stage.host) {
    drawParticipantCutout(ctx, stage.host, 'host', width, height, palette, cutouts?.host ?? null);
  }
  if (stage.guest) {
    drawParticipantCutout(ctx, stage.guest, 'guest', width, height, palette, cutouts?.guest ?? null);
  }

  ctx.restore();
  if ('filter' in ctx) {
    ctx.filter = 'none';
  }

  drawTogetherPropOverlay(ctx, stage.propId, stage, width, height);
  if (includeFrame) {
    drawTogetherFrameOverlay(ctx, stage.frameId, width, height);
  }
}

/** Loads an in-memory cutout `data:` URL into an HTMLImageElement, returning null if unavailable. */
export function loadCutoutDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/') || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/** Preloads all captured cutout snapshots for the current Together Booth shots. */
export async function preloadTogetherShotImages(stage) {
  const shots = Array.isArray(stage?.capture?.shots) ? stage.capture.shots : [];
  const entries = [];
  for (let index = 0; index < shots.length; index += 1) {
    const shot = shots[index];
    if (shot?.host?.snapshotDataUrl) {
      entries.push([`${index}:host`, loadCutoutDataUrl(shot.host.snapshotDataUrl)]);
    }
    if (shot?.guest?.snapshotDataUrl) {
      entries.push([`${index}:guest`, loadCutoutDataUrl(shot.guest.snapshotDataUrl)]);
    }
  }
  const resolved = await Promise.all(
    entries.map(async ([key, promise]) => [key, await promise])
  );
  const map = {};
  for (const [key, img] of resolved) {
    if (img) {
      map[key] = img;
    }
  }
  return map;
}

/** Returns clean output dimensions for a single photo (`1200x800`) or 3-shot vertical strip (`1200x2480`). */
export function getTogetherResultDimensions(shotCount = 1) {
  return Number(shotCount) === 3
    ? { width: TOGETHER_STAGE_WIDTH, height: 2480 }
    : { width: TOGETHER_STAGE_WIDTH, height: TOGETHER_STAGE_HEIGHT };
}

/**
 * Renders the finished Together Booth single photo or 3-shot vertical strip onto a Canvas2D context
 * with zero UI controls, labels, or countdown overlays (`TOG-05`, `TOG-09`).
 */
export function renderTogetherResultCanvas(ctx, { stage, shotImages = {} } = {}) {
  if (!ctx || !stage) {
    return;
  }

  const shots = Array.isArray(stage.capture?.shots) ? stage.capture.shots : [];
  const isStrip = Number(stage.shotCount) === 3;
  const { width, height } = getTogetherResultDimensions(stage.shotCount);

  if (!isStrip) {
    const shot = shots[0];
    const frameStage = {
      ...stage,
      host: stage.host
        ? {
            ...stage.host,
            cameraState: 'sharing',
            transform: shot?.host?.transform ?? stage.host.transform,
          }
        : null,
      guest: stage.guest
        ? {
            ...stage.guest,
            cameraState: 'sharing',
            transform: shot?.guest?.transform ?? stage.guest.transform,
          }
        : null,
    };
    renderTogetherSceneCanvas(ctx, {
      stage: frameStage,
      width,
      height,
      cutouts: {
        host: shotImages['0:host'] ?? null,
        guest: shotImages['0:guest'] ?? null,
      },
    });
    return;
  }

  const stripMatColors = {
    film_strip: '#1E1E20',
    polaroid_clean: '#FFFFFF',
    evening_gold: '#291D42',
  };
  ctx.fillStyle = stripMatColors[stage.frameId] ?? '#FBF4EB';
  ctx.fillRect(0, 0, width, height);

  const paddingX = 30;
  const paddingY = 60;
  const gap = 40;
  const frameWidth = 1140;
  const frameHeight = 760;

  for (let index = 0; index < 3; index += 1) {
    const shot = shots[index];
    const yOffset = paddingY + index * (frameHeight + gap);
    const frameStage = {
      ...stage,
      host: stage.host
        ? {
            ...stage.host,
            cameraState: 'sharing',
            transform: shot?.host?.transform ?? stage.host.transform,
          }
        : null,
      guest: stage.guest
        ? {
            ...stage.guest,
            cameraState: 'sharing',
            transform: shot?.guest?.transform ?? stage.guest.transform,
          }
        : null,
    };

    ctx.save();
    ctx.translate(paddingX, yOffset);
    ctx.beginPath();
    ctx.rect(0, 0, frameWidth, frameHeight);
    ctx.clip();
    renderTogetherSceneCanvas(ctx, {
      stage: frameStage,
      width: frameWidth,
      height: frameHeight,
      includeFrame: false,
      cutouts: {
        host: shotImages[`${index}:host`] ?? null,
        guest: shotImages[`${index}:guest`] ?? null,
      },
    });
    ctx.restore();
  }

  drawTogetherFrameOverlay(ctx, stage.frameId, width, height);
}

/** Exports the finished Together Booth photo or strip to a clean EXIF/GPS-free Canvas2D Blob. */
export async function exportTogetherResultToBlob(
  stage,
  { mimeType = 'image/jpeg', quality = 0.92 } = {}
) {
  const shotImages = await preloadTogetherShotImages(stage);

  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Canvas export requires a browser document'));
      return;
    }

    const { width, height } = getTogetherResultDimensions(stage?.shotCount);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) {
      reject(new Error('2D canvas context unavailable'));
      return;
    }

    renderTogetherResultCanvas(ctx, { stage, shotImages });
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('Canvas toBlob is unavailable'));
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode Together Booth image'));
        return;
      }
      resolve(blob);
    }, mimeType, quality);
  });
}
