import { describe, expect, it } from 'vitest';
import { compressToTargetKb, computeResizedDimensions } from './target-kb';

describe('target-kb resize and binary-search optimizer', () => {
  it('computes preset, percentage, and aspect-locked dimensions accurately', () => {
    expect(
      computeResizedDimensions({
        sourceWidth: 1600,
        sourceHeight: 1200,
        targetWidth: 800,
        lockAspect: true,
        changedAxis: 'width',
      })
    ).toEqual({ width: 800, height: 600 });

    expect(
      computeResizedDimensions({
        sourceWidth: 1600,
        sourceHeight: 1200,
        scalePercent: 50,
      })
    ).toEqual({ width: 800, height: 600 });

    expect(
      computeResizedDimensions({
        sourceWidth: 1600,
        sourceHeight: 1200,
        preset: '1:1',
      })
    ).toEqual({ width: 1080, height: 1080 });
  });

  it('converges strictly <= targetKb * 1024 via binary search and 0.85x autoScale fallback', async () => {
    const result = await compressToTargetKb({
      sourceBytes: 500_000,
      targetWidth: 1920,
      targetHeight: 1080,
      targetKb: 50,
      format: 'image/webp',
      autoScale: true,
    });

    expect(result.withinTarget).toBe(true);
    expect(result.sizeBytes).toBeLessThanOrEqual(50 * 1024);
    expect(result.savingsPercent).toBeGreaterThan(0);
    expect(result.blob).toBeInstanceOf(Blob);
  });
});
