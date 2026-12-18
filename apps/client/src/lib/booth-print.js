import { computeMemeLayoutGeometry, getAvailableLayoutsForShotCount } from './meme-compositor';
import { applyPixelFilterFallback, buildCssFilterString, supportsCanvasFilter } from './booth-filters';

const memeName = /^photostudio-meme-(solo|duo)-([1-4])(?:shot|strip)-/i;
const copyName = /^photostudio-print-(Strip|Film|Instant)-([1-4])x([12])-\d+\.jpg$/;

function framePadding(frame) {
  return frame === 'Film' ? 40 : 22;
}

function footerHeight(frame) {
  return frame === 'Instant' ? 108 : 52;
}

export function isBoothPrint(filename) {
  return copyName.test(filename) || memeName.test(filename) || /^photostudio-\d{4}-\d{2}-\d{2}-\d{4}\.(jpg|png|webp)$/i.test(filename)
    || /^together-booth-(photo|strip)\.jpg$/i.test(filename);
}

export function findPrintSlots(filename, width, height) {
  const copy = copyName.exec(filename);
  if (copy) {
    const [, frame, rows, columns] = copy;
    const pad = framePadding(frame);
    const w = (width - 2 * pad - (columns - 1) * 12) / columns;
    const h = (height - pad - footerHeight(frame)) / rows - 12;
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) return null;
    return Array.from({ length: Number(rows) }, (_, i) => {
      const first = { x: pad, y: pad + i * (h + 12), w, h };
      return columns === '1' ? { photoRect: first } :
        { memeRect: first, photoRect: { ...first, x: pad + w + 12 } };
    });
  }
  const match = memeName.exec(filename);
  if (!match) return null;
  const shotCount = Number(match[2]);
  for (const layout of getAvailableLayoutsForShotCount(shotCount)) {
    const geometry = computeMemeLayoutGeometry({ shotCount, layout });
    if (geometry.width === width && geometry.height === height) return geometry.slots;
  }
  return null;
}

export const printPapers = {
  Cream: ['#fff8e9', '#3d3028'], Blush: ['#fbe1e6', '#702643'], Midnight: ['#222225', '#fff2da'],
};

export function renderBoothPrint(canvas, image, slots, { paper, frame, paired, style = 'original' }) {
  const full = { x: 0, y: 0, w: image.width, h: image.height };
  const rows = slots?.map(({ photoRect, memeRect }) => paired ? [memeRect, photoRect] : [photoRect]) ?? [[full]];
  const scale = Math.min(1, 900 / (rows[0][0].w * rows[0].length), 3000 / (rows.length * rows[0][0].h));
  const w = Math.max(1, Math.round(rows[0][0].w * scale));
  const h = Math.max(1, Math.round(rows[0][0].h * scale));
  const pad = framePadding(frame);
  const gap = 12;
  canvas.width = pad * 2 + rows[0].length * w + (rows[0].length - 1) * gap;
  canvas.height = pad + rows.length * (h + gap) + footerHeight(frame);
  const ctx = canvas.getContext('2d');
  const [background, ink] = printPapers[paper];
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tile = document.createElement('canvas');
  tile.width = w;
  tile.height = h;
  const tileCtx = tile.getContext('2d');
  const nativeFilter = supportsCanvasFilter(tileCtx);
  rows.forEach((row, i) => row.forEach((r, j) => {
    const preset = row.length === 2 && j === 0 ? 'original' : style;
    if (nativeFilter) tileCtx.filter = buildCssFilterString(preset);
    tileCtx.drawImage(image, r.x, r.y, r.w, r.h, 0, 0, w, h);
    if (!nativeFilter && preset !== 'original') applyPixelFilterFallback(tileCtx, w, h, preset);
    ctx.drawImage(tile, pad + j * (w + gap), pad + i * (h + gap));
  }));
  ctx.fillStyle = ink;
  if (frame === 'Film') {
    for (let y = pad; y < canvas.height - 45; y += 44) {
      ctx.fillRect(12, y, 12, 19);
      ctx.fillRect(canvas.width - 24, y, 12, 19);
    }
  }
  ctx.textAlign = 'center';
  ctx.font = frame === 'Instant' ? 'italic 34px Georgia, serif' : '18px monospace';
  ctx.fillText('PhotoStudio', canvas.width / 2, canvas.height - (frame === 'Instant' ? 40 : 20));
}
