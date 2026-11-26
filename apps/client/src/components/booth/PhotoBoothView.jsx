import { BOOTH_COUNTDOWN_SECONDS, BOOTH_FILTER_PRESETS } from '@photostudio/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  FlipHorizontal,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Sliders,
  SwitchCamera,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { buildCssFilterString, renderBoothCaptureToBlob } from '../../lib/booth-filters';
import { sharePhotoBlob } from '../../lib/web-share';

export function PhotoBoothView({ albums = [], onSavedToLibrary }) {
  const api = useApiClient();
  const queryClient = useQueryClient();

  const intensityId = useId();
  const albumSelectId = useId();

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const countdownTimerRef = useRef(null);

  const [facingMode, setFacingMode] = useState('user');
  const [mirrored, setMirrored] = useState(true);
  const [countdownSec, setCountdownSec] = useState(0);
  const [activeCountdown, setActiveCountdown] = useState(null);
  const [presetId, setPresetId] = useState('original');
  const [intensity, setIntensity] = useState(100);
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [cameraStatus, setCameraStatus] = useState('loading');
  const [cameraError, setCameraError] = useState('');
  const [captured, setCaptured] = useState(null);
  const [selectedAlbumId, setSelectedAlbumId] = useState('');
  const [saveStatus, setSaveStatus] = useState('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [shareMessage, setShareMessage] = useState('');

  function stopActiveStream() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks?.() ?? []) {
        track.stop?.();
      }
      streamRef.current = null;
    }
  }

  function clearCountdownTimer() {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function connectCamera() {
      stopActiveStream();
      if (!navigator?.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCameraStatus('error');
          setCameraError('Camera access is not supported in this browser or context.');
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          for (const track of stream.getTracks?.() ?? []) {
            track.stop?.();
          }
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play?.()?.catch?.(() => {});
        }
        setCameraError('');
        setCameraStatus('ready');
      } catch (err) {
        if (!cancelled) {
          setCameraStatus('error');
          setCameraError(
            err?.message || 'Camera permission denied or no camera device detected.'
          );
        }
      }
    }

    void connectCamera();

    return () => {
      cancelled = true;
      stopActiveStream();
    };
  }, [facingMode, cameraRetryKey]);

  useEffect(() => {
    return () => {
      clearCountdownTimer();
    };
  }, []);

  async function performCapture() {
    const result = await renderBoothCaptureToBlob({
      video: videoRef.current,
      canvas: canvasRef.current,
      presetId,
      intensity,
      mirrored,
    });
    const previewUrl =
      typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(result.blob)
        : 'blob:photobooth-preview';

    setSaveStatus('idle');
    setSaveMessage('');
    setShareMessage('');
    setCaptured({
      ...result,
      previewUrl,
      presetId,
      intensity,
    });
  }

  function handleCaptureClick() {
    if (cameraStatus !== 'ready' || activeCountdown !== null) {
      return;
    }

    if (countdownSec <= 0) {
      void performCapture();
      return;
    }

    let remaining = countdownSec;
    setActiveCountdown(remaining);
    clearCountdownTimer();
    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdownTimer();
        setActiveCountdown(null);
        void performCapture();
      } else {
        setActiveCountdown(remaining);
      }
    }, 1000);
  }

  function handleRetake() {
    if (captured?.previewUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(captured.previewUrl);
    }
    setCaptured(null);
    setSaveStatus('idle');
    setSaveMessage('');
    setShareMessage('');
  }

  function handleDownload() {
    if (!captured) {
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = captured.previewUrl;
    anchor.download = captured.filename;
    anchor.click();
  }

  async function handleShare() {
    if (!captured) {
      return;
    }
    const result = await sharePhotoBlob({
      blob: captured.blob,
      filename: captured.filename,
      title: 'PhotoStudio Photo Booth Capture',
    });
    if (result?.message) {
      setShareMessage(result.message);
    }
  }

  async function handleSaveToVault() {
    if (!captured || saveStatus === 'saving') {
      return;
    }

    setSaveStatus('saving');
    setSaveMessage('');
    try {
      const { items } = await api.photos.presignBatch([
        {
          filename: captured.filename,
          mimeType: captured.mimeType,
          sizeBytes: captured.blob.size || 1024,
          capturedAt: new Date().toISOString(),
        },
      ]);
      const signed = items[0];

      await api.photos.uploadBinary(signed, captured.blob);
      const completed = await api.photos.complete(signed.photoId);

      if (selectedAlbumId) {
        await api.albums.addPhotos(selectedAlbumId, [signed.photoId]);
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);

      setSaveStatus('saved');
      setSaveMessage(
        selectedAlbumId
          ? 'Saved to your vault and added to album.'
          : 'Saved to your vault.'
      );
      onSavedToLibrary?.(completed.photo);
    } catch (err) {
      setSaveStatus('error');
      setSaveMessage(err?.message || 'Unable to save Photo Booth capture.');
    }
  }

  const liveCssFilter = buildCssFilterString(presetId, intensity);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label="Live camera preview"
              style={{
                filter: liveCssFilter,
                transform: mirrored ? 'scaleX(-1)' : 'none',
              }}
              className={`h-full w-full object-cover ${
                captured || cameraStatus !== 'ready' ? 'hidden' : 'block'
              }`}
            />

            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

            {captured ? (
              <img
                src={captured.previewUrl}
                alt="Photo Booth capture preview"
                className="h-full w-full object-contain bg-zinc-950"
              />
            ) : cameraStatus === 'loading' ? (
              <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                Starting camera...
              </div>
            ) : cameraStatus === 'error' ? (
              <div
                role="alert"
                className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center"
              >
                <AlertCircle className="h-9 w-9 text-amber-400" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-100">Camera unavailable</p>
                  <p className="max-w-sm text-xs text-zinc-400">{cameraError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCameraStatus('loading');
                    setCameraError('');
                    setCameraRetryKey((prev) => prev + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-100 transition hover:bg-zinc-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry Camera</span>
                </button>
              </div>
            ) : null}

            {activeCountdown !== null ? (
              <div
                aria-live="assertive"
                className="absolute inset-0 flex items-center justify-center bg-black/45"
              >
                <span className="text-6xl font-bold text-white drop-shadow-lg">
                  {activeCountdown}
                </span>
              </div>
            ) : null}
          </div>

          {captured ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-700/70 bg-indigo-950/60 px-3.5 py-2 text-xs font-medium text-indigo-200 transition hover:bg-indigo-900/70"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {albums.length > 0 ? (
                  <select
                    id={albumSelectId}
                    aria-label="Save to album"
                    value={selectedAlbumId}
                    onChange={(event) => setSelectedAlbumId(event.target.value)}
                    className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="">Library Only</option>
                    {albums.map((album) => (
                      <option key={album.id} value={album.id}>
                        {album.title}
                      </option>
                    ))}
                  </select>
                ) : null}

                <button
                  type="button"
                  disabled={saveStatus === 'saving' || saveStatus === 'saved'}
                  onClick={handleSaveToVault}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {saveStatus === 'saving'
                      ? 'Saving...'
                      : saveStatus === 'saved'
                        ? 'Saved'
                        : 'Save to Vault'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCameraStatus('loading');
                    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
                >
                  <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{facingMode === 'user' ? 'Front Camera' : 'Rear Camera'}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={mirrored}
                  onClick={() => setMirrored((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    mirrored
                      ? 'border-sky-600/70 bg-sky-950/60 text-sky-200'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <FlipHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mirror Preview</span>
                </button>

                <div className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
                  {BOOTH_COUNTDOWN_SECONDS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      aria-pressed={countdownSec === sec}
                      onClick={() => setCountdownSec(sec)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        countdownSec === sec
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {sec === 0 ? 'Off' : `${sec}s`}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={cameraStatus !== 'ready' || activeCountdown !== null}
                onClick={handleCaptureClick}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>{activeCountdown !== null ? `Capturing in ${activeCountdown}...` : 'Capture Photo'}</span>
              </button>
            </div>
          )}

          {saveMessage ? (
            <div
              role={saveStatus === 'error' ? 'alert' : 'status'}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                saveStatus === 'error'
                  ? 'border-rose-900/60 bg-rose-950/40 text-rose-200'
                  : 'border-emerald-900/60 bg-emerald-950/40 text-emerald-200'
              }`}
            >
              {saveStatus === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{saveMessage}</span>
            </div>
          ) : null}

          {shareMessage ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-indigo-900/60 bg-indigo-950/40 px-3.5 py-2.5 text-xs text-indigo-200"
            >
              <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{shareMessage}</span>
            </div>
          ) : null}
        </div>

        <aside
          aria-label="Photo Booth filters"
          className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4"
        >
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
            <Sliders className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <span>Live Filters</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor={intensityId} className="font-medium text-zinc-300">
                Filter Intensity
              </label>
              <span className="tabular-nums text-zinc-400">{intensity}%</span>
            </div>
            <input
              id={intensityId}
              type="range"
              min={0}
              max={100}
              value={intensity}
              disabled={Boolean(captured)}
              onChange={(event) => setIntensity(Number(event.target.value))}
              className="w-full accent-sky-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {BOOTH_FILTER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={Boolean(captured)}
                aria-pressed={presetId === preset.id}
                onClick={() => setPresetId(preset.id)}
                className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition disabled:opacity-60 ${
                  presetId === preset.id
                    ? 'border-sky-500/80 bg-sky-950/60 text-sky-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
