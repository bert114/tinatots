import { stopMediaStreamTracks } from './together-cutout';

/**
 * Separate-permission voice chat controller for Together Booth (`TOG-07`).
 * Requests audio strictly on explicit opt-in (`audio: true, video: false`) and
 * releases every microphone track immediately on mute, interruption, or exit.
 */
export function createTogetherVoiceController({ mediaDevices } = {}) {
  let stream = null;

  return {
    isActive() {
      return Boolean(stream);
    },

    getStream() {
      return stream;
    },

    async start() {
      const devices =
        mediaDevices ??
        (typeof navigator !== 'undefined' ? navigator.mediaDevices : null);

      if (!devices || typeof devices.getUserMedia !== 'function') {
        throw new Error(
          'Microphone access is unavailable in this browser. Photo capture still works without voice.'
        );
      }

      if (stream) {
        stopMediaStreamTracks(stream);
        stream = null;
      }

      try {
        const nextStream = await devices.getUserMedia({ audio: true, video: false });
        stream = nextStream;
        return stream;
      } catch (err) {
        const name = err?.name;
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          throw new Error(
            'Microphone permission was declined. You can still take photos together without voice.'
          );
        }
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          throw new Error(
            'No microphone was found. You can still take photos together without voice.'
          );
        }
        throw new Error(
          err?.message ||
            'Could not start microphone. Photo capture still works without voice.'
        );
      }
    },

    stop() {
      if (stream) {
        stopMediaStreamTracks(stream);
        stream = null;
      }
    },
  };
}
