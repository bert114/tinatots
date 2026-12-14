import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBoothAccessory } from './use-booth-accessory';

const { createRenderer } = vi.hoisted(() => ({ createRenderer: vi.fn() }));
vi.mock('./accessory-renderer', () => ({ createAccessoryRenderer: createRenderer }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  createRenderer.mockReset();
});
describe('accessory capability fallback', () => {
  it('keeps accessories idle while Off', () => {
    const { result } = renderHook(() => useBoothAccessory({ enabled: true, accessory: 'off', videoRef: { current: null }, viewfinderRef: { current: null } }));
    expect(result.current.status).toBe('idle');
  });
  it('reports unsupported workers without loading a model or disabling ordinary capture', async () => {
    const worker = vi.fn(), bitmap = vi.fn();
    vi.stubGlobal('Worker', worker); vi.stubGlobal('createImageBitmap', bitmap); vi.stubGlobal('OffscreenCanvas', undefined);
    const { result } = renderHook(() => useBoothAccessory({ enabled: true, accessory: 'sunglasses', videoRef: { current: null }, viewfinderRef: { current: null } }));
    expect(result.current.status).toBe('unsupported');
    expect(worker).not.toHaveBeenCalled(); expect(bitmap).not.toHaveBeenCalled();
    expect(await result.current.composite({})).toBeNull();
  });
});

describe('accessory photo composition', () => {
  it.each([false, true])('fits the full frozen frame before crop, mirror=%s', async mirrored => {
    const face = [{ x: .4, y: .3 }, { x: .6, y: .7 }];
    const draw = vi.fn().mockReturnValue(true);
    createRenderer.mockResolvedValue({ draw, dispose: vi.fn() });
    const createBitmap = vi.fn().mockResolvedValue({ close: vi.fn() });
    vi.stubGlobal('createImageBitmap', createBitmap);
    vi.stubGlobal('OffscreenCanvas', vi.fn());
    vi.stubGlobal('Worker', class {
      postMessage({ id, type }) {
        queueMicrotask(() => this.onmessage({ data: { id, faces: type === 'snapshot' ? [face] : [] } }));
      }
      terminate() {}
    });
    const context = { drawImage: vi.fn(), translate: vi.fn(), scale: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    const { result } = renderHook(() => useBoothAccessory({
      enabled: true, accessory: 'cowboy-hat', videoRef: { current: null }, viewfinderRef: { current: null },
    }));
    const overlay = document.createElement('canvas');
    result.current.canvasRef.current = overlay;
    await waitFor(() => expect(result.current.status).toBe('searching'));

    const frame = { width: 1280, height: 720 };
    const raw = { width: 480, height: 720 };
    await act(async () => {
      const photo = await result.current.composite(frame, raw, mirrored);
      expect(photo.width).toBe(480);
      expect(photo.height).toBe(720);
    });
    expect(createBitmap).toHaveBeenCalledWith(frame, { resizeWidth: 640, resizeHeight: 360 });
    expect(draw).toHaveBeenCalledWith(face, 1280, 720, false);
    expect(context.drawImage.mock.calls).toEqual([[raw, 0, 0], [overlay, 400, 0, 480, 720, 0, 0, 480, 720]]);
    if (mirrored) {
      expect(context.translate).toHaveBeenCalledWith(480, 0);
      expect(context.scale).toHaveBeenCalledWith(-1, 1);
      expect(context.scale.mock.invocationCallOrder[0]).toBeGreaterThan(context.drawImage.mock.invocationCallOrder[0]);
      expect(context.scale.mock.invocationCallOrder[0]).toBeLessThan(context.drawImage.mock.invocationCallOrder[1]);
    } else {
      expect(context.scale).not.toHaveBeenCalled();
    }
  });
});
