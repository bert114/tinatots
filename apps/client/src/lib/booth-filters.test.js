import { BOOTH_FILTER_PRESETS } from '@photostudio/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  buildCssFilterString,
  clampFilterIntensity,
  renderBoothCaptureToBlob,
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

  it('renders mirrored filtered video frames onto canvas and returns capture blob metadata', async () => {
    const ctx = {
      filter: '',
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
      toBlob: vi.fn((cb, type) => cb(new Blob(['png-data'], { type }))),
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
    expect(ctx.filter).toBe(buildCssFilterString('vintage', 80));
    expect(ctx.translate).toHaveBeenCalledWith(1920, 0);
    expect(ctx.scale).toHaveBeenCalledWith(-1, 1);
    expect(ctx.drawImage).toHaveBeenCalledWith(fakeVideo, 0, 0, 1920, 1080);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      width: 1920,
      height: 1080,
      mimeType: 'image/png',
    });
    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.filename).toMatch(/^photobooth-\d+\.png$/);
  });
});
