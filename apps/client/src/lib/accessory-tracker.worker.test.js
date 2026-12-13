import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  resolve: vi.fn(), create: vi.fn(), options: vi.fn(), image: vi.fn(), video: vi.fn(),
}));
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: sdk.resolve },
  FaceLandmarker: { createFromOptions: sdk.create },
}));
beforeEach(async () => {
  vi.resetModules(); vi.clearAllMocks();
  sdk.resolve.mockResolvedValue({}); sdk.options.mockResolvedValue(undefined);
  sdk.image.mockReturnValue({ faceLandmarks: [] }); sdk.video.mockReturnValue({ faceLandmarks: [] });
  sdk.create.mockResolvedValue({ setOptions: sdk.options, detect: sdk.image, detectForVideo: sdk.video });
  vi.stubGlobal('self', { postMessage: vi.fn() });
  await import('./accessory-tracker.worker');
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const send = data => self.onmessage({ data });
describe('accessory video and snapshot worker', () => {
  it('serializes video frames and snapshots and closes every transferred bitmap', async () => {
    const frames = Array.from({ length: 3 }, () => ({ close: vi.fn() }));
    vi.spyOn(performance, 'now').mockReturnValue(10);
    send({ id: 1, type: 'init', base: '/accessories' });
    send({ id: 2, type: 'detect', bitmap: frames[0] });
    send({ id: 3, type: 'snapshot', bitmap: frames[1] });
    send({ id: 4, type: 'detect', bitmap: frames[2] });
    await vi.waitFor(() => expect(self.postMessage).toHaveBeenCalledTimes(4));
    expect(sdk.create).toHaveBeenCalledWith({}, expect.objectContaining({ runningMode: 'VIDEO', numFaces: 4 }));
    expect(sdk.video.mock.calls.map(call => call[1])).toEqual([10, 11]);
    expect(sdk.options.mock.calls).toEqual([[{ runningMode: 'IMAGE' }], [{ runningMode: 'VIDEO' }]]);
    expect(sdk.image).toHaveBeenCalledWith(frames[1]);
    for (const frame of frames) expect(frame.close).toHaveBeenCalledTimes(1);
    expect(self.postMessage.mock.calls.map(call => call[0].id)).toEqual([1, 2, 3, 4]);
  });
  it('restores video tracking after a failed snapshot and handles the next frame', async () => {
    sdk.image.mockImplementationOnce(() => { throw new Error('Invalid snapshot'); });
    const snapshot = { close: vi.fn() }, frame = { close: vi.fn() };
    send({ id: 1, type: 'init', base: '/accessories' });
    send({ id: 2, type: 'snapshot', bitmap: snapshot });
    send({ id: 3, type: 'detect', bitmap: frame });
    await vi.waitFor(() => expect(self.postMessage).toHaveBeenCalledTimes(3));
    expect(self.postMessage.mock.calls[1][0]).toHaveProperty('error');
    expect(self.postMessage.mock.calls[2][0]).toEqual({ id: 3, faces: [] });
    expect(sdk.options).toHaveBeenLastCalledWith({ runningMode: 'VIDEO' });
    expect(snapshot.close).toHaveBeenCalledOnce(); expect(frame.close).toHaveBeenCalledOnce();
  });
});
