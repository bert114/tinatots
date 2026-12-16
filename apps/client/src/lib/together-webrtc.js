import { stopMediaStreamTracks } from './together-cutout';

export const DEFAULT_TOGETHER_ICE_SERVERS = Object.freeze([
  { urls: ['stun:stun.l.google.com:19302'] },
]);

/** Resolves configurable STUN/TURN ICE servers from `VITE_TOGETHER_ICE_SERVERS` JSON or array. */
export function resolveTogetherIceServers(
  rawEnv = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_TOGETHER_ICE_SERVERS : undefined
) {
  const filterValid = (list) =>
    Array.isArray(list)
      ? list.filter((entry) => entry && (typeof entry.urls === 'string' || Array.isArray(entry.urls)))
      : [];

  if (Array.isArray(rawEnv)) {
    const valid = filterValid(rawEnv);
    return valid.length > 0 ? valid : DEFAULT_TOGETHER_ICE_SERVERS;
  }

  if (typeof rawEnv === 'string' && rawEnv.trim()) {
    try {
      const parsed = JSON.parse(rawEnv);
      const valid = filterValid(parsed);
      return valid.length > 0 ? valid : DEFAULT_TOGETHER_ICE_SERVERS;
    } catch {
      return DEFAULT_TOGETHER_ICE_SERVERS;
    }
  }

  return DEFAULT_TOGETHER_ICE_SERVERS;
}

/**
 * Ephemeral WebRTC peer controller for Together Booth (`TOG-03`, `TOG-12`).
 * Transmits ONLY background-removed cutout canvas streams (never raw camera streams).
 */
export function createTogetherPeerController({
  roomId,
  role,
  api,
  iceServers = resolveTogetherIceServers(),
  PeerConnectionCtor = typeof globalThis !== 'undefined' ? globalThis.RTCPeerConnection : null,
  onRemoteStream,
  onConnectionStateChange,
  onDisconnected,
} = {}) {
  const isGuest = role === 'guest';
  let pc = null;
  let capturedStream = null;
  let audioStream = null;
  let audioSenders = [];
  let afterSeq = 0;
  let stopped = false;
  let polling = false;
  let hasRemoteDescription = false;
  const earlyCandidates = [];

  async function applyRemoteDescription(peer, description) {
    await peer.setRemoteDescription(description);
    hasRemoteDescription = true;
    for (const candidate of earlyCandidates.splice(0)) {
      await peer.addIceCandidate(candidate);
    }
  }

  function detachAudioStreamInternal() {
    if (pc && typeof pc.removeTrack === 'function') {
      for (const sender of audioSenders) {
        try {
          pc.removeTrack(sender);
        } catch {
          // Ignore sender removal errors.
        }
      }
    }
    audioSenders = [];
    if (audioStream) {
      stopMediaStreamTracks(audioStream);
      audioStream = null;
    }
  }

  function teardownTracksAndPeer() {
    detachAudioStreamInternal();
    if (capturedStream) {
      stopMediaStreamTracks(capturedStream);
      capturedStream = null;
    }
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.oniceconnectionstatechange = null;
        pc.onconnectionstatechange = null;
        pc.close?.();
      } catch {
        // Ignore peer cleanup errors.
      }
      pc = null;
    }
  }

  function ensurePeer() {
    if (pc) {
      return pc;
    }
    if (typeof PeerConnectionCtor !== 'function') {
      throw new Error('WebRTC peer connection is unavailable in this browser');
    }
    pc = new PeerConnectionCtor({ iceServers });

    pc.onicecandidate = (event) => {
      if (stopped || !event?.candidate) {
        return;
      }
      const candidate = event.candidate;
      api?.together
        ?.sendSignal?.(
          roomId,
          {
            type: 'ice_candidate',
            payload: {
              candidate: candidate.candidate ?? '',
              sdpMid: candidate.sdpMid ?? null,
              sdpMLineIndex:
                typeof candidate.sdpMLineIndex === 'number' ? candidate.sdpMLineIndex : null,
            },
          },
          { isGuest }
        )
        ?.catch?.(() => {});
    };

    pc.ontrack = (event) => {
      if (stopped) {
        return;
      }
      const stream = event?.streams?.[0] ?? null;
      if (stream) {
        onRemoteStream?.(stream);
      }
    };

    const handleStateTransition = () => {
      if (stopped || !pc) {
        return;
      }
      const state = pc.connectionState ?? pc.iceConnectionState ?? 'new';
      onConnectionStateChange?.(state);
      if (state === 'disconnected' || state === 'failed') {
        onDisconnected?.(state);
      }
    };

    pc.oniceconnectionstatechange = handleStateTransition;
    pc.onconnectionstatechange = handleStateTransition;
    return pc;
  }

  return {
    getAfterSeq() {
      return afterSeq;
    },

    attachCutoutCanvas(canvas, { fps = 15 } = {}) {
      if (!canvas || typeof canvas.captureStream !== 'function') {
        throw new Error('Cutout canvas stream capture is unavailable');
      }
      const peer = ensurePeer();
      if (capturedStream) {
        stopMediaStreamTracks(capturedStream);
      }
      capturedStream = canvas.captureStream(fps);
      for (const track of capturedStream.getTracks?.() ?? []) {
        peer.addTrack?.(track, capturedStream);
      }
      return capturedStream;
    },

    attachAudioStream(stream) {
      if (!stream || (typeof stream.getAudioTracks !== 'function' && typeof stream.getTracks !== 'function')) {
        throw new Error('Microphone stream is unavailable');
      }
      detachAudioStreamInternal();
      const peer = ensurePeer();
      const audioTracks =
        typeof stream.getAudioTracks === 'function'
          ? stream.getAudioTracks()
          : (stream.getTracks?.() ?? []).filter((track) => track?.kind === 'audio');
      audioStream = stream;
      audioSenders = audioTracks
        .map((track) => peer.addTrack?.(track, stream))
        .filter(Boolean);
      return audioStream;
    },

    detachAudioStream() {
      detachAudioStreamInternal();
    },

    async start({ initiator = role === 'host' } = {}) {
      stopped = false;
      const peer = ensurePeer();
      if (initiator) {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        await api?.together?.sendSignal?.(
          roomId,
          {
            type: 'offer',
            payload: {
              type: offer.type ?? 'offer',
              sdp: offer.sdp ?? '',
            },
          },
          { isGuest }
        );
      }
      return peer;
    },

    async processSignals(signals = []) {
      if (stopped || !Array.isArray(signals) || signals.length === 0) {
        return;
      }
      const peer = ensurePeer();
      for (const signal of signals) {
        if (typeof signal?.seq === 'number' && signal.seq > afterSeq) {
          afterSeq = signal.seq;
        }
        if (signal?.type === 'offer') {
          await applyRemoteDescription(peer, signal.payload);
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          await api?.together?.sendSignal?.(
            roomId,
            {
              type: 'answer',
              payload: {
                type: answer.type ?? 'answer',
                sdp: answer.sdp ?? '',
              },
            },
            { isGuest }
          );
        } else if (signal?.type === 'answer') {
          await applyRemoteDescription(peer, signal.payload);
        } else if (signal?.type === 'ice_candidate') {
          // Independent HTTP requests can deliver ICE before the offer or answer.
          if (hasRemoteDescription) await peer.addIceCandidate(signal.payload);
          else earlyCandidates.push(signal.payload);
        }
      }
    },

    async pollOnce() {
      if (stopped || polling) {
        return { signals: [], latestSeq: afterSeq };
      }
      polling = true;
      try {
        const response = await api?.together?.pollSignals?.(roomId, { afterSeq, isGuest });
        await this.processSignals(response?.signals ?? []);
        if (typeof response?.latestSeq === 'number' && response.latestSeq > afterSeq) {
          afterSeq = response.latestSeq;
        }
        return response;
      } finally {
        polling = false;
      }
    },

    stop() {
      stopped = true;
      earlyCandidates.length = 0;
      hasRemoteDescription = false;
      teardownTracksAndPeer();
    },
  };
}
