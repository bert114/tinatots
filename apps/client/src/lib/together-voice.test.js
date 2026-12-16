import { describe, expect, it, vi } from 'vitest';
import { createTogetherVoiceController } from './together-voice';

describe('together-voice controller (TOG-07)', () => {
  it('requests audio-only permissions separately and stops all tracks on stop()', async () => {
    const trackStop = vi.fn();
    const fakeStream = {
      getTracks: () => [{ id: 'mic-1', kind: 'audio', stop: trackStop }],
    };
    const getUserMedia = vi.fn().mockResolvedValue(fakeStream);
    const controller = createTogetherVoiceController({
      mediaDevices: { getUserMedia },
    });

    expect(controller.isActive()).toBe(false);
    const returned = await controller.start();

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true, video: false });
    expect(returned).toBe(fakeStream);
    expect(controller.isActive()).toBe(true);
    expect(controller.getStream()).toBe(fakeStream);

    controller.stop();
    expect(trackStop).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);
    expect(controller.getStream()).toBeNull();
  });

  it('rejects cleanly without throwing unhandled state when mic permission is declined', async () => {
    const permError = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    const controller = createTogetherVoiceController({
      mediaDevices: {
        getUserMedia: vi.fn().mockRejectedValue(permError),
      },
    });

    await expect(controller.start()).rejects.toThrow(
      /Microphone permission was declined\. You can still take photos together without voice\./i
    );
    expect(controller.isActive()).toBe(false);
  });

  it('throws a non-blocking message when microphone API is unavailable', async () => {
    const controller = createTogetherVoiceController({ mediaDevices: {} });

    await expect(controller.start()).rejects.toThrow(
      /Microphone access is unavailable in this browser\. Photo capture still works without voice\./i
    );
    expect(controller.isActive()).toBe(false);
  });
});
