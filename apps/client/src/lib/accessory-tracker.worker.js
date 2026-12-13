import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

let detector;
let queue = Promise.resolve();
let lastTimestamp = 0;
// Each bitmap is transferred to this worker and closed after inference.
self.onmessage = ({ data }) => { queue = queue.then(() => processFrame(data)); };
async function processFrame(data) {
  const { id, bitmap } = data;
  try {
    if (data.type === 'init') {
      const files = await FilesetResolver.forVisionTasks(data.base + '/wasm', true);
      detector = await FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: data.base + '/face_landmarker.task' },
        runningMode: 'VIDEO', numFaces: 4,
        minFaceDetectionConfidence: .6, minFacePresenceConfidence: .6,
      });
      self.postMessage({ id, ready: true });
    } else {
      let result;
      if (data.type === 'snapshot') {
        // Capture is an independent, possibly mirrored crop of the live video.
        await detector.setOptions({ runningMode: 'IMAGE' });
        try { result = detector.detect(bitmap); }
        finally { await detector.setOptions({ runningMode: 'VIDEO' }); }
      } else {
        lastTimestamp = Math.max(performance.now(), lastTimestamp + 1);
        result = detector.detectForVideo(bitmap, lastTimestamp);
      }
      self.postMessage({ id, faces: result.faceLandmarks });
    }
  } catch {
    self.postMessage({ id, error: 'Face tracking could not start. Try again or turn accessories off.' });
  } finally {
    bitmap?.close();
  }
}
