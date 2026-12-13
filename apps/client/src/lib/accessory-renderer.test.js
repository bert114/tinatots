import { describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ load: vi.fn(), context: vi.fn() }));
vi.mock('three', () => ({ WebGLRenderer: mocks.context }));
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({ GLTFLoader: class { loadAsync(...args) { return mocks.load(...args); } } }));
vi.mock('@mediapipe/tasks-vision', () => ({ FaceLandmarker: {} }));
import { createAccessoryRenderer } from './accessory-renderer';

describe('accessory renderer startup ownership', () => {
  it('releases a cancelled model without creating a context on the active canvas', async () => {
    let finishLoad;
    mocks.load.mockReturnValue(new Promise(resolve => { finishLoad = resolve; }));
    const bitmap = { close: vi.fn() }, geometry = { dispose: vi.fn() };
    const texture = { isTexture: true, image: bitmap, dispose: vi.fn() };
    const material = { map: texture, dispose: vi.fn() };
    const model = { traverse: visit => visit({ geometry, material }) };
    const controller = new AbortController();
    const startup = createAccessoryRenderer({}, 'sunglasses', controller.signal);
    controller.abort(); finishLoad({ scene: model });
    expect(await startup).toBeNull();
    expect(mocks.context).not.toHaveBeenCalled();
    expect(bitmap.close).toHaveBeenCalledOnce(); expect(texture.dispose).toHaveBeenCalledOnce();
    expect(geometry.dispose).toHaveBeenCalledOnce(); expect(material.dispose).toHaveBeenCalledOnce();
  });
});
