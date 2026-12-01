import { BOOTH_FILTER_PRESETS } from '@photostudio/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  applyPixelFilterFallback,
  buildCssFilterString,
  captureRawBoothFrame,
  clampFilterIntensity,
  computeCoverCropRect,
  formatBoothFilename,
  renderBoothCaptureToBlob,
  renderFilteredCanvasToBlob,
  supportsCanvasFilter,
} from './booth-filters';

describe('booth-filters pipeline', () => {
  it('clamps intensity and produces CSS filter strings across all 10 presets', () => {
    expect(clampFilterIntensity(-10)).toBe(0);
    expect(clampFilterIntensity(150)).toBe(100);
    expect(clampFilterIntensity('not-a-number')).toBe(100);

    expect(BOOTH_FILTER_PRESETS).toHaveLength(10);
    for (const preset of BOOTH_FILTER_PRESETS) {
      expect(buildCssFilterString(preset.id, 0)).toBe('none');
      const at50 = buildCssFilterString(preset.id, 50);
      const at100 = buildCssFilterString(preset.id, 100);
      if (preset.id === 'original') {
        expect(at50).toBe('none');
        expect(at100).toBe('none');
      } else {
        expect(at50).not.toBe('none');
        expect(at100).not.toBe('none');
      }
    }
  });

  it('renders mirrored filtered video frames onto canvas as JPEG by default and returns capture blob metadata', async () => {
    const ctx = {
      filter: '',
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
    };
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue(ctx),
      toBlob: vi.fn((cb, type) => cb(new Blob(['jpeg-data'], { type }))),
    };
    const fakeVideo = { videoWidth: 1920, videoHeight: 1080 };

    const result = await renderBoothCaptureToBlob({
      video: fakeVideo,
      canvas: fakeCanvas,
      presetId: 'vintage',
      intensity: 80,
      mirrored: true,
    });

    expect(fakeCanvas.width).toBe(1920);
    expect(fakeCanvas.height).toBe(1080);
    expect(ctx.save).toHaveBeenCalledTimes(1);
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 1920, 1080);
    expect(ctx.filter).toBe(buildCssFilterString('vintage', 80));
    expect(ctx.translate).toHaveBeenCalledWith(1920, 0);
    expect(ctx.scale).toHaveBeenCalledWith(-1, 1);
    expect(ctx.drawImage).toHaveBeenCalledWith(fakeVideo, 0, 0, 1920, 1080);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
    expect(fakeCanvas.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.92);
    expect(result).toMatchObject({
      width: 1920,
      height: 1080,
      mimeType: 'image/jpeg',
    });
    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.filename).toMatch(/^photostudio-\d{4}-\d{2}-\d{2}-\d{4}\.jpg$/);
    expect(formatBoothFilename('jpg', new Date(2026, 10, 30, 9, 5))).toBe(
      'photostudio-2026-11-30-0905.jpg'
    );
  });

  it('supports WebP export and aligns filename extension with the encoded blob MIME type', async () => {
    const ctx = {
      filter: '',
      save: vi.fn(),
      restore: vi.fn(),
      drawImage: vi.fn(),
    };
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue(ctx),
      toBlob: vi.fn((cb, type) => cb(new Blob(['webp-data'], { type }))),
    };

    const result = await renderBoothCaptureToBlob({
      video: { videoWidth: 1280, videoHeight: 720 },
      canvas: fakeCanvas,
      mirrored: false,
      mimeType: 'image/webp',
    });

    expect(result.mimeType).toBe('image/webp');
    expect(result.filename).toMatch(/^photostudio-\d{4}-\d{2}-\d{2}-\d{4}\.webp$/);
  });

  it('computes WYSIWYG cover crop rectangles and crops canvas output to match the viewfinder aspect ratio', async () => {
    expect(computeCoverCropRect(1920, 1080, 3 / 4)).toEqual({
      sx: 555,
      sy: 0,
      sw: 810,
      sh: 1080,
    });
    expect(computeCoverCropRect(1200, 1600, 16 / 9)).toEqual({
      sx: 0,
      sy: 462,
      sw: 1200,
      sh: 675,
    });
    expect(computeCoverCropRect(1920, 1080, 16 / 9)).toEqual({
      sx: 0,
      sy: 0,
      sw: 1920,
      sh: 1080,
    });

    const ctx = {
      filter: '',
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
    };
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue(ctx),
      toBlob: vi.fn((cb, type) => cb(new Blob(['cropped-jpg'], { type }))),
    };
    const fakeVideo = { videoWidth: 1920, videoHeight: 1080 };

    const result = await renderBoothCaptureToBlob({
      video: fakeVideo,
      canvas: fakeCanvas,
      mirrored: true,
      targetAspectRatio: 3 / 4,
    });

    expect(fakeCanvas.width).toBe(810);
    expect(fakeCanvas.height).toBe(1080);
    expect(ctx.translate).toHaveBeenCalledWith(810, 0);
    expect(ctx.drawImage).toHaveBeenCalledWith(fakeVideo, 555, 0, 810, 1080, 0, 0, 810, 1080);
    expect(result.width).toBe(810);
    expect(result.height).toBe(1080);
  });

  it('captures raw unfiltered frame and re-renders non-destructively across presets', async () => {
    const rawCtx = {
      filter: 'sepia(1)',
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
    };
    const rawCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue(rawCtx),
    };
    const fakeVideo = { videoWidth: 1600, videoHeight: 1200 };

    const dims = captureRawBoothFrame({
      video: fakeVideo,
      rawCanvas,
      mirrored: true,
      targetAspectRatio: 4 / 3,
    });
    expect(dims).toEqual({ width: 1600, height: 1200 });
    expect(rawCtx.filter).toBe('none');
    expect(rawCtx.translate).toHaveBeenCalledWith(1600, 0);
    expect(rawCtx.drawImage).toHaveBeenCalledWith(fakeVideo, 0, 0, 1600, 1200);

    const outCtx = {
      filter: '',
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      drawImage: vi.fn(),
    };
    const outCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue(outCtx),
      toBlob: vi.fn((cb, type) => cb(new Blob(['re-rendered-jpeg'], { type }))),
    };

    const first = await renderFilteredCanvasToBlob({
      sourceCanvas: rawCanvas,
      outputCanvas: outCanvas,
      presetId: 'sepia',
      intensity: 60,
      filename: 'photobooth-123.jpg',
    });
    expect(outCtx.filter).toBe(buildCssFilterString('sepia', 60));
    expect(outCtx.drawImage).toHaveBeenCalledWith(rawCanvas, 0, 0, 1600, 1200);
    expect(first.filename).toBe('photobooth-123.jpg');

    const second = await renderFilteredCanvasToBlob({
      sourceCanvas: rawCanvas,
      outputCanvas: outCanvas,
      presetId: 'bw',
      intensity: 100,
      mimeType: 'image/webp',
      filename: first.filename,
    });
    expect(outCtx.filter).toBe(buildCssFilterString('bw', 100));
    expect(second.mimeType).toBe('image/webp');
    expect(second.filename).toBe('photobooth-123.webp');
  });

  it('rejects 0x0 frames, missing 2D context, and failed toBlob encoding instead of fabricating fake bytes', async () => {
    const validCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({
        save: vi.fn(),
        restore: vi.fn(),
        drawImage: vi.fn(),
      }),
      toBlob: vi.fn((cb, type) => cb(new Blob(['img'], { type }))),
    };

    await expect(
      renderBoothCaptureToBlob({
        video: { videoWidth: 0, videoHeight: 0 },
        canvas: validCanvas,
      })
    ).rejects.toThrow(/Camera frame is not ready yet\. Wait a moment/i);

    await expect(
      renderBoothCaptureToBlob({
        video: null,
        canvas: validCanvas,
      })
    ).rejects.toThrow(/not ready/i);

    await expect(
      renderBoothCaptureToBlob({
        video: { videoWidth: 640, videoHeight: 480 },
        canvas: { getContext: vi.fn().mockReturnValue(null) },
      })
    ).rejects.toThrow(/capture canvas/i);

    await expect(
      renderBoothCaptureToBlob({
        video: { videoWidth: 640, videoHeight: 480 },
        canvas: {
          width: 0,
          height: 0,
          getContext: vi.fn().mockReturnValue({
            save: vi.fn(),
            restore: vi.fn(),
            drawImage: vi.fn(),
          }),
          toBlob: vi.fn((cb) => cb(null)),
        },
      })
    ).rejects.toThrow(/encode captured photo/i);

    await expect(
      renderBoothCaptureToBlob({
        video: { videoWidth: 640, videoHeight: 480 },
        canvas: {
          width: 0,
          height: 0,
          getContext: vi.fn().mockReturnValue({
            save: vi.fn(),
            restore: vi.fn(),
            drawImage: vi.fn(),
          }),
          toBlob: vi.fn((cb, type) => cb(new Blob([], { type }))),
        },
      })
    ).rejects.toThrow(/encode captured photo/i);
  });

  it('detects missing ctx.filter (older Safari) and falls back to Canvas2D pixel processing', async () => {
    expect(supportsCanvasFilter({ filter: '' })).toBe(true);
    expect(supportsCanvasFilter({})).toBe(false);
    expect(
      supportsCanvasFilter({
        get filter() {
          return 'none';
        },
        set filter(_) {},
      })
    ).toBe(false);

    // Safari-like 2D context without ctx.filter, supporting getImageData/putImageData
    const pixelBuffer = new Uint8ClampedArray([200, 100, 50, 255, 60, 180, 120, 255]);
    const putImageData = vi.fn();
    const safariCtx = {
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      drawImage: vi.fn(),
      getImageData: vi.fn().mockReturnValue({ data: pixelBuffer }),
      putImageData,
    };
    const outCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue(safariCtx),
      toBlob: vi.fn((cb, type) => cb(new Blob(['safari-jpeg'], { type }))),
    };

    const result = await renderFilteredCanvasToBlob({
      sourceCanvas: { width: 2, height: 1 },
      outputCanvas: outCanvas,
      presetId: 'bw',
      intensity: 100,
    });

    expect(result.filterAppliedVia).toBe('pixel-fallback');
    expect(safariCtx.getImageData).toHaveBeenCalledWith(0, 0, 2, 1);
    expect(putImageData).toHaveBeenCalledTimes(1);
    // Grayscale pixels have equal R, G, B channels
    expect(pixelBuffer[0]).toBe(pixelBuffer[1]);
    expect(pixelBuffer[1]).toBe(pixelBuffer[2]);
    expect(pixelBuffer[4]).toBe(pixelBuffer[5]);
    expect(pixelBuffer[5]).toBe(pixelBuffer[6]);

    // Direct sepia & cool pixel fallback exercises warm/hue matrices cleanly
    const sepiaPixels = new Uint8ClampedArray([100, 120, 140, 255]);
    const sepiaCtx = {
      getImageData: vi.fn().mockReturnValue({ data: sepiaPixels }),
      putImageData: vi.fn(),
    };
    expect(applyPixelFilterFallback(sepiaCtx, 1, 1, 'sepia', 100)).toBe(true);
    expect(sepiaPixels[0]).toBeGreaterThan(sepiaPixels[2]);

    // Context without ctx.filter or getImageData reports unsupported cleanly without throwing
    const minimalCtx = { save: vi.fn(), restore: vi.fn(), drawImage: vi.fn() };
    const minimalResult = await renderFilteredCanvasToBlob({
      sourceCanvas: { width: 2, height: 1 },
      outputCanvas: {
        width: 0,
        height: 0,
        getContext: vi.fn().mockReturnValue(minimalCtx),
        toBlob: vi.fn((cb, type) => cb(new Blob(['raw-jpeg'], { type }))),
      },
      presetId: 'warm',
      intensity: 100,
    });
    expect(minimalResult.filterAppliedVia).toBe('unsupported');
  });
});
