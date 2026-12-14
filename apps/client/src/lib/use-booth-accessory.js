import { useEffect, useRef, useState } from 'react';
import { selectAccessoryFace } from './accessory-placement';

export function useBoothAccessory({ enabled, accessory, videoRef, viewfinderRef, cameraKey }) {
  const canvasRef = useRef(null);
  const runtimeRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!enabled || accessory === 'off') return undefined;
    if (typeof Worker !== 'function' || typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
      setStatus('unsupported');
      return undefined;
    }
    let stopped = false, renderer, animation, worker, busy = false, capturing = false, nextId = 0;
    const startup = new AbortController();
    let previous = null, lastFrame = -1;
    const pending = new Map();
    setStatus('loading');
    function request(type, bitmap) {
      return new Promise((resolve, reject) => {
        const id = ++nextId;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('Tracking timed out')); }, 15000);
        pending.set(id, { resolve, reject, timer });
        worker.postMessage({ type, id, bitmap, base: new URL('/accessories', location.origin).href }, bitmap ? [bitmap] : []);
      });
    }
    const detect = async (source, snapshot = false) => {
      const sourceWidth = source.videoWidth || source.width;
      const sourceHeight = source.videoHeight || source.height;
      const ratio = Math.min(1, 640 / sourceWidth);
      const bitmap = await createImageBitmap(source, { resizeWidth: Math.round(sourceWidth * ratio), resizeHeight: Math.round(sourceHeight * ratio) });
      if (stopped) { bitmap.close(); return []; }
      return (await request(snapshot ? 'snapshot' : 'detect', bitmap)).faces;
    };
    async function tick() {
      if (stopped || capturing) return;
      animation = requestAnimationFrame(tick);
      const video = videoRef.current;
      if (busy || !video?.videoWidth || video.currentTime === lastFrame) return;
      busy = true; lastFrame = video.currentTime;
      try {
        const faces = await detect(video);
        if (stopped || capturing) return;
        const rect = viewfinderRef.current?.getBoundingClientRect();
        previous = selectAccessoryFace(faces, previous, video.videoWidth, video.videoHeight, rect?.width / rect?.height);
        const scale = Math.min(1, 960 / video.videoWidth);
        const rendered = renderer.draw(previous?.points, Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale), !previous?.switched);
        setStatus(rendered ? 'tracking' : 'searching');
      } catch { if (!stopped && !capturing) { renderer.draw(null, 1, 1); setStatus('error'); cancelAnimationFrame(animation); } }
      finally { busy = false; }
    }
    (async () => {
      try {
        const { createAccessoryRenderer } = await import('./accessory-renderer');
        if (stopped) return;
        renderer = await createAccessoryRenderer(canvasRef.current, accessory, startup.signal);
        if (stopped) { renderer?.dispose(); return; }
        worker = new Worker(new URL('./accessory-tracker.worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => {
          const item = pending.get(data.id);
          if (!item) return;
          clearTimeout(item.timer); pending.delete(data.id);
          if (data.error) item.reject(new Error(data.error)); else item.resolve(data);
        };
        worker.onerror = () => {
          for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('Tracking unavailable')); }
          pending.clear();
        };
        await request('init');
        if (stopped) return;
        runtimeRef.current = {
          async composite(frame, raw, mirrored) {
            capturing = true;
            cancelAnimationFrame(animation);
            try {
              // Detect in the same coordinates as the live preview. Apply the crop and
              // mirror only when combining the overlay with the already-cropped photo.
              const faces = await detect(frame, true);
              if (stopped) return null;
              const target = previous ? { ...previous, challengerFrames: 0 } : null;
              const face = selectAccessoryFace(faces, target, frame.width, frame.height, raw.width / raw.height);
              if (!renderer.draw(face?.points, frame.width, frame.height, false)) return null;
              const output = document.createElement('canvas');
              output.width = raw.width;
              output.height = raw.height;
              const context = output.getContext('2d');
              context.drawImage(raw, 0, 0);
              if (mirrored) {
                context.translate(raw.width, 0);
                context.scale(-1, 1);
              }
              const sx = Math.floor((frame.width - raw.width) / 2);
              const sy = Math.floor((frame.height - raw.height) / 2);
              context.drawImage(canvasRef.current, sx, sy, raw.width, raw.height, 0, 0, raw.width, raw.height);
              return output;
            } finally {
              capturing = false;
              if (!stopped) animation = requestAnimationFrame(tick);
            }
          },
        };
        setStatus('searching'); tick();
      } catch { if (!stopped) setStatus('error'); }
    })();
    return () => {
      stopped = true; runtimeRef.current = null;
      startup.abort();
      cancelAnimationFrame(animation); worker?.terminate(); renderer?.dispose();
      for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('Tracking stopped')); }
      pending.clear();
    };
  }, [enabled, accessory, videoRef, viewfinderRef, cameraKey, retry]);
  return { canvasRef, canvasKey: `${enabled}|${accessory}|${cameraKey}|${retry}`, status, retry: () => setRetry(value => value + 1),
    composite: (frame, raw, mirrored) => runtimeRef.current?.composite(frame, raw, mirrored) ?? Promise.resolve(null) };
}
