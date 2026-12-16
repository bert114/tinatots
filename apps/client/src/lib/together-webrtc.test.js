import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_TOGETHER_ICE_SERVERS,
  createTogetherPeerController,
  resolveTogetherIceServers,
} from './together-webrtc';

function createMockPeerClass() {
  const instances = [];

  class MockPeerConnection {
    constructor(config) {
      this.config = config;
      this.connectionState = 'new';
      this.iceConnectionState = 'new';
      this.addedTracks = [];
      this.remoteDescriptions = [];
      this.iceCandidates = [];
      this.closed = false;
      this.createOffer = vi.fn().mockResolvedValue({ type: 'offer', sdp: 'v=0-offer' });
      this.createAnswer = vi.fn().mockResolvedValue({ type: 'answer', sdp: 'v=0-answer' });
      this.setLocalDescription = vi.fn().mockResolvedValue(undefined);
      this.setRemoteDescription = vi.fn(async (desc) => {
        this.remoteDescriptions.push(desc);
      });
      this.addIceCandidate = vi.fn(async (cand) => {
        this.iceCandidates.push(cand);
      });
      this.addTrack = vi.fn((track, stream) => {
        this.addedTracks.push({ track, stream });
        return { id: `sender-${this.addedTracks.length}`, track };
      });
      this.removeTrack = vi.fn((sender) => {
        this.removedSenders = this.removedSenders ?? [];
        this.removedSenders.push(sender);
      });
      this.close = vi.fn(() => {
        this.closed = true;
      });
      instances.push(this);
    }
  }

  return { MockPeerConnection, instances };
}

describe('together-webrtc peer controller', () => {
  it('attaches only cutout canvas streams, exchanges offer/answer/ICE, and notifies on disconnect', async () => {
    const { MockPeerConnection, instances } = createMockPeerClass();
    const sendSignal = vi.fn().mockResolvedValue({
      signal: {
        seq: 1,
        fromRole: 'host',
        type: 'offer',
        payload: { type: 'offer', sdp: 'v=0-offer' },
        createdAt: '2026-12-16T06:00:00.000Z',
      },
    });
    const pollSignals = vi.fn().mockResolvedValue({
      signals: [
        {
          seq: 2,
          fromRole: 'guest',
          type: 'answer',
          payload: { type: 'answer', sdp: 'v=0-answer' },
          createdAt: '2026-12-16T06:00:01.000Z',
        },
        {
          seq: 3,
          fromRole: 'guest',
          type: 'ice_candidate',
          payload: { candidate: 'cand:1', sdpMid: '0', sdpMLineIndex: 0 },
          createdAt: '2026-12-16T06:00:02.000Z',
        },
      ],
      latestSeq: 3,
    });

    const onRemoteStream = vi.fn();
    const onDisconnected = vi.fn();
    const controller = createTogetherPeerController({
      roomId: 'tgr_1',
      role: 'host',
      api: { together: { sendSignal, pollSignals } },
      PeerConnectionCtor: MockPeerConnection,
      onRemoteStream,
      onDisconnected,
    });

    const cutoutTrackStop = vi.fn();
    const fakeCutoutCanvas = {
      captureStream: vi.fn(() => ({
        getTracks: () => [{ id: 'cutout-track', stop: cutoutTrackStop }],
      })),
    };

    controller.attachCutoutCanvas(fakeCutoutCanvas, { fps: 15 });
    expect(fakeCutoutCanvas.captureStream).toHaveBeenCalledWith(15);

    await controller.start({ initiator: true });
    const pc = instances[0];
    expect(pc.addedTracks).toHaveLength(1);
    expect(sendSignal).toHaveBeenCalledWith(
      'tgr_1',
      { type: 'offer', payload: { type: 'offer', sdp: 'v=0-offer' } },
      { isGuest: false }
    );

    await controller.pollOnce();
    expect(pc.remoteDescriptions).toEqual([{ type: 'answer', sdp: 'v=0-answer' }]);
    expect(pc.iceCandidates).toEqual([
      { candidate: 'cand:1', sdpMid: '0', sdpMLineIndex: 0 },
    ]);
    expect(controller.getAfterSeq()).toBe(3);

    // Remote track & disconnect hooks
    const remoteStream = { id: 'remote-cutout-stream' };
    pc.ontrack({ streams: [remoteStream] });
    expect(onRemoteStream).toHaveBeenCalledWith(remoteStream);

    pc.connectionState = 'failed';
    pc.onconnectionstatechange();
    expect(onDisconnected).toHaveBeenCalledWith('failed');

    controller.stop();
    expect(cutoutTrackStop).toHaveBeenCalledTimes(1);
    expect(pc.closed).toBe(true);
  });

  it('answers incoming offers when initialized as guest', async () => {
    const { MockPeerConnection, instances } = createMockPeerClass();
    const sendSignal = vi.fn().mockResolvedValue({
      signal: {
        seq: 2,
        fromRole: 'guest',
        type: 'answer',
        payload: { type: 'answer', sdp: 'v=0-answer' },
        createdAt: '2026-12-16T06:00:01.000Z',
      },
    });

    const controller = createTogetherPeerController({
      roomId: 'tgr_1',
      role: 'guest',
      api: { together: { sendSignal, pollSignals: vi.fn() } },
      PeerConnectionCtor: MockPeerConnection,
    });

    await controller.start({ initiator: false });
    const earlyCandidate = { candidate: 'cand:1', sdpMid: '0', sdpMLineIndex: 0 };
    await controller.processSignals([{ seq: 1, type: 'ice_candidate', payload: earlyCandidate }]);
    expect(instances[0].iceCandidates).toEqual([]);
    await controller.processSignals([
      {
        seq: 2,
        fromRole: 'host',
        type: 'offer',
        payload: { type: 'offer', sdp: 'v=0-offer' },
        createdAt: '2026-12-16T06:00:00.000Z',
      },
    ]);

    const pc = instances[0];
    expect(pc.iceCandidates).toEqual([earlyCandidate]);
    expect(pc.createAnswer).toHaveBeenCalledTimes(1);
    expect(sendSignal).toHaveBeenCalledWith(
      'tgr_1',
      { type: 'answer', payload: { type: 'answer', sdp: 'v=0-answer' } },
      { isGuest: true }
    );
  });

  it('attaches and detaches optional audio tracks separately from cutout canvas stream (TOG-07)', async () => {
    const { MockPeerConnection, instances } = createMockPeerClass();
    const controller = createTogetherPeerController({
      roomId: 'tgr_1',
      role: 'host',
      api: { together: { sendSignal: vi.fn(), pollSignals: vi.fn() } },
      PeerConnectionCtor: MockPeerConnection,
    });

    const cutoutTrackStop = vi.fn();
    const audioTrackStop = vi.fn();
    controller.attachCutoutCanvas({
      captureStream: () => ({
        getTracks: () => [{ id: 'cutout-video', kind: 'video', stop: cutoutTrackStop }],
      }),
    });

    controller.attachAudioStream({
      getAudioTracks: () => [{ id: 'mic-audio', kind: 'audio', stop: audioTrackStop }],
      getTracks: () => [
        { id: 'mic-audio', kind: 'audio', stop: audioTrackStop },
        { id: 'stray-video', kind: 'video', stop: vi.fn() },
      ],
    });

    const pc = instances[0];
    expect(pc.addedTracks).toHaveLength(2);
    expect(pc.addedTracks.map((entry) => entry.track.id)).toEqual(['cutout-video', 'mic-audio']);

    controller.detachAudioStream();
    expect(pc.removeTrack).toHaveBeenCalledTimes(1);
    expect(audioTrackStop).toHaveBeenCalledTimes(1);
    expect(cutoutTrackStop).not.toHaveBeenCalled();

    controller.stop();
    expect(cutoutTrackStop).toHaveBeenCalledTimes(1);
    expect(pc.closed).toBe(true);
  });

  it('parses configurable STUN/TURN ICE servers from JSON and falls back cleanly', () => {
    const customJson = JSON.stringify([
      { urls: 'stun:stun.example.com:3478' },
      { urls: ['turn:turn.example.com:3478'], username: 'u', credential: 'p' },
    ]);
    expect(resolveTogetherIceServers(customJson)).toHaveLength(2);
    expect(resolveTogetherIceServers('not-valid-json')).toEqual(DEFAULT_TOGETHER_ICE_SERVERS);
    expect(resolveTogetherIceServers('[]')).toEqual(DEFAULT_TOGETHER_ICE_SERVERS);
    expect(resolveTogetherIceServers('')).toEqual(DEFAULT_TOGETHER_ICE_SERVERS);
  });
});
