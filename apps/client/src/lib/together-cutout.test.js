import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyForegroundAlphaMask,
  createTogetherCutoutController,
  stopMediaStreamTracks,
} from './together-cutout';

describe('together-cutout on-device background removal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('scrubs background RGB and alpha to zero on Float32 confidence and Uint8 category masks', () => {
    const floatPixels = {
      width: 2,
      height: 2,
      data: new Uint8ClampedArray([
        200, 100, 50, 255, // background (0.1)
        210, 110, 60, 255, // foreground (0.9)
        220, 120, 70, 255, // edge (0.5 -> ~128)
        230, 130, 80, 255, // background (0.2)
      ]),
    };

    const maskedFloat = applyForegroundAlphaMask(
      floatPixels,
      new Float32Array([0.1, 0.9, 0.5, 0.2])
    );

    expect(Array.from(maskedFloat.data.slice(0, 4))).toEqual([0, 0, 0, 0]);
    expect(Array.from(maskedFloat.data.slice(4, 8))).toEqual([210, 110, 60, 255]);
    expect(maskedFloat.data[11]).toBeGreaterThan(0);
    expect(maskedFloat.data[11]).toBeLessThan(255);
    expect(Array.from(maskedFloat.data.slice(12, 16))).toEqual([0, 0, 0, 0]);

    const bytePixels = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]),
    };
    const maskedByte = applyForegroundAlphaMask(bytePixels, new Uint8Array([0, 1]));
    expect(Array.from(maskedByte.data)).toEqual([0, 0, 0, 0, 40, 50, 60, 255]);

    expect(() =>
      applyForegroundAlphaMask({ width: 2, height: 2, data: new Uint8ClampedArray(16) }, null)
    ).toThrow(/Segmentation mask is missing or invalid/i);
    expect(() =>
      applyForegroundAlphaMask(
        { width: 2, height: 2, data: new Uint8ClampedArray(16) },
        new Float32Array([1, 1])
      )
    ).toThrow(/Segmentation mask is missing or invalid/i);
  });

  it('never calls getUserMedia until start(), stops tracks on segmenter init error, and cleans up on stop()', async () => {
    const trackStop = vi.fn();
    const fakeStream = { getTracks: () => [{ stop: trackStop }] };
    const getUserMedia = vi.fn().mockResolvedValue(fakeStream);

    const failingController = createTogetherCutoutController({
      mediaDevices: { getUserMedia },
      createSegmenter: vi.fn().mockRejectedValue(new Error('WASM load failed')),
    });

    expect(getUserMedia).not.toHaveBeenCalled();
    expect(failingController.isActive()).toBe(false);

    await expect(failingController.start()).rejects.toThrow(
      /Background removal could not start/i
    );
    expect(getUserMedia).toHaveBeenCalledWith({
      video: { facingMode: 'user' },
      audio: false,
    });
    expect(trackStop).toHaveBeenCalledTimes(1);
    expect(failingController.isActive()).toBe(false);

    const closeSpy = vi.fn();
    const okTrackStop = vi.fn();
    const okController = createTogetherCutoutController({
      mediaDevices: {
        getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: okTrackStop }] }),
      },
      createSegmenter: vi.fn().mockResolvedValue({
        segmentForVideo: vi.fn(),
        close: closeSpy,
      }),
    });

    const started = await okController.start();
    expect(started.status).toBe('ready');
    expect(okController.isActive()).toBe(true);

    okController.stop();
    okController.stop(); // idempotent
    expect(okTrackStop).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(okController.isActive()).toBe(false);

    const extraTrackStop = vi.fn();
    stopMediaStreamTracks({ getTracks: () => [{ stop: extraTrackStop }] });
    expect(extraTrackStop).toHaveBeenCalledTimes(1);
  });

  it('releases an acquired camera when leaving before background removal finishes loading', async () => {
    const stop = vi.fn();
    const close = vi.fn();
    const load = Promise.withResolvers();
    const createSegmenter = vi.fn(() => load.promise);
    const controller = createTogetherCutoutController({
      mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) },
      createSegmenter,
    });
    const starting = controller.start();
    await vi.waitFor(() => expect(createSegmenter).toHaveBeenCalled());
    controller.stop();
    expect(stop).toHaveBeenCalledTimes(1);
    load.resolve({ close });
    await expect(starting).resolves.toEqual({ status: 'cancelled' });
    expect(close).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);
  });

  it('segments frames into foreground-only PNG data URLs and fails closed when segmentation throws', async () => {
    const putImageDataSpy = vi.fn();
    const clearRectSpy = vi.fn();
    const mockCtx = {
      clearRect: clearRectSpy,
      drawImage: vi.fn(),
      getImageData: vi.fn((_x, _y, w, h) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(w * h * 4).fill(255),
      })),
      putImageData: putImageDataSpy,
    };

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,ZmFrZS1jdXRvdXQ='
    );

    const maskCloseSpy = vi.fn();
    const resultCloseSpy = vi.fn();
    const segmentForVideo = vi
      .fn()
      .mockReturnValueOnce({
        confidenceMasks: [
          {
            getAsFloat32Array: () => new Float32Array(2 * 2).fill(0.9),
            close: maskCloseSpy,
          },
        ],
        close: resultCloseSpy,
      })
      .mockImplementationOnce(() => {
        throw new Error('Inference crashed');
      });

    const controller = createTogetherCutoutController({
      mediaDevices: {
        getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [] }),
      },
      createSegmenter: vi.fn().mockResolvedValue({ segmentForVideo }),
    });

    await controller.start();

    const dataUrl = controller.captureCutoutDataUrl(
      {},
      { width: 2, height: 2, mimeType: 'image/png' }
    );
    expect(dataUrl).toBe('data:image/png;base64,ZmFrZS1jdXRvdXQ=');
    expect(putImageDataSpy).toHaveBeenCalledTimes(1);
    expect(maskCloseSpy).toHaveBeenCalledTimes(1);
    expect(resultCloseSpy).toHaveBeenCalledTimes(1);

    // Second call fails closed and never calls putImageData
    expect(() => controller.segmentFrame({}, { width: 2, height: 2 })).toThrow(
      /Raw camera feed is never shared/i
    );
    expect(putImageDataSpy).toHaveBeenCalledTimes(1);
  });
});
