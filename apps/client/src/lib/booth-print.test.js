import { describe, expect, it } from 'vitest';
import { findPrintSlots, isBoothPrint } from './booth-print';

describe('Library booth prints', () => {
  it('recovers the four individual recreations from the legacy Duo print', () => {
    const name = 'photostudio-meme-duo-4strip-2026-12-17-1900.jpg';
    const slots = findPrintSlots(name, 1080, 2292);
    expect(slots).toHaveLength(4);
    expect(slots[0].photoRect).toEqual({ x: 552, y: 188, w: 480, h: 436 });
    expect(slots[3].photoRect.y).toBe(1706);
    expect(findPrintSlots(name, 400, 400)).toBeNull();
  });

  it('removes the previous film frame when reopening a saved pair', () => {
    const name = 'photostudio-print-Film-4x2-123.jpg';
    expect(isBoothPrint(name)).toBe(true);
    expect(findPrintSlots(name, 992, 1696)[0]).toEqual({
      memeRect: { x: 40, y: 40, w: 450, h: 389 },
      photoRect: { x: 502, y: 40, w: 450, h: 389 },
    });
    expect(isBoothPrint('holiday.jpg')).toBe(false);
  });
});
