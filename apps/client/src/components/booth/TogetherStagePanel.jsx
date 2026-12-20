import {
  TOGETHER_DEFAULT_GUEST_TRANSFORM,
  TOGETHER_DEFAULT_HOST_TRANSFORM,
  TOGETHER_FILTERS,
  TOGETHER_FRAMES,
  TOGETHER_MAX_SYNC_DELTA_MS,
  TOGETHER_POSE_PROMPTS,
  TOGETHER_PROPS,
  TOGETHER_SCENES,
  TOGETHER_SHOT_COUNTS,
  TOGETHER_TRANSFORM_LIMITS,
} from '@photostudio/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  CameraOff,
  Check,
  Clock,
  Download,
  FlipHorizontal2,
  Mic,
  MicOff,
  Pause,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { triggerBlobDownload } from '../../lib/download';
import {
  computeScheduledShutterDelayMs,
  estimateTogetherClockOffset,
} from '../../lib/together-clock';
import { createTogetherCutoutController } from '../../lib/together-cutout';
import { createTogetherVoiceController } from '../../lib/together-voice';
import { createTogetherPeerController } from '../../lib/together-webrtc';
import {
  TOGETHER_SCENE_PALETTES,
  TOGETHER_STAGE_HEIGHT,
  TOGETHER_STAGE_WIDTH,
  applyPinchScaleToTransform,
  applyPointerDragToTransform,
  clampTogetherTransform,
  computeParticipantStageBox,
  exportTogetherResultToBlob,
  getTogetherResultDimensions,
  preloadTogetherShotImages,
  renderTogetherResultCanvas,
  renderTogetherSceneCanvas,
} from '../../lib/together-scene';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

const CAMERA_STATE_LABELS = {
  off: 'Camera off',
  previewing_privately: 'Previewing privately',
  sharing: 'Sharing cutout',
  paused_error: 'Paused (check cutout)',
  reconnecting: 'Reconnecting...',
};

const MOVE_STEP = 0.06;
const SCALE_STEP = 0.15;

const PEER_STATE_LABELS = {
  new: 'Connecting live preview...',
  connecting: 'Connecting live preview...',
  connected: 'Live peer connected',
  disconnected: 'Live link paused',
  failed: 'Live link paused',
  closed: 'Live link paused',
};

// A new page has no streams, even when the server still shows the previous
// page sharing. Reset only our slot before mounting the peer and shutter.
export function TogetherRoomStage(props) {
  const { api, roomId, role, stage, onStageUpdated } = props;
  const slot = stage[role];
  const [needsReset, setNeedsReset] = useState(() =>
    slot?.cameraState === 'sharing' || slot?.cameraState === 'previewing_privately' ||
    slot?.micMuted === false
  );
  const started = useRef(false);
  const { mutate: reset, isError } = useMutation({
    mutationFn: () => api.together.updateParticipant(roomId, {
      cameraState: 'off', micMuted: true, shareConsentGiven: false,
    }, { isGuest: role === 'guest' }),
    onSuccess: (result) => {
      onStageUpdated(result.stage);
      setNeedsReset(false);
    },
  });

  useEffect(() => {
    if (!needsReset || started.current) return;
    started.current = true;
    reset();
  }, [needsReset, reset]);

  if (!needsReset) return <TogetherStagePanel {...props} />;
  if (isError) {
    return (
      <div role="alert" className="text-sm font-bold">
        Unable to restore the room. Your camera and microphone are off.{' '}
        <button type="button" className={`min-h-11 underline ${PRESS_FX}`} onClick={() => reset()}>
          Retry
        </button>
      </div>
    );
  }
  return <p role="status">Rejoining with your camera and microphone off…</p>;
}

export function TogetherStagePanel({
  roomId,
  role,
  stage,
  partnerName,
  api,
  onStageUpdated,
  createCutoutController = createTogetherCutoutController,
  createVoiceController = createTogetherVoiceController,
  createPeerController = createTogetherPeerController,
  signalPollIntervalMs = 1500,
  canSaveToLibrary,
}) {
  const stageHeadingId = useId();
  const canvasRef = useRef(null);
  const reviewCanvasRef = useRef(null);
  const hiddenVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const cutoutControllerRef = useRef(null);
  const voiceControllerRef = useRef(null);
  const peerControllerRef = useRef(null);
  const peerCutoutAttachedRef = useRef(false);
  const peerAudioAttachedRef = useRef(false);
  const disconnectReportedRef = useRef(false);
  const createPeerControllerRef = useRef(createPeerController);
  const onStageUpdatedRef = useRef(onStageUpdated);
  const ownMicMutedRef = useRef(true);
  const clockSyncRef = useRef({ offsetMs: 0, rttMs: null, synced: false });
  createPeerControllerRef.current = createPeerController;
  onStageUpdatedRef.current = onStageUpdated;
  const localCutoutCanvasRef = useRef(null);
  const rafIdRef = useRef(null);
  const queryClient = useQueryClient();
  const [stageError, setStageError] = useState(null);
  const [cutoutFailureMessage, setCutoutFailureMessage] = useState(null);
  const [micNotice, setMicNotice] = useState(null);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [isTogglingMic, setIsTogglingMic] = useState(false);
  const [localCutoutVersion, setLocalCutoutVersion] = useState(0);
  const [peerConnectionState, setPeerConnectionState] = useState('idle');
  const [remoteStreamVersion, setRemoteStreamVersion] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [countdownNowMs, setCountdownNowMs] = useState(() => Date.now());
  const [saveState, setSaveState] = useState({ status: 'idle', message: '' });
  const [dragTransform, setDragTransform] = useState(null);
  const submittedShotKeyRef = useRef(null);
  const stageContainerRef = useRef(null);
  const activePointersRef = useRef(new Map());
  const gestureRef = useRef(null);

  const isHost = role === 'host';
  const allowLibrarySave = typeof canSaveToLibrary === 'boolean' ? canSaveToLibrary : isHost;
  const ownSlot = isHost ? stage?.host : stage?.guest;
  const partnerSlot = isHost ? stage?.guest : stage?.host;
  ownMicMutedRef.current = Boolean(ownSlot?.micMuted);
  const capture = stage?.capture ?? {
    phase: 'posing',
    countdownEndsAt: null,
    activeShotIndex: null,
    retakingShotIndex: null,
    shots: [],
    resultVersion: 0,
    approvals: { host: false, guest: false },
    mutuallyApproved: false,
  };
  const scenePalette =
    TOGETHER_SCENE_PALETTES[stage?.sceneId] ?? TOGETHER_SCENE_PALETTES.cozy_cafe;
  const bothSharing =
    stage?.host?.cameraState === 'sharing' && stage?.guest?.cameraState === 'sharing';
  const isCountdown = capture.phase === 'countdown';
  const isReview = capture.phase === 'review';
  const ownApproved = Boolean(isHost ? capture.approvals?.host : capture.approvals?.guest);
  const partnerApproved = Boolean(isHost ? capture.approvals?.guest : capture.approvals?.host);
  const activeShot =
    typeof capture.activeShotIndex === 'number'
      ? capture.shots?.[capture.activeShotIndex] ?? null
      : null;
  const ownAlreadySubmittedActiveShot = Boolean(activeShot?.[role]);
  const reviewDimensions = getTogetherResultDimensions(stage?.shotCount);

  const displayStage = useMemo(() => {
    if (!stage || !dragTransform) {
      return stage;
    }
    const slotKey = isHost ? 'host' : 'guest';
    const current = stage[slotKey];
    if (!current) {
      return stage;
    }
    return {
      ...stage,
      [slotKey]: {
        ...current,
        transform: dragTransform,
      },
    };
  }, [stage, isHost, dragTransform]);

  const hostBox = useMemo(
    () =>
      displayStage?.host
        ? computeParticipantStageBox(
            displayStage.host.transform,
            TOGETHER_STAGE_WIDTH,
            TOGETHER_STAGE_HEIGHT
          )
        : null,
    [displayStage?.host]
  );
  const guestBox = useMemo(
    () =>
      displayStage?.guest
        ? computeParticipantStageBox(
            displayStage.guest.transform,
            TOGETHER_STAGE_WIDTH,
            TOGETHER_STAGE_HEIGHT
          )
        : null,
    [displayStage?.guest]
  );

  function getCutoutController() {
    if (!cutoutControllerRef.current) {
      cutoutControllerRef.current = createCutoutController();
    }
    return cutoutControllerRef.current;
  }

  function getVoiceController() {
    if (!voiceControllerRef.current) {
      voiceControllerRef.current = createVoiceController();
    }
    return voiceControllerRef.current;
  }

  const stopVoiceStream = useCallback(() => {
    voiceControllerRef.current?.stop?.();
  }, []);

  const stopCutoutLoopAndMedia = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame?.(rafIdRef.current);
      rafIdRef.current = null;
    }
    cutoutControllerRef.current?.stop?.();
    localCutoutCanvasRef.current = null;
    if (hiddenVideoRef.current && 'srcObject' in hiddenVideoRef.current) {
      hiddenVideoRef.current.srcObject = null;
    }
  }, []);

  const stopPeerConnection = useCallback(() => {
    peerControllerRef.current?.stop?.();
    peerControllerRef.current = null;
    peerCutoutAttachedRef.current = false;
    peerAudioAttachedRef.current = false;
    if (remoteVideoRef.current && 'srcObject' in remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    if (remoteAudioRef.current && 'srcObject' in remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    setPeerConnectionState('idle');
  }, []);

  useEffect(() => () => {
    stopCutoutLoopAndMedia();
    stopVoiceStream();
    stopPeerConnection();
  }, [stopCutoutLoopAndMedia, stopVoiceStream, stopPeerConnection]);

  useEffect(() => {
    if (typeof api?.together?.getServerTime !== 'function') {
      return undefined;
    }
    let cancelled = false;
    estimateTogetherClockOffset(() => api.together.getServerTime(), { samples: 3 }).then(
      (result) => {
        if (!cancelled) {
          clockSyncRef.current = result;
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [api, roomId]);

  useEffect(() => {
    if (
      ownSlot?.cameraState === 'off' ||
      ownSlot?.cameraState === 'paused_error' ||
      ownSlot?.cameraState === 'reconnecting'
    ) {
      stopCutoutLoopAndMedia();
    }
    if (ownSlot?.cameraState === 'reconnecting' || ownSlot?.micMuted) {
      stopVoiceStream();
    }
  }, [ownSlot?.cameraState, ownSlot?.micMuted, stopCutoutLoopAndMedia, stopVoiceStream]);

  const canStreamPeer =
    bothSharing &&
    typeof api?.together?.sendSignal === 'function' &&
    typeof api?.together?.pollSignals === 'function';

  useEffect(() => {
    if (!canStreamPeer) {
      disconnectReportedRef.current = false;
      stopPeerConnection();
      return undefined;
    }

    let cancelled = false;
    let pollIntervalId = null;

    try {
      const controller = createPeerControllerRef.current({
        roomId,
        role,
        api,
        onRemoteStream: (stream) => {
          if (cancelled) {
            return;
          }
          if (remoteVideoRef.current && 'srcObject' in remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = stream;
            remoteVideoRef.current.play?.().catch?.(() => {});
          }
          if (remoteAudioRef.current && 'srcObject' in remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = stream;
            remoteAudioRef.current.play?.().catch?.(() => {});
          }
          setRemoteStreamVersion((v) => v + 1);
        },
        onConnectionStateChange: (nextState) => {
          if (!cancelled) {
            setPeerConnectionState(nextState || 'connecting');
          }
        },
        onDisconnected: () => {
          if (cancelled || disconnectReportedRef.current) {
            return;
          }
          disconnectReportedRef.current = true;
          stopCutoutLoopAndMedia();
          stopVoiceStream();
          stopPeerConnection();
          setLiveAnnouncement('Connection lost. Media sharing paused.');
          if (typeof api?.together?.reportInterruption === 'function') {
            api.together
              .reportInterruption(roomId, { isGuest: !isHost })
              .then((res) => {
                if (res?.stage) {
                  onStageUpdatedRef.current?.(res.stage);
                }
              })
              .catch(() => {});
          }
        },
      });

      peerControllerRef.current = controller;
      setPeerConnectionState('connecting');

      if (
        localCutoutCanvasRef.current &&
        typeof localCutoutCanvasRef.current.captureStream === 'function'
      ) {
        controller.attachCutoutCanvas?.(localCutoutCanvasRef.current);
        peerCutoutAttachedRef.current = true;
      }

      if (
        !ownMicMutedRef.current &&
        voiceControllerRef.current?.isActive?.() &&
        voiceControllerRef.current.getStream?.()
      ) {
        controller.attachAudioStream?.(voiceControllerRef.current.getStream());
        peerAudioAttachedRef.current = true;
      }

      Promise.resolve(controller.start?.({ initiator: isHost })).catch(() => {
        if (!cancelled) {
          setPeerConnectionState('idle');
        }
      });
      Promise.resolve(controller.pollOnce?.()).catch(() => {});

      if (typeof window !== 'undefined' && typeof window.setInterval === 'function') {
        pollIntervalId = window.setInterval(() => {
          if (!cancelled) {
            Promise.resolve(controller.pollOnce?.()).catch(() => {});
          }
        }, signalPollIntervalMs);
      }
    } catch {
      stopPeerConnection();
    }

    return () => {
      cancelled = true;
      if (pollIntervalId !== null && typeof window !== 'undefined') {
        window.clearInterval?.(pollIntervalId);
      }
      stopPeerConnection();
    };
  }, [
    canStreamPeer,
    roomId,
    role,
    isHost,
    api,
    signalPollIntervalMs,
    stopCutoutLoopAndMedia,
    stopVoiceStream,
    stopPeerConnection,
  ]);

  useEffect(() => {
    const controller = peerControllerRef.current;
    if (!controller || !canStreamPeer) {
      return;
    }
    if (
      !peerCutoutAttachedRef.current &&
      localCutoutCanvasRef.current &&
      typeof localCutoutCanvasRef.current.captureStream === 'function'
    ) {
      try {
        controller.attachCutoutCanvas?.(localCutoutCanvasRef.current);
        peerCutoutAttachedRef.current = true;
      } catch {
        // Ignore captureStream attachment failures in unsupported environments.
      }
    }
    if (
      !ownSlot?.micMuted &&
      !peerAudioAttachedRef.current &&
      voiceControllerRef.current?.isActive?.() &&
      voiceControllerRef.current.getStream?.()
    ) {
      try {
        controller.attachAudioStream?.(voiceControllerRef.current.getStream());
        peerAudioAttachedRef.current = true;
      } catch {
        // Ignore audio attachment failures.
      }
    } else if (ownSlot?.micMuted && peerAudioAttachedRef.current) {
      controller.detachAudioStream?.();
      peerAudioAttachedRef.current = false;
    }
  }, [canStreamPeer, localCutoutVersion, ownSlot?.micMuted]);

  useEffect(() => {
    if (ownSlot?.cameraState === 'reconnecting') {
      setLiveAnnouncement('Connection paused. Select Resume private preview when ready.');
    } else if (partnerSlot?.cameraState === 'reconnecting') {
      setLiveAnnouncement(`${partnerName} is reconnecting. Media sharing is paused.`);
    }
  }, [ownSlot?.cameraState, partnerSlot?.cameraState, partnerName]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !displayStage) {
      return;
    }
    const ctx = canvas.getContext?.('2d');
    if (!ctx) {
      return;
    }
    const showLocalCutout =
      (ownSlot?.cameraState === 'previewing_privately' || ownSlot?.cameraState === 'sharing') &&
      Boolean(localCutoutCanvasRef.current);
    const partnerRole = isHost ? 'guest' : 'host';
    const showPartnerCutout =
      partnerSlot?.cameraState === 'sharing' && Boolean(remoteVideoRef.current?.srcObject);
    const cutouts = {};
    if (showLocalCutout) {
      cutouts[role] = localCutoutCanvasRef.current;
    }
    if (showPartnerCutout) {
      cutouts[partnerRole] = remoteVideoRef.current;
    }
    renderTogetherSceneCanvas(ctx, {
      stage: displayStage,
      width: TOGETHER_STAGE_WIDTH,
      height: TOGETHER_STAGE_HEIGHT,
      cutouts,
    });
  }, [
    displayStage,
    role,
    isHost,
    ownSlot?.cameraState,
    partnerSlot?.cameraState,
    localCutoutVersion,
    remoteStreamVersion,
  ]);

  useEffect(() => {
    if (!isReview || !stage) {
      return undefined;
    }
    let cancelled = false;
    preloadTogetherShotImages(stage).then((shotImages) => {
      if (cancelled) {
        return;
      }
      const canvas = reviewCanvasRef.current;
      const ctx = canvas?.getContext?.('2d');
      if (!ctx) {
        return;
      }
      renderTogetherResultCanvas(ctx, { stage, shotImages });
    });
    return () => {
      cancelled = true;
    };
  }, [isReview, stage]);

  useEffect(() => {
    setSaveState({ status: 'idle', message: '' });
  }, [capture.resultVersion, capture.phase]);

  useEffect(() => {
    if (!isCountdown) {
      submittedShotKeyRef.current = null;
      return undefined;
    }
    const intervalId = window.setInterval(() => {
      setCountdownNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(intervalId);
  }, [isCountdown]);

  useEffect(() => {
    if (!isCountdown || typeof capture.activeShotIndex !== 'number') {
      return;
    }
    setLiveAnnouncement(
      `Countdown started for shot ${capture.activeShotIndex + 1} of ${stage?.shotCount ?? 1}.`
    );
  }, [isCountdown, capture.activeShotIndex, stage?.shotCount]);

  useEffect(() => {
    if (capture.mutuallyApproved) {
      setLiveAnnouncement('Both participants approved! Download is now unlocked.');
    }
  }, [capture.mutuallyApproved]);

  const cancelCountdownMutation = useMutation({
    mutationFn: () => api.together.cancelCountdown(roomId, { isGuest: !isHost }),
    onMutate: () => setStageError(null),
    onSuccess: (data) => {
      onStageUpdated?.(data.stage);
      setLiveAnnouncement('Countdown cancelled. Ready checks cleared.');
    },
    onError: (err) => {
      setStageError(err?.message || 'Could not cancel the countdown.');
    },
  });

  const submitShotMutation = useMutation({
    mutationFn: async ({ shotIndex }) => {
      let snapshotDataUrl = null;
      const controller = cutoutControllerRef.current;
      if (controller?.isActive?.() && hiddenVideoRef.current) {
        try {
          snapshotDataUrl = controller.captureCutoutDataUrl(hiddenVideoRef.current);
        } catch (err) {
          stopCutoutLoopAndMedia();
          const msg = err?.message || 'Background removal paused. Raw camera feed is never shared.';
          setCutoutFailureMessage(msg);
          setLiveAnnouncement(msg);
          participantMutation.mutate({ cameraState: 'paused_error' });
          throw err;
        }
      }
      const shotPayload = { shotIndex };
      if (snapshotDataUrl) {
        shotPayload.snapshotDataUrl = snapshotDataUrl;
      }
      if (clockSyncRef.current?.synced) {
        shotPayload.clientCapturedAtMs = Date.now();
        shotPayload.clockOffsetMs = clockSyncRef.current.offsetMs;
      }
      return api.together.submitShot(roomId, shotPayload, { isGuest: !isHost });
    },
    onMutate: () => setStageError(null),
    onSuccess: (data) => {
      onStageUpdated?.(data.stage);
      setLiveAnnouncement('Shot captured.');
    },
    onError: (err) => {
      setStageError(err?.message || 'Could not capture this shot.');
    },
  });

  const retakeMutation = useMutation({
    mutationFn: (payload) =>
      api.together.retakeReview(roomId, payload, { isGuest: !isHost }),
    onMutate: () => setStageError(null),
    onSuccess: (data) => {
      onStageUpdated?.(data.stage);
      setLiveAnnouncement('Retake requested. Previous approvals were cleared.');
    },
    onError: (err) => {
      setStageError(err?.message || 'Could not start retake.');
    },
  });

  const approveMutation = useMutation({
    mutationFn: ({ resultVersion, approved }) =>
      api.together.approveResult(roomId, { resultVersion, approved }, { isGuest: !isHost }),
    onMutate: () => setStageError(null),
    onSuccess: (data, variables) => {
      onStageUpdated?.(data.stage);
      if (variables.approved) {
        setLiveAnnouncement(
          data.stage.capture?.mutuallyApproved
            ? 'Both approved! Download and save are ready.'
            : 'You approved this result. Waiting for your partner.'
        );
      } else {
        setLiveAnnouncement('Your approval was withdrawn.');
      }
    },
    onError: (err) => {
      setStageError(err?.message || 'Could not update your approval.');
    },
  });

  const saveToLibraryMutation = useMutation({
    mutationFn: async () => {
      const filename =
        Number(stage?.shotCount) === 3
          ? 'together-booth-strip.jpg'
          : 'together-booth-photo.jpg';
      const blob = await exportTogetherResultToBlob(stage, {
        mimeType: 'image/jpeg',
        quality: 0.92,
      });
      const file = new File([blob], filename, { type: 'image/jpeg' });
      const presign = await api.photos.presignBatch([
        {
          filename,
          mimeType: 'image/jpeg',
          sizeBytes: file.size,
        },
      ]);
      const presignItem = presign?.items?.[0];
      if (!presignItem) {
        throw new Error('Could not prepare Library upload.');
      }
      await api.photos.uploadBinary(presignItem, file);
      return api.photos.complete(presignItem.photoId);
    },
    onMutate: () => {
      setSaveState({ status: 'saving', message: '' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['photos'] });
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      setSaveState({ status: 'saved', message: 'Saved to your Library.' });
      setLiveAnnouncement('Together Booth photo saved to your Library.');
    },
    onError: (err) => {
      setSaveState({
        status: 'error',
        message:
          err?.message ||
          'Could not save to your Library. You can still download your photo.',
      });
    },
  });

  useEffect(() => {
    if (
      !isCountdown ||
      typeof capture.activeShotIndex !== 'number' ||
      !capture.countdownEndsAt ||
      ownAlreadySubmittedActiveShot ||
      typeof api?.together?.submitShot !== 'function'
    ) {
      return undefined;
    }

    const shotKey = `${capture.resultVersion}:${capture.activeShotIndex}`;
    if (submittedShotKeyRef.current === shotKey) {
      return undefined;
    }

    const delayMs = computeScheduledShutterDelayMs(capture.countdownEndsAt, {
      clockOffsetMs: clockSyncRef.current?.offsetMs ?? 0,
    });
    const timerId = window.setTimeout(() => {
      if (submittedShotKeyRef.current === shotKey) {
        return;
      }
      submittedShotKeyRef.current = shotKey;
      submitShotMutation.mutate({ shotIndex: capture.activeShotIndex });
    }, delayMs);

    return () => window.clearTimeout(timerId);
  }, [
    isCountdown,
    capture.activeShotIndex,
    capture.countdownEndsAt,
    capture.resultVersion,
    ownAlreadySubmittedActiveShot,
    api,
    submitShotMutation,
  ]);

  const sceneMutation = useMutation({
    mutationFn: (payload) => api.together.updateScene(roomId, payload),
    onMutate: () => setStageError(null),
    onSuccess: (data) => {
      onStageUpdated?.(data.room.stage, data.room);
      const nextScene = TOGETHER_SCENES.find((s) => s.id === data.room.stage.sceneId);
      const nextFilter = TOGETHER_FILTERS.find((f) => f.id === data.room.stage.filterId);
      const nextProp = TOGETHER_PROPS.find((p) => p.id === data.room.stage.propId);
      const nextFrame = TOGETHER_FRAMES.find((f) => f.id === data.room.stage.frameId);
      setLiveAnnouncement(
        `Scene set to ${nextScene?.label || data.room.stage.sceneId}, ${data.room.stage.shotCount === 3 ? '3-photo strip' : 'single photo'} (${nextFilter?.label || 'Original'}, ${nextProp?.label || 'No prop'}, ${nextFrame?.label || 'No frame'}). Both Ready checks cleared.`
      );
    },
    onError: (err) => {
      setStageError(err?.message || 'Could not update the shared scene.');
    },
  });

  const participantMutation = useMutation({
    mutationFn: (payload) =>
      api.together.updateParticipant(roomId, payload, { isGuest: !isHost }),
    onMutate: () => setStageError(null),
    onSuccess: (data, variables) => {
      onStageUpdated?.(data.stage);
      if (variables?.resetTransform) {
        setLiveAnnouncement('Your position was reset to default.');
      } else if (variables?.transform) {
        setLiveAnnouncement('Your framing updated across both screens.');
      } else if (variables?.cameraState === 'sharing') {
        setLiveAnnouncement('You are sharing your background-removed preview.');
      } else if (variables?.cameraState === 'previewing_privately') {
        setLiveAnnouncement('Private preview active. Only you can see it.');
      } else if (variables?.cameraState === 'off') {
        setLiveAnnouncement('Camera turned off.');
      } else if (typeof variables?.ready === 'boolean') {
        setLiveAnnouncement(variables.ready ? 'You are marked Ready.' : 'Ready cancelled.');
      } else if (typeof variables?.micMuted === 'boolean') {
        setLiveAnnouncement(variables.micMuted ? 'Microphone muted.' : 'Microphone unmuted.');
      }
    },
    onError: (err) => {
      setStageError(err?.message || 'Could not update your Together Booth controls.');
    },
  });

  const resumeMutation = useMutation({
    mutationFn: () => api.together.resumeFromInterruption(roomId, { isGuest: !isHost }),
    onMutate: () => setStageError(null),
    onSuccess: (data) => {
      onStageUpdated?.(data.stage);
      setLiveAnnouncement(
        'Returned to private preview. Review your cutout before sharing again.'
      );
    },
    onError: (err) => {
      setStageError(err?.message || 'Could not resume your Together Booth preview.');
    },
  });

  const posePromptMutation = useMutation({
    mutationFn: (payload) =>
      api.together.updatePosePrompt(roomId, payload, { isGuest: !isHost }),
    onMutate: () => setStageError(null),
    onSuccess: (data) => {
      onStageUpdated?.(data.stage);
      const next = TOGETHER_POSE_PROMPTS.find((item) => item.id === data.stage?.posePromptId);
      setLiveAnnouncement(
        next ? `Pose prompt set to ${next.label}: ${next.prompt}` : 'Pose prompt hidden.'
      );
    },
    onError: (err) => {
      setStageError(err?.message || 'Could not update the shared pose prompt.');
    },
  });

  const activePosePrompt = useMemo(
    () => TOGETHER_POSE_PROMPTS.find((item) => item.id === stage?.posePromptId) ?? null,
    [stage?.posePromptId]
  );

  const countdownSecondsLeft = useMemo(() => {
    if (!isCountdown || !capture.countdownEndsAt) {
      return 0;
    }
    return Math.max(0, Math.ceil((Date.parse(capture.countdownEndsAt) - countdownNowMs) / 1000));
  }, [isCountdown, capture.countdownEndsAt, countdownNowMs]);

  if (!stage || !ownSlot) {
    return null;
  }

  const ownTransform = clampTogetherTransform(
    ownSlot.transform,
    isHost ? TOGETHER_DEFAULT_HOST_TRANSFORM : TOGETHER_DEFAULT_GUEST_TRANSFORM
  );
  const isBusy =
    isStartingCamera ||
    sceneMutation.isPending ||
    participantMutation.isPending ||
    cancelCountdownMutation.isPending ||
    submitShotMutation.isPending ||
    retakeMutation.isPending ||
    approveMutation.isPending ||
    resumeMutation.isPending;

  async function handleStartPrivatePreview() {
    setStageError(null);
    setCutoutFailureMessage(null);
    setIsStartingCamera(true);
    try {
      const controller = getCutoutController();
      const { status, stream } = await controller.start();
      if (status === 'cancelled' || !hiddenVideoRef.current) return;
      if (hiddenVideoRef.current && stream) {
        if ('srcObject' in hiddenVideoRef.current) {
          hiddenVideoRef.current.srcObject = stream;
        }
        try {
          await hiddenVideoRef.current.play?.();
        } catch {
          // Ignore autoplay restrictions on muted offscreen preview element.
        }
      }
      if (!hiddenVideoRef.current) return;
      if (hiddenVideoRef.current.readyState >= 2 && controller.isActive()) {
        localCutoutCanvasRef.current = controller.segmentFrame(hiddenVideoRef.current);
        setLocalCutoutVersion((v) => v + 1);
      }
      participantMutation.mutate({ cameraState: 'previewing_privately' });

      const scheduleTick = () => {
        if (!controller.isActive() || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
          return;
        }
        rafIdRef.current = window.requestAnimationFrame(() => {
          if (!controller.isActive()) {
            return;
          }
          const videoEl = hiddenVideoRef.current;
          if (videoEl && Number(videoEl.readyState ?? 0) >= 2) {
            try {
              localCutoutCanvasRef.current = controller.segmentFrame(videoEl);
              setLocalCutoutVersion((v) => v + 1);
            } catch (err) {
              stopCutoutLoopAndMedia();
              const msg =
                err?.message || 'Background removal paused. Raw camera feed is never shared.';
              setCutoutFailureMessage(msg);
              setLiveAnnouncement(msg);
              participantMutation.mutate({ cameraState: 'paused_error' });
              return;
            }
          }
          scheduleTick();
        });
      };
      scheduleTick();
    } catch (err) {
      stopCutoutLoopAndMedia();
      const msg =
        err?.message || 'Camera or background removal unavailable. Your raw camera was not shared.';
      setCutoutFailureMessage(msg);
      setLiveAnnouncement(msg);
      participantMutation.mutate({ cameraState: 'paused_error' });
    } finally {
      setIsStartingCamera(false);
    }
  }

  function handleTurnCameraOff() {
    stopCutoutLoopAndMedia();
    setCutoutFailureMessage(null);
    participantMutation.mutate({ cameraState: 'off' });
  }

  async function handleToggleMic() {
    setMicNotice(null);
    setStageError(null);
    if (ownSlot.micMuted) {
      setIsTogglingMic(true);
      try {
        await getVoiceController().start();
      } catch (err) {
        stopVoiceStream();
        const msg =
          err?.message || 'Microphone unavailable. Photo capture still works without voice.';
        setMicNotice(msg);
        setLiveAnnouncement(msg);
        setIsTogglingMic(false);
        return;
      }

      try {
        await participantMutation.mutateAsync({ micMuted: false });
        setLiveAnnouncement('Microphone turned on.');
      } catch {
        stopVoiceStream();
      } finally {
        setIsTogglingMic(false);
      }
      return;
    }

    stopVoiceStream();
    participantMutation.mutate({ micMuted: true });
    setLiveAnnouncement('Microphone muted.');
  }

  async function handleDownloadResult() {
    try {
      setStageError(null);
      const blob = await exportTogetherResultToBlob(stage, {
        mimeType: 'image/jpeg',
        quality: 0.92,
      });
      const filename =
        Number(stage?.shotCount) === 3
          ? 'together-booth-strip.jpg'
          : 'together-booth-photo.jpg';
      triggerBlobDownload(blob, filename);
      setLiveAnnouncement('Together Booth image downloaded.');
    } catch (err) {
      setStageError(err?.message || 'Could not download the image.');
    }
  }

  function patchTransform(delta) {
    const next = clampTogetherTransform(
      {
        x: ownTransform.x + (delta.dx ?? 0),
        y: ownTransform.y + (delta.dy ?? 0),
        scale: ownTransform.scale + (delta.dScale ?? 0),
        mirrored: delta.toggleMirror ? !ownTransform.mirrored : ownTransform.mirrored,
      },
      ownTransform
    );
    participantMutation.mutate({ transform: next });
  }

  function handleOwnSlotPointerDown(event) {
    if (isBusy) {
      return;
    }
    const pointerId = event.pointerId ?? 'primary';
    const clientX = Number.isFinite(event.clientX) ? event.clientX : 0;
    const clientY = Number.isFinite(event.clientY) ? event.clientY : 0;
    event.currentTarget.setPointerCapture?.(pointerId);
    activePointersRef.current.set(pointerId, { x: clientX, y: clientY });

    if (activePointersRef.current.size === 1) {
      gestureRef.current = {
        mode: 'drag',
        startX: clientX,
        startY: clientY,
        startTransform: ownTransform,
        latestTransform: ownTransform,
      };
    } else if (activePointersRef.current.size >= 2) {
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const startDistance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const baseTransform = dragTransform ?? ownTransform;
      gestureRef.current = {
        mode: 'pinch',
        startDistance: Math.max(1, startDistance),
        startTransform: baseTransform,
        latestTransform: baseTransform,
      };
    }
  }

  function handleOwnSlotPointerMove(event) {
    const pointerId = event.pointerId ?? 'primary';
    if (!activePointersRef.current.has(pointerId) || !gestureRef.current) {
      return;
    }
    const clientX = Number.isFinite(event.clientX) ? event.clientX : 0;
    const clientY = Number.isFinite(event.clientY) ? event.clientY : 0;
    activePointersRef.current.set(pointerId, { x: clientX, y: clientY });

    if (gestureRef.current.mode === 'drag') {
      const rect = stageContainerRef.current?.getBoundingClientRect?.();
      const stageWidthPx = rect && rect.width > 0 ? rect.width : TOGETHER_STAGE_WIDTH;
      const stageHeightPx = rect && rect.height > 0 ? rect.height : TOGETHER_STAGE_HEIGHT;
      const next = applyPointerDragToTransform(gestureRef.current.startTransform, {
        dxPx: clientX - gestureRef.current.startX,
        dyPx: clientY - gestureRef.current.startY,
        stageWidthPx,
        stageHeightPx,
      });
      gestureRef.current.latestTransform = next;
      setDragTransform(next);
    } else if (gestureRef.current.mode === 'pinch' && activePointersRef.current.size >= 2) {
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const currentDistance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const next = applyPinchScaleToTransform(gestureRef.current.startTransform, {
        startDistancePx: gestureRef.current.startDistance,
        currentDistancePx: currentDistance,
      });
      gestureRef.current.latestTransform = next;
      setDragTransform(next);
    }
  }

  function handleOwnSlotPointerEnd(event) {
    const pointerId = event.pointerId ?? 'primary';
    activePointersRef.current.delete(pointerId);
    event.currentTarget.releasePointerCapture?.(pointerId);

    if (activePointersRef.current.size === 0 && gestureRef.current) {
      const committed = gestureRef.current.latestTransform;
      const started = gestureRef.current.startTransform;
      gestureRef.current = null;
      setDragTransform(null);

      if (
        committed &&
        started &&
        (committed.x !== started.x ||
          committed.y !== started.y ||
          committed.scale !== started.scale)
      ) {
        participantMutation.mutate({ transform: committed });
      }
    }
  }

  function handleOwnSlotKeyDown(event) {
    if (isBusy) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      patchTransform({ dx: -MOVE_STEP });
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      patchTransform({ dx: MOVE_STEP });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      patchTransform({ dy: -MOVE_STEP });
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      patchTransform({ dy: MOVE_STEP });
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      patchTransform({ dScale: SCALE_STEP });
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      patchTransform({ dScale: -SCALE_STEP });
    }
  }

  return (
    <section
      data-together-stage-panel="true"
      data-stage-phase={isReview ? 'review' : isCountdown ? 'countdown' : 'setup'}
      data-both-sharing={bothSharing}
      aria-labelledby={stageHeadingId}
      className="space-y-4 rounded-[22px] border-2 border-[#C43670] bg-[#FBF4EB] p-4 text-[#6B1B3D] sm:p-5"
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>
      {/* Raw camera and incoming remote peer cutout/audio stay offscreen cleanly; never displayed raw */}
      <video ref={hiddenVideoRef} muted playsInline className="hidden" aria-hidden="true" />
      <video ref={remoteVideoRef} muted playsInline className="hidden" aria-hidden="true" />
      <audio ref={remoteAudioRef} autoPlay className="hidden" aria-hidden="true" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
          <h2 id={stageHeadingId} className="text-base font-extrabold sm:text-lg">
            Shared Scene &amp; Framing
          </h2>
          <span
            data-together-active-scene={stage.sceneId}
            className="rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5 text-xs font-extrabold"
          >
            {scenePalette.label} · {stage.shotCount === 3 ? '3-Shot Strip' : '1 Shot'}
          </span>
          {stage.filterId && stage.filterId !== 'original' ||
          stage.propId && stage.propId !== 'none' ||
          stage.frameId && stage.frameId !== 'none' ? (
            <span
              data-together-active-style="true"
              className="rounded-full border border-[#9B5672] bg-white px-2.5 py-0.5 text-xs font-extrabold"
            >
              {[
                TOGETHER_FILTERS.find((item) => item.id === stage.filterId)?.label,
                stage.propId && stage.propId !== 'none'
                  ? TOGETHER_PROPS.find((item) => item.id === stage.propId)?.label
                  : null,
                stage.frameId && stage.frameId !== 'none'
                  ? TOGETHER_FRAMES.find((item) => item.id === stage.frameId)?.label
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          ) : null}
          {peerConnectionState !== 'idle' ? (
            <span
              data-together-peer-state={peerConnectionState}
              className="rounded-full border border-[#C43670] bg-[#FBD9E5] px-2.5 py-0.5 text-xs font-extrabold"
            >
              {PEER_STATE_LABELS[peerConnectionState] || 'Live link active'}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
          <span
            data-together-slot-status="host"
            className="rounded-full border border-[#9B5672] bg-white px-2.5 py-0.5"
          >
            {stage.host.displayName}: {CAMERA_STATE_LABELS[stage.host.cameraState] || stage.host.cameraState}
            {stage.host.micMuted ? ' · Mic muted' : ' · Mic on'}
            {stage.host.ready ? ' · Ready' : ''}
          </span>
          {stage.guest ? (
            <span
              data-together-slot-status="guest"
              className="rounded-full border border-[#9B5672] bg-white px-2.5 py-0.5"
            >
              {stage.guest.displayName}:{' '}
              {CAMERA_STATE_LABELS[stage.guest.cameraState] || stage.guest.cameraState}
              {stage.guest.micMuted ? ' · Mic muted' : ' · Mic on'}
              {stage.guest.ready ? ' · Ready' : ''}
            </span>
          ) : null}
        </div>
      </div>

      {stageError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 py-2.5 text-xs font-bold"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{stageError}</span>
        </div>
      ) : null}

      {micNotice ? (
        <div
          role="status"
          data-together-mic-notice="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-2 border-[#9B5672] bg-white px-3.5 py-2.5 text-xs font-bold"
        >
          <div className="flex items-center gap-2">
            <MicOff className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
            <span>{micNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setMicNotice(null)}
            className={`inline-flex min-h-9 items-center rounded-[10px] border border-[#9B5672] bg-[#FBF4EB] px-2.5 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {ownSlot.cameraState === 'paused_error' || cutoutFailureMessage ? (
        <div
          role="alert"
          data-together-cutout-paused="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 py-2.5 text-xs font-bold"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {cutoutFailureMessage ||
                'Background removal paused. Your raw camera feed is never shared.'}
            </span>
          </div>
        </div>
      ) : null}

      {ownSlot.cameraState === 'reconnecting' || partnerSlot?.cameraState === 'reconnecting' ? (
        <div
          role="status"
          data-together-reconnecting-banner="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 py-2.5 text-xs font-bold"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#6B1B3D]" aria-hidden="true" />
            <span>
              {ownSlot.cameraState === 'reconnecting'
                ? 'Connection paused. Resume private preview before sharing your cutout again.'
                : `${partnerName} is reconnecting. Capture is paused until both are sharing again.`}
            </span>
          </div>
          {ownSlot.cameraState === 'reconnecting' ? (
            <button
              type="button"
              data-together-resume-btn="true"
              disabled={isBusy}
              onClick={() => resumeMutation.mutate()}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[12px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
            >
              <RotateCcw className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
              Resume private preview
            </button>
          ) : null}
        </div>
      ) : null}

      {isCountdown ? (
        <div
          data-together-countdown-banner="true"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border-2 border-[#C43670] bg-[#F3CC97] p-4 shadow-[0_2px_0_#C43670]"
        >
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-extrabold sm:text-base">
              <Clock className="h-5 w-5 text-[#C43670]" aria-hidden="true" />
              <span>
                Shot {(capture.activeShotIndex ?? 0) + 1} of {stage.shotCount} —{' '}
                {countdownSecondsLeft > 0 ? `${countdownSecondsLeft}s` : 'Capturing...'}
              </span>
            </div>
            <p className="text-xs font-semibold">
              {ownAlreadySubmittedActiveShot
                ? `Waiting for ${partnerName}'s shot...`
                : 'Hold your pose together across the center.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!ownAlreadySubmittedActiveShot ? (
              <button
                type="button"
                data-together-capture-shot="true"
                disabled={isBusy}
                onClick={() =>
                  submitShotMutation.mutate({ shotIndex: capture.activeShotIndex ?? 0 })
                }
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
              >
                <Camera className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                Capture shot now
              </button>
            ) : null}
            <button
              type="button"
              data-together-cancel-countdown="true"
              disabled={isBusy}
              onClick={() => cancelCountdownMutation.mutate()}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBF4EB] ${PRESS_FX}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {isReview ? (
        <div
          data-together-review-panel="true"
          className="space-y-4 rounded-[20px] border-2 border-[#C43670] bg-white p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold sm:text-base">
                Review together (Result v{capture.resultVersion})
              </h3>
              <p className="text-xs font-semibold text-[#9B5672]">
                You both need to choose Keep before either of you can save or download.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs font-extrabold">
              <span className="rounded-full border border-[#9B5672] bg-[#FBF4EB] px-2.5 py-0.5">
                You: {ownApproved ? 'Approved' : 'Not approved'}
              </span>
              <span className="rounded-full border border-[#9B5672] bg-[#FBF4EB] px-2.5 py-0.5">
                {partnerName}: {partnerApproved ? 'Approved' : 'Waiting'}
              </span>
              {(() => {
                const deltas = (capture.shots || [])
                  .map((s) => s?.captureDeltaMs)
                  .filter((d) => typeof d === 'number');
                if (deltas.length === 0) {
                  return null;
                }
                const maxDelta = Math.max(...deltas);
                return (
                  <span
                    data-together-sync-delta="true"
                    className={`rounded-full border px-2.5 py-0.5 ${
                      maxDelta <= TOGETHER_MAX_SYNC_DELTA_MS
                        ? 'border-[#9B5672] bg-[#F3CC97]/65'
                        : 'border-[#C43670] bg-[#FBC2D6]'
                    }`}
                  >
                    Sync: {maxDelta} ms
                  </span>
                );
              })()}
            </div>
          </div>

          <div className="mx-auto max-w-md overflow-hidden rounded-[16px] border-2 border-[#C43670] bg-[#1E1E20]">
            <canvas
              ref={reviewCanvasRef}
              data-together-review-canvas="true"
              width={reviewDimensions.width}
              height={reviewDimensions.height}
              aria-label={`Together Booth finished ${stage.shotCount === 3 ? '3-shot strip' : 'photo'} preview`}
              className="block h-auto w-full"
            />
          </div>

          <div className="together-review-actions flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-together-keep-btn="true"
              data-primary={!capture.mutuallyApproved}
              aria-pressed={ownApproved}
              disabled={isBusy}
              onClick={() =>
                approveMutation.mutate({
                  resultVersion: capture.resultVersion,
                  approved: !ownApproved,
                })
              }
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 px-4 text-xs font-extrabold ${PRESS_FX} ${
                ownApproved
                  ? 'border-[#C43670] bg-[#C43670] text-[#FBF4EB]'
                  : 'border-[#C43670] bg-[#F3CC97] text-[#6B1B3D] hover:bg-[#FBD9E5]'
              }`}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {ownApproved ? 'Kept (tap to undo)' : 'Keep'}
            </button>

            <button
              type="button"
              data-together-download-btn="true"
              data-primary={capture.mutuallyApproved && !allowLibrarySave}
              disabled={!capture.mutuallyApproved}
              onClick={handleDownloadResult}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
            >
              <Download className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
              Download
            </button>

            {allowLibrarySave ? (
              <button
                type="button"
                data-together-save-library-btn="true"
                data-primary={capture.mutuallyApproved}
                disabled={!capture.mutuallyApproved || saveToLibraryMutation.isPending}
                onClick={() => saveToLibraryMutation.mutate()}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#FBD9E5] px-4 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <Save className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                {saveToLibraryMutation.isPending ? 'Saving...' : 'Save to Library'}
              </button>
            ) : null}
          </div>

          {saveState.status === 'saved' ? (
            <p className="text-xs font-extrabold text-[#6B1B3D]">{saveState.message}</p>
          ) : saveState.status === 'error' ? (
            <div
              role="alert"
              className="rounded-[12px] border-2 border-[#C43670] bg-[#FBC2D6] px-3 py-2 text-xs font-bold text-[#6B1B3D]"
            >
              {saveState.message}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 border-t border-[#FBD9E5] pt-3">
            {Number(stage.shotCount) === 3
              ? [0, 1, 2].map((shotIdx) => (
                  <button
                    key={shotIdx}
                    type="button"
                    data-together-retake-shot={String(shotIdx)}
                    disabled={isBusy}
                    onClick={() =>
                      retakeMutation.mutate({ mode: 'single_shot', shotIndex: shotIdx })
                    }
                    className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#9B5672] bg-[#FBF4EB] px-3 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                    Retake shot {shotIdx + 1}
                  </button>
                ))
              : null}
            <button
              type="button"
              data-together-restart-btn="true"
              disabled={isBusy}
              onClick={() => retakeMutation.mutate({ mode: 'restart' })}
              className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#9B5672] bg-[#FBF4EB] px-3.5 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
              {Number(stage.shotCount) === 3 ? 'Restart strip' : 'Retake photo'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Continuous 3:2 Shared Scene Preview (fits whole composition on portrait & landscape) */}
      <div
        ref={stageContainerRef}
        data-together-stage-canvas="true"
        className="relative mx-auto aspect-[3/2] w-full max-w-2xl overflow-hidden rounded-[18px] border-2 border-[#C43670] bg-[#1E1E20]"
      >
        <canvas
          ref={canvasRef}
          width={TOGETHER_STAGE_WIDTH}
          height={TOGETHER_STAGE_HEIGHT}
          aria-label={`Shared scene preview: ${scenePalette.label}`}
          className="block h-full w-full object-contain"
        />

        {/* Accessible live cutout slot overlays aligned in identical percentage coordinates */}
        {[
          { slotRole: 'host', box: hostBox, slot: displayStage.host },
          { slotRole: 'guest', box: guestBox, slot: displayStage.guest },
        ]
          .filter((entry) => Boolean(entry.box && entry.slot))
          .map(({ slotRole, box, slot }) => {
            const isOwnSlot = slotRole === role;
            return (
              <div
                key={slotRole}
                data-together-stage-slot={slotRole}
                data-together-draggable-slot={isOwnSlot ? 'true' : undefined}
                data-mirrored={String(box.mirrored)}
                data-overlap-center={String(box.overlapCenter)}
                tabIndex={isOwnSlot ? 0 : undefined}
                role={isOwnSlot ? 'region' : undefined}
                aria-label={
                  isOwnSlot
                    ? 'Your cutout framing area. Drag or use arrow keys to move, plus or minus to resize.'
                    : undefined
                }
                onPointerDown={isOwnSlot ? handleOwnSlotPointerDown : undefined}
                onPointerMove={isOwnSlot ? handleOwnSlotPointerMove : undefined}
                onPointerUp={isOwnSlot ? handleOwnSlotPointerEnd : undefined}
                onPointerCancel={isOwnSlot ? handleOwnSlotPointerEnd : undefined}
                onKeyDown={isOwnSlot ? handleOwnSlotKeyDown : undefined}
                style={{
                  left: `${(box.left / TOGETHER_STAGE_WIDTH) * 100}%`,
                  top: `${(box.top / TOGETHER_STAGE_HEIGHT) * 100}%`,
                  width: `${(box.width / TOGETHER_STAGE_WIDTH) * 100}%`,
                  height: `${(box.height / TOGETHER_STAGE_HEIGHT) * 100}%`,
                }}
                className={`absolute flex flex-col items-center justify-end pb-2 ${
                  isOwnSlot
                    ? 'cursor-grab touch-none active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3CC97]'
                    : 'pointer-events-none'
                }`}
              >
                <span className="rounded-full border border-[#C43670] bg-[#FBF4EB]/95 px-2.5 py-0.5 text-[11px] font-extrabold text-[#6B1B3D]">
                  {slot.displayName}
                  {slot.cameraState !== 'sharing'
                    ? ` (${slot.cameraState === 'paused_error' ? 'Paused' : 'Not sharing'})`
                    : box.mirrored
                      ? ' · Mirrored'
                      : ''}
                </span>
              </div>
            );
          })}
      </div>

      {/* Private Preview & Consent Gate */}
      <div className="rounded-[18px] border-2 border-[#9B5672] bg-[#FBD9E5]/55 p-3.5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 text-xs font-semibold">
            <div className="flex items-center gap-1.5 font-extrabold">
              <ShieldCheck className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
              <span>Private cutout preview &amp; consent</span>
            </div>
            <p>
              Only <strong>{partnerName}</strong> will receive your background-removed image and any
              voice audio you turn on. Your raw room background is never sent. The other device
              could still take a screenshot outside PhotoStudio.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ownSlot.cameraState === 'off' || ownSlot.cameraState === 'paused_error' ? (
            <button
              type="button"
              data-together-start-preview="true"
              disabled={isBusy}
              onClick={handleStartPrivatePreview}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
            >
              <Camera className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
              {isStartingCamera
                ? 'Starting cutout...'
                : ownSlot.cameraState === 'paused_error'
                  ? 'Retry private preview'
                  : 'Start private preview'}
            </button>
          ) : null}

          {ownSlot.cameraState === 'previewing_privately' ? (
            <>
              <button
                type="button"
                data-together-share-cutout="true"
                disabled={isBusy}
                onClick={() =>
                  participantMutation.mutate({
                    shareConsentGiven: true,
                    cameraState: 'sharing',
                  })
                }
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${PRESS_FX}`}
              >
                <Check className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                Share my cutout
              </button>
              <button
                type="button"
                data-together-camera-off="true"
                disabled={isBusy}
                onClick={handleTurnCameraOff}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#9B5672] bg-[#FBF4EB] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
              >
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                Turn camera off
              </button>
            </>
          ) : null}

          {ownSlot.cameraState === 'sharing' ? (
            <>
              <button
                type="button"
                data-together-pause-sharing="true"
                disabled={isBusy}
                onClick={() =>
                  participantMutation.mutate({ cameraState: 'previewing_privately' })
                }
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#9B5672] bg-[#FBF4EB] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] ${PRESS_FX}`}
              >
                <Pause className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                Pause sharing
              </button>
              <button
                type="button"
                data-together-camera-off="true"
                disabled={isBusy}
                onClick={handleTurnCameraOff}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 border-[#9B5672] bg-[#FBF4EB] px-3.5 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBC2D6] ${PRESS_FX}`}
              >
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                Turn camera off
              </button>
            </>
          ) : null}

          <button
            type="button"
            data-together-mic-toggle="true"
            aria-pressed={!ownSlot.micMuted}
            disabled={isBusy || isTogglingMic || ownSlot.cameraState === 'reconnecting'}
            onClick={handleToggleMic}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-2 px-3.5 text-xs font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
              ownSlot.micMuted
                ? 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
                : 'border-[#C43670] bg-[#F3CC97] hover:bg-[#FBD9E5]'
            }`}
          >
            {isTogglingMic ? (
              <>
                <Mic className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                Starting mic...
              </>
            ) : ownSlot.micMuted ? (
              <>
                <MicOff className="h-4 w-4 text-[#6B1B3D]" aria-hidden="true" />
                Mic muted
              </>
            ) : (
              <>
                <Mic className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                Mic on
              </>
            )}
          </button>
        </div>
      </div>

      {/* Host Scene & Shot Format Selection */}
      {isHost ? (
        <div className="space-y-2.5 rounded-[18px] border-2 border-[#9B5672] bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide">
              Scene &amp; Format (Host)
            </span>
            <div role="group" aria-label="Shot count" className="flex gap-1.5">
              {TOGETHER_SHOT_COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  data-together-shot-option={String(count)}
                  aria-pressed={stage.shotCount === count}
                  disabled={isBusy}
                  onClick={() => sceneMutation.mutate({ shotCount: count })}
                  className={`min-h-11 rounded-full border-2 px-3 text-xs font-extrabold ${PRESS_FX} ${
                    stage.shotCount === count
                      ? 'border-[#C43670] bg-[#F3CC97]'
                      : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
                  }`}
                >
                  {count === 3 ? '3-Shot Strip' : '1 Shot'}
                </button>
              ))}
            </div>
          </div>

          <div role="group" aria-label="Shared scene options" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TOGETHER_SCENES.map((scene) => {
              const selected = stage.sceneId === scene.id;
              return (
                <button
                  key={scene.id}
                  type="button"
                  data-together-scene-option={scene.id}
                  aria-pressed={selected}
                  disabled={isBusy}
                  onClick={() => sceneMutation.mutate({ sceneId: scene.id })}
                  className={`flex min-h-11 items-center justify-between gap-2 rounded-[12px] border-2 px-3 py-2 text-left text-xs font-extrabold ${PRESS_FX} ${
                    selected
                      ? 'border-[#C43670] bg-[#F3CC97]'
                      : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
                  }`}
                >
                  <span className="truncate">{scene.label}</span>
                  {selected ? <Check className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-[#FBD9E5] pt-2.5">
            <div className="space-y-1">
              <span className="block text-[11px] font-extrabold uppercase tracking-wide text-[#9B5672]">
                Coordinated filter
              </span>
              <div role="group" aria-label="Coordinated filter options" className="flex flex-wrap gap-1.5">
                {TOGETHER_FILTERS.map((filter) => {
                  const selected = (stage.filterId ?? 'original') === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      data-together-filter-option={filter.id}
                      aria-pressed={selected}
                      disabled={isBusy}
                      onClick={() => sceneMutation.mutate({ filterId: filter.id })}
                      className={`min-h-10 rounded-full border-2 px-3 text-xs font-extrabold ${PRESS_FX} ${
                        selected
                          ? 'border-[#C43670] bg-[#F3CC97]'
                          : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
                      }`}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-extrabold uppercase tracking-wide text-[#9B5672]">
                Coordinated prop
              </span>
              <div role="group" aria-label="Coordinated prop options" className="flex flex-wrap gap-1.5">
                {TOGETHER_PROPS.map((prop) => {
                  const selected = (stage.propId ?? 'none') === prop.id;
                  return (
                    <button
                      key={prop.id}
                      type="button"
                      data-together-prop-option={prop.id}
                      aria-pressed={selected}
                      disabled={isBusy}
                      onClick={() => sceneMutation.mutate({ propId: prop.id })}
                      className={`min-h-10 rounded-full border-2 px-3 text-xs font-extrabold ${PRESS_FX} ${
                        selected
                          ? 'border-[#C43670] bg-[#F3CC97]'
                          : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
                      }`}
                    >
                      {prop.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-extrabold uppercase tracking-wide text-[#9B5672]">
                Themed frame
              </span>
              <div role="group" aria-label="Themed frame options" className="flex flex-wrap gap-1.5">
                {TOGETHER_FRAMES.map((frame) => {
                  const selected = (stage.frameId ?? 'none') === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      data-together-frame-option={frame.id}
                      aria-pressed={selected}
                      disabled={isBusy}
                      onClick={() => sceneMutation.mutate({ frameId: frame.id })}
                      className={`min-h-10 rounded-full border-2 px-3 text-xs font-extrabold ${PRESS_FX} ${
                        selected
                          ? 'border-[#C43670] bg-[#F3CC97]'
                          : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
                      }`}
                    >
                      {frame.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Optional Shared Pose Prompts (`TOG-13`, guidance stays out of saved photos) */}
      <div
        data-together-pose-prompt-panel="true"
        className="space-y-2.5 rounded-[18px] border-2 border-[#9B5672] bg-white p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <span className="block text-xs font-extrabold uppercase tracking-wide">
              Pose prompt (optional)
            </span>
            <p className="text-[11px] font-semibold text-[#9B5672]">
              You both see the guides. They stay out of the photo.
            </p>
          </div>
          {activePosePrompt ? (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-together-pose-skip="true"
                disabled={isBusy || posePromptMutation.isPending}
                onClick={() => posePromptMutation.mutate({ action: 'skip' })}
                className={`min-h-10 rounded-full border-2 border-[#9B5672] bg-[#FBF4EB] px-3 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
              >
                Skip prompt
              </button>
              <button
                type="button"
                data-together-pose-clear="true"
                disabled={isBusy || posePromptMutation.isPending}
                onClick={() => posePromptMutation.mutate({ action: 'clear' })}
                className={`min-h-10 rounded-full border-2 border-[#9B5672] bg-[#FBF4EB] px-3 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
              >
                Hide prompt
              </button>
            </div>
          ) : null}
        </div>

        {activePosePrompt ? (
          <div
            data-together-active-pose-prompt={activePosePrompt.id}
            className="rounded-[12px] border-2 border-[#C43670] bg-[#F3CC97]/55 px-3 py-2 text-xs"
          >
            <strong className="font-extrabold">{activePosePrompt.label}: </strong>
            <span className="font-semibold">{activePosePrompt.prompt}</span>
          </div>
        ) : null}

        <div role="group" aria-label="Shared pose prompts" className="flex flex-wrap gap-1.5">
          {TOGETHER_POSE_PROMPTS.map((item) => {
            const selected = stage.posePromptId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-together-pose-option={item.id}
                aria-pressed={selected}
                disabled={isBusy || posePromptMutation.isPending}
                onClick={() =>
                  posePromptMutation.mutate(
                    selected ? { action: 'clear' } : { action: 'select', posePromptId: item.id }
                  )
                }
                className={`min-h-10 rounded-full border-2 px-3 text-xs font-extrabold ${PRESS_FX} ${
                  selected
                    ? 'border-[#C43670] bg-[#F3CC97]'
                    : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Accessible Own-Slot Framing Controls + Readiness */}
      <div className="together-framing flex flex-col gap-3 rounded-[18px] border-2 border-[#9B5672] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <span className="block text-xs font-extrabold uppercase tracking-wide">
            Your position &amp; size
          </span>
          <div role="group" aria-label="Framing controls" className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-label="Move left"
              data-together-move-left="true"
              disabled={isBusy || ownTransform.x <= TOGETHER_TRANSFORM_LIMITS.minX}
              onClick={() => patchTransform({ dx: -MOVE_STEP })}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[12px] border-2 border-[#9B5672] bg-[#FBF4EB] px-2.5 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Move right"
              data-together-move-right="true"
              disabled={isBusy || ownTransform.x >= TOGETHER_TRANSFORM_LIMITS.maxX}
              onClick={() => patchTransform({ dx: MOVE_STEP })}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[12px] border-2 border-[#9B5672] bg-[#FBF4EB] px-2.5 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Move up"
              data-together-move-up="true"
              disabled={isBusy || ownTransform.y <= TOGETHER_TRANSFORM_LIMITS.minY}
              onClick={() => patchTransform({ dy: -MOVE_STEP })}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[12px] border-2 border-[#9B5672] bg-[#FBF4EB] px-2.5 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Move down"
              data-together-move-down="true"
              disabled={isBusy || ownTransform.y >= TOGETHER_TRANSFORM_LIMITS.maxY}
              onClick={() => patchTransform({ dy: MOVE_STEP })}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[12px] border-2 border-[#9B5672] bg-[#FBF4EB] px-2.5 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              data-together-zoom-out="true"
              disabled={isBusy || ownTransform.scale <= TOGETHER_TRANSFORM_LIMITS.minScale}
              onClick={() => patchTransform({ dScale: -SCALE_STEP })}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[12px] border-2 border-[#9B5672] bg-[#FBF4EB] px-2.5 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              data-together-zoom-in="true"
              disabled={isBusy || ownTransform.scale >= TOGETHER_TRANSFORM_LIMITS.maxScale}
              onClick={() => patchTransform({ dScale: SCALE_STEP })}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[12px] border-2 border-[#9B5672] bg-[#FBF4EB] px-2.5 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={ownTransform.mirrored}
              data-together-mirror="true"
              disabled={isBusy}
              onClick={() => patchTransform({ toggleMirror: true })}
              className={`inline-flex min-h-11 items-center gap-1 rounded-[12px] border-2 px-3 text-xs font-extrabold ${PRESS_FX} ${
                ownTransform.mirrored
                  ? 'border-[#C43670] bg-[#F3CC97]'
                  : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670]'
              }`}
            >
              <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
              Mirror
            </button>
            <button
              type="button"
              data-together-reset="true"
              disabled={isBusy}
              onClick={() => participantMutation.mutate({ resetTransform: true })}
              className={`inline-flex min-h-11 items-center gap-1 rounded-[12px] border-2 border-[#9B5672] bg-[#FBF4EB] px-3 text-xs font-extrabold hover:border-[#C43670] ${PRESS_FX}`}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        <div className="together-readiness space-y-1 sm:text-right">
          <button
            type="button"
            data-together-ready-toggle="true"
            aria-pressed={ownSlot.ready}
            disabled={isBusy || (!ownSlot.ready && !bothSharing)}
            onClick={() => participantMutation.mutate({ ready: !ownSlot.ready })}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[16px] border-2 px-5 text-xs font-extrabold shadow-[0_2px_0_#C43670] sm:text-sm ${PRESS_FX} ${
              ownSlot.ready
                ? 'border-[#C43670] bg-[#C43670] text-[#FBF4EB]'
                : 'border-[#C43670] bg-[#F3CC97] text-[#6B1B3D] hover:bg-[#FBD9E5]'
            }`}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            {ownSlot.ready ? 'Ready (tap to cancel)' : "I'm ready"}
          </button>
          {!bothSharing ? (
            <p className="text-[11px] font-bold text-[#9B5672]">
              Both of you need to share your camera before choosing Ready.
            </p>
          ) : isCountdown ? (
            <p className="text-[11px] font-extrabold text-[#C43670]">
              Counting down for shot {(capture.activeShotIndex ?? 0) + 1} of {stage.shotCount}.
            </p>
          ) : partnerSlot?.ready && ownSlot.ready ? (
            <p className="text-[11px] font-extrabold text-[#C43670]">
              Both ready! Starting countdown...
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
