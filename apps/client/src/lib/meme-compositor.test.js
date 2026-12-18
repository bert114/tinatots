import { describe, expect, it, vi } from 'vitest';
import {
  composeMemeChallengeToBlob,
  computeContainDrawRect,
  computeMemeLayoutGeometry,
  formatMemeChallengeFilename,
  getAvailableLayoutsForShotCount,
  MEME_FRAME_THEME_CONFIGS,
  resolveLayoutForShotCount,
} from './meme-compositor';

function createMockCanvas({ supportsFilter = true, supportsPixelFallback = true } = {}) {
  const filterLog = [];
  const drawCalls = [];
  const pixelData = new Uint8ClampedArray([120, 140, 160, 255, 80, 90, 100, 255]);
  let currentFilter = 'none';

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((text) => ({ width: String(text).length * 10 })),
    drawImage: vi.fn((...args) => {
      drawCalls.push({ source: args[0], filterAtDraw: currentFilter, args });
    }),
    ...(supportsPixelFallback
      ? {
          getImageData: vi.fn(() => ({ data: pixelData })),
          putImageData: vi.fn(),
        }
      : {}),
  };

  if (supportsFilter) {
    Object.defineProperty(ctx, 'filter', {
      configurable: true,
      get() {
        return currentFilter;
      },
      set(val) {
        currentFilter = val;
        filterLog.push(val);
      },
    });
  }

  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
    toBlob: vi.fn((cb, type) => {
      cb(new Blob(['composed-meme-bytes'], { type: type || 'image/jpeg' }));
    }),
  };

  return { canvas, ctx, filterLog, drawCalls };
}

describe('meme-compositor', () => {
  it('computes deterministic layout availability and geometry across 1, 3, and 4 shots', () => {
    expect(getAvailableLayoutsForShotCount(1)).toEqual(['side_by_side', 'vertical_strip']);
    expect(getAvailableLayoutsForShotCount(3)).toEqual(['vertical_strip', 'side_by_side']);
    expect(getAvailableLayoutsForShotCount(4)).toEqual([
      'vertical_strip',
      'side_by_side',
      'grid_2x2',
    ]);
    expect(resolveLayoutForShotCount('grid_2x2', 3)).toBe('vertical_strip');

    const singleSide = computeMemeLayoutGeometry({ shotCount: 1, layout: 'side_by_side' });
    expect(singleSide).toMatchObject({ width: 1280, height: 840, layout: 'side_by_side' });
    expect(singleSide.slots).toHaveLength(1);

    const singleVertical = computeMemeLayoutGeometry({ shotCount: 1, layout: 'vertical_strip' });
    expect(singleVertical).toMatchObject({ width: 1080, height: 1920, layout: 'vertical_strip' });

    const strip3 = computeMemeLayoutGeometry({ shotCount: 3, layout: 'vertical_strip' });
    expect(strip3.width).toBe(1080);
    expect(strip3.slots).toHaveLength(3);
    expect(strip3.slots[1].memeRect.y).toBeGreaterThan(strip3.slots[0].memeRect.y);

    const grid4 = computeMemeLayoutGeometry({ shotCount: 4, layout: 'grid_2x2' });
    expect(grid4).toMatchObject({ width: 1600, height: 1176, layout: 'grid_2x2', slotRadius: 14 });
    expect(grid4.slots).toHaveLength(4);
    expect(grid4.slots[0].cardRect).toBeDefined();
    // Square 1:1 slots keep desktop 4:3 Duo framing intact (<=25% crop instead of 57%)
    expect(grid4.slots[0].photoRect.w / grid4.slots[0].photoRect.h).toBeCloseTo(1, 2);
  });

  it('computes contain rectangles that fit inside destination without distortion', () => {
    const rect = computeContainDrawRect(1000, 500, { x: 10, y: 20, w: 400, h: 400 });
    expect(rect).toEqual({ dx: 10, dy: 120, dw: 400, dh: 200 });
  });

  it('applies active filter strictly to user recreation frames and never tints reference memes', async () => {
    const { canvas, drawCalls } = createMockCanvas({ supportsFilter: true });
    const memeImage = { naturalWidth: 640, naturalHeight: 640, tag: 'meme' };
    const rawCanvas = { width: 1280, height: 720, tag: 'raw' };

    const result = await composeMemeChallengeToBlob({
      shots: [{ meme: { title: 'Bombastic Side-Eye' }, memeImage, rawCanvas }],
      layout: 'side_by_side',
      frameTheme: 'blush_stationery',
      playersMode: 'solo',
      presetId: 'bw',
      intensity: 80,
      outputCanvas: canvas,
      now: new Date(2026, 11, 2, 11, 30),
    });

    expect(result.width).toBe(1280);
    expect(result.height).toBe(840);
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.filterAppliedVia).toBe('native');
    expect(result.filename).toBe('photostudio-meme-solo-1shot-2026-12-02-1130.jpg');

    const memeDraw = drawCalls.find((call) => call.source === memeImage);
    const photoDraw = drawCalls.find((call) => call.source === rawCanvas);
    expect(memeDraw.filterAtDraw).toBe('none');
    expect(photoDraw.filterAtDraw).toContain('grayscale(0.80)');
  });

  it('uses pixel-filter fallback on scratch canvas when ctx.filter is unsupported', async () => {
    const main = createMockCanvas({ supportsFilter: false });
    const scratch = createMockCanvas({ supportsFilter: false, supportsPixelFallback: true });
    const memeImage = { naturalWidth: 640, naturalHeight: 640 };
    const rawCanvas = { width: 640, height: 480 };

    const result = await composeMemeChallengeToBlob({
      shots: [
        { meme: { title: 'Shot 1' }, memeImage, rawCanvas },
        { meme: { title: 'Shot 2' }, memeImage, rawCanvas },
        { meme: { title: 'Shot 3' }, memeImage, rawCanvas },
      ],
      layout: 'vertical_strip',
      frameTheme: 'midnight_film',
      playersMode: 'duo',
      presetId: 'sepia',
      intensity: 100,
      outputCanvas: main.canvas,
      createScratchCanvas: () => scratch.canvas,
    });

    expect(result.filterAppliedVia).toBe('pixel-fallback');
    expect(result.filename).toContain('photostudio-meme-duo-3strip-');
    expect(scratch.ctx.putImageData).toHaveBeenCalledTimes(3);
  });

  it('formats readable filenames for solo/duo and single/multi-shot captures and uses AA+ Blush footer ink', () => {
    const fixedDate = new Date(2026, 11, 2, 9, 5);
    expect(
      formatMemeChallengeFilename({ playersMode: 'duo', shotCount: 4, extension: 'webp', now: fixedDate })
    ).toBe('photostudio-meme-duo-4strip-2026-12-02-0905.webp');
    expect(MEME_FRAME_THEME_CONFIGS.blush_stationery.mutedInk).toBe('#6B1B3D');
  });

  it('keeps partial 2-shot side_by_side slots balanced (<1.6:1) and scales badge font down on compact grid_2x2 cells', async () => {
    const twoShot = computeMemeLayoutGeometry({ shotCount: 2, layout: 'side_by_side' });
    expect(twoShot.width).toBe(1400);
    expect(twoShot.height).toBe(1120);
    expect(twoShot.slots).toHaveLength(2);
    const ratio = twoShot.slots[0].memeRect.w / twoShot.slots[0].memeRect.h;
    expect(ratio).toBeLessThan(1.6);

    const { canvas, ctx } = createMockCanvas();
    const seenFonts = [];
    Object.defineProperty(ctx, 'font', {
      configurable: true,
      get() {
        return seenFonts[seenFonts.length - 1] ?? '';
      },
      set(val) {
        seenFonts.push(val);
      },
    });
    const memeImage = { naturalWidth: 640, naturalHeight: 640 };
    const rawCanvas = { width: 640, height: 480 };
    await composeMemeChallengeToBlob({
      shots: [
        { meme: { title: 'One' }, memeImage, rawCanvas },
        { meme: { title: 'Two' }, memeImage, rawCanvas },
        { meme: { title: 'Three' }, memeImage, rawCanvas },
        { meme: { title: 'Four' }, memeImage, rawCanvas },
      ],
      layout: 'grid_2x2',
      frameTheme: 'blush_stationery',
      playersMode: 'duo',
      outputCanvas: canvas,
    });
    expect(seenFonts.some((font) => font.includes('18px'))).toBe(true);
  });

  it('draws readable MEME/US column headers above Row 1 on multi-shot vertical strips with larger caption typography', async () => {
    const stripGeo = computeMemeLayoutGeometry({ shotCount: 3, layout: 'vertical_strip' });
    expect(stripGeo.columnHeaderRects).toBeDefined();
    expect(stripGeo.columnHeaderRects.meme.y + stripGeo.columnHeaderRects.meme.h).toBeLessThan(
      stripGeo.slots[0].memeRect.y
    );
    expect(stripGeo.slots[0].memeRect.h).toBeGreaterThanOrEqual(430);

    const { canvas, ctx } = createMockCanvas();
    const drawnTexts = [];
    const seenFonts = [];
    Object.defineProperty(ctx, 'font', {
      configurable: true,
      get() {
        return seenFonts[seenFonts.length - 1] ?? '';
      },
      set(val) {
        seenFonts.push(val);
      },
    });
    ctx.fillText = vi.fn((text, x, y) => {
      drawnTexts.push({ text: String(text), x, y });
    });

    const memeImage = { naturalWidth: 640, naturalHeight: 640 };
    const rawCanvas = { width: 640, height: 480 };
    await composeMemeChallengeToBlob({
      shots: [
        { meme: { title: 'Pose A' }, memeImage, rawCanvas },
        { meme: { title: 'Pose B' }, memeImage, rawCanvas },
        { meme: { title: 'Pose C' }, memeImage, rawCanvas },
      ],
      layout: 'vertical_strip',
      frameTheme: 'blush_stationery',
      playersMode: 'duo',
      outputCanvas: canvas,
    });

    expect(drawnTexts.some((t) => t.text === 'MEME' && t.y < stripGeo.slots[0].memeRect.y)).toBe(true);
    expect(drawnTexts.some((t) => t.text === 'US' && t.y < stripGeo.slots[0].photoRect.y)).toBe(true);
    expect(drawnTexts.some((t) => t.text.includes('Pose A'))).toBe(true);
    expect(seenFonts.some((font) => font.includes('22px'))).toBe(true);
    expect(seenFonts.some((font) => font.includes('28px'))).toBe(true);
    expect(seenFonts.some((font) => font.includes('13px'))).toBe(false);
  });
});
