import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBoothAccessory } from './use-booth-accessory';

afterEach(() => vi.unstubAllGlobals());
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
