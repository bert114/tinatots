export const DEFAULT_TOGETHER_WASM_PATH = '/accessories/wasm';
export const DEFAULT_TOGETHER_SEGMENTER_MODEL_PATH = '/together/selfie_segmenter.tflite';

/** Safely stops every track on a MediaStream. */
export function stopMediaStreamTracks(stream) {
  const tracks = stream?.getTracks?.();
  if (!Array.isArray(tracks)) {
    return;
  }
  for (const track of tracks) {
    try {
      track?.stop?.();
    } catch {
      // Ignore already-stopped track cleanup errors.
    }
  }
}

/**
 * Applies a person segmentation mask to ImageData and scrubs background pixels
 * (`R=0, G=0, B=0, A=0`) so no room background color ever leaks.
 */
export function applyForegroundAlphaMask(
  imageData,
  mask,
  { threshold = 0.5, feather = 0.15 } = {}
) {
  const data = imageData?.data;
  const width = Number(imageData?.width ?? 0);
  const height = Number(imageData?.height ?? 0);
  const expectedLength = width * height;

  if (!data || width <= 0 || height <= 0 || !mask || mask.length !== expectedLength) {
    throw new Error('Segmentation mask is missing or invalid');
  }

  const isByteMask = mask instanceof Uint8Array || mask instanceof Uint8ClampedArray;
  const low = Math.max(0, threshold - feather);
  const high = Math.min(1, threshold + feather);
  const span = Math.max(0.001, high - low);

  for (let i = 0; i < expectedLength; i += 1) {
    const pixelOffset = i * 4;
    let alpha = 0;

    if (isByteMask) {
      alpha = mask[i] > 0 ? 255 : 0;
    } else {
      const confidence = Number(mask[i]);
      if (!Number.isFinite(confidence)) {
        throw new Error('Segmentation mask contains non-finite values');
      }
      if (confidence >= high) {
        alpha = 255;
      } else if (confidence > low) {
        alpha = Math.round(((confidence - low) / span) * 255);
      } else {
        alpha = 0;
      }
    }

    if (alpha === 0) {
      data[pixelOffset] = 0;
      data[pixelOffset + 1] = 0;
      data[pixelOffset + 2] = 0;
      data[pixelOffset + 3] = 0;
    } else {
      data[pixelOffset + 3] = Math.round((data[pixelOffset + 3] * alpha) / 255);
    }
  }

  return imageData;
}

async function defaultCreateSegmenter({ wasmBasePath, modelAssetPath }) {
  const vision = await import('@mediapipe/tasks-vision');
  // The main-thread loader inserts a classic <script>, unlike the accessory module worker.
  const fileset = await vision.FilesetResolver.forVisionTasks(wasmBasePath);
  return vision.ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath },
    runningMode: 'VIDEO',
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
}

function createOffscreenCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function extractMaskBuffer(result) {
  const confidenceMask = result?.confidenceMasks?.[0];
  if (confidenceMask && typeof confidenceMask.getAsFloat32Array === 'function') {
    return {
      mask: confidenceMask.getAsFloat32Array(),
      close: () => confidenceMask.close?.(),
    };
  }

  const categoryMask = result?.categoryMask;
  if (categoryMask && typeof categoryMask.getAsUint8Array === 'function') {
    return {
      mask: categoryMask.getAsUint8Array(),
      close: () => categoryMask.close?.(),
    };
  }

  return { mask: null, close: () => {} };
}

/**
 * Fail-closed on-device background removal controller for Together Booth (`TOG-04`, `TOG-12`).
 * Camera access is never requested until `start()` is called, and any error stops tracks
 * without exposing raw camera frames.
 */
export function createTogetherCutoutController({
  mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : null,
  createSegmenter = defaultCreateSegmenter,
  wasmBasePath = DEFAULT_TOGETHER_WASM_PATH,
  modelAssetPath = DEFAULT_TOGETHER_SEGMENTER_MODEL_PATH,
} = {}) {
  let stream = null;
  let segmenter = null;
  let generation = 0;
  let active = false;
  let lastTimestampMs = 0;
  let workCanvas = null;
  let outputCanvas = null;

  function cleanupResources() {
    generation++;
    active = false;
    if (stream) {
      stopMediaStreamTracks(stream);
      stream = null;
    }
    if (segmenter) {
      try {
        segmenter.close?.();
      } catch {
        // Ignore segmenter close errors during teardown.
      }
      segmenter = null;
    }
    workCanvas = null;
    outputCanvas = null;
  }

  return {
    isActive() {
      return active;
    },

    getStream() {
      return stream;
    },

    async start() {
      cleanupResources();
      const attempt = generation;

      if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
        throw new Error('Camera access is unavailable on this device. Your raw camera was not shared.');
      }

      let acquiredStream = null;
      try {
        acquiredStream = await mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
      } catch {
        if (attempt !== generation) return { status: 'cancelled' };
        throw new Error(
          'Camera permission was denied or unavailable. No images were shared.'
        );
      }

      if (attempt !== generation) {
        stopMediaStreamTracks(acquiredStream);
        return { status: 'cancelled' };
      }
      // Leaving the room must also stop a camera acquired during model loading.
      stream = acquiredStream;
      try {
        const createdSegmenter = await createSegmenter({ wasmBasePath, modelAssetPath });
        if (attempt !== generation) {
          createdSegmenter?.close?.();
          return { status: 'cancelled' };
        }
        if (!createdSegmenter) {
          throw new Error('Segmenter unavailable');
        }
        segmenter = createdSegmenter;
        active = true;
        return { status: 'ready', stream };
      } catch {
        if (attempt !== generation) return { status: 'cancelled' };
        cleanupResources();
        throw new Error('Background removal could not start. Your raw camera was not shared.');
      }
    },

    segmentFrame(source, { width = 480, height = 360, timestampMs = performance.now() } = {}) {
      if (!active || !segmenter || !source) {
        throw new Error('Cutout preview is not active');
      }

      if (!workCanvas) {
        workCanvas = createOffscreenCanvas(width, height);
      } else {
        workCanvas.width = width;
        workCanvas.height = height;
      }

      if (!outputCanvas) {
        outputCanvas = createOffscreenCanvas(width, height);
      } else {
        outputCanvas.width = width;
        outputCanvas.height = height;
      }

      const workCtx = workCanvas.getContext?.('2d');
      const outputCtx = outputCanvas.getContext?.('2d');
      if (!workCtx || !outputCtx) {
        throw new Error('Canvas2D context is unavailable for cutout processing');
      }

      workCtx.clearRect(0, 0, width, height);
      workCtx.drawImage(source, 0, 0, width, height);
      const frameImageData = workCtx.getImageData(0, 0, width, height);

      let result = null;
      let maskWrapper = null;
      try {
        lastTimestampMs = Math.max(Number(timestampMs) || 0, lastTimestampMs + 1);
        result =
          typeof segmenter.segmentForVideo === 'function'
            ? segmenter.segmentForVideo(workCanvas, lastTimestampMs)
            : segmenter.segment(workCanvas);

        maskWrapper = extractMaskBuffer(result);
        applyForegroundAlphaMask(frameImageData, maskWrapper.mask);
        outputCtx.clearRect(0, 0, width, height);
        outputCtx.putImageData(frameImageData, 0, 0);
        return outputCanvas;
      } catch {
        outputCtx.clearRect(0, 0, width, height);
        throw new Error('Background removal paused. Raw camera feed is never shared.');
      } finally {
        maskWrapper?.close?.();
        result?.close?.();
      }
    },

    captureCutoutDataUrl(
      source,
      { width = 320, height = 240, mimeType = 'image/png', maxLength = 145_000 } = {}
    ) {
      const primaryCanvas = this.segmentFrame(source, { width, height });
      const primaryUrl = primaryCanvas.toDataURL(mimeType);
      if (primaryUrl.length <= maxLength) {
        return primaryUrl;
      }

      const compactCanvas = this.segmentFrame(source, { width: 240, height: 180 });
      const compactUrl = compactCanvas.toDataURL(mimeType);
      if (compactUrl.length <= maxLength) {
        return compactUrl;
      }

      throw new Error('Cutout snapshot exceeded maximum transfer size');
    },

    stop() {
      cleanupResources();
    },
  };
}
