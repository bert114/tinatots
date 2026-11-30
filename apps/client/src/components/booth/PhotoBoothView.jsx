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

// Cozy Kawaii Stationery tokens (DESIGN.md): Raspberry Rose ink outlines, zero-blur sticker shadows,
// tactile press feedback, and Raspberry Rose focus rings. Camera stage stays neutral matte (#1E1E20).
const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0';

function secondaryBtn(tone = 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]') {
  return `inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[#C43670] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${tone} ${PRESS_FX}`;
}

const SECONDARY_BTN = secondaryBtn();

const PRIMARY_BTN = `inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-[#C43670] bg-[#C43670] px-4 py-2.5 text-sm font-bold text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D] hover:bg-[#F283AF] hover:text-[#6B1B3D] disabled:hover:bg-[#C43670] disabled:hover:text-[#FBF4EB] ${PRESS_FX}`;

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
    <div className="space-y-4 text-[#6B1B3D]">
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="relative aspect-video w-full overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#1E1E20] shadow-[0_3px_0_#C43670]">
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
                className="h-full w-full bg-[#1E1E20] object-contain"
              />
            ) : cameraStatus === 'loading' ? (
              <div className="flex h-full items-center justify-center p-4">
                <span
                  role="status"
                  className="inline-flex items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-xs font-bold text-[#6B1B3D] shadow-[0_2px_0_#C43670]"
                >
                  <Camera className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
                  Starting camera...
                </span>
              </div>
            ) : cameraStatus === 'error' ? (
              <div className="flex h-full items-center justify-center overflow-y-auto p-4">
                <div
                  role="alert"
                  className="flex max-w-sm flex-col items-center gap-3 rounded-[20px] border-2 border-[#C43670] bg-[#FBF4EB] px-6 py-5 text-center shadow-[0_2px_0_#C43670]"
                >
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-[16px] border-2 border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]">
                    <AlertCircle className="h-6 w-6 text-[#C43670]" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <p className="text-base font-extrabold tracking-tight text-[#C43670]">
                      Camera unavailable
                    </p>
                    <p className="text-xs font-semibold text-[#6B1B3D]">{cameraError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCameraStatus('loading');
                      setCameraError('');
                      setCameraRetryKey((prev) => prev + 1);
                    }}
                    className={PRIMARY_BTN}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Retry Camera</span>
                  </button>
                </div>
              </div>
            ) : null}

            {activeCountdown !== null ? (
              <div
                aria-live="assertive"
                className="absolute inset-0 flex items-center justify-center bg-[#1E1E20]/55"
              >
                <span className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-5xl font-extrabold tracking-wider text-[#C43670] tabular-nums shadow-[0_4px_0_#C43670] sm:h-28 sm:w-28 sm:text-6xl">
                  {activeCountdown}
                </span>
              </div>
            ) : null}
          </div>

          {captured ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border-2 border-[#C43670] bg-[#FBD9E5] p-3.5 shadow-[0_2px_0_#C43670]">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={handleRetake} className={SECONDARY_BTN}>
                  <RotateCcw className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>Retake</span>
                </button>
                <button type="button" onClick={handleDownload} className={SECONDARY_BTN}>
                  <Download className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className={secondaryBtn('bg-[#F3CC97] hover:bg-[#F283AF]')}
                >
                  <Share2 className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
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
                    className="min-h-11 rounded-xl border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-base font-semibold text-[#6B1B3D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] sm:text-xs"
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
                  className={PRIMARY_BTN}
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border-2 border-[#C43670] bg-[#FBD9E5] p-3.5 shadow-[0_2px_0_#C43670]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCameraStatus('loading');
                    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
                  }}
                  className={SECONDARY_BTN}
                >
                  <SwitchCamera className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>{facingMode === 'user' ? 'Front Camera' : 'Rear Camera'}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={mirrored}
                  onClick={() => setMirrored((prev) => !prev)}
                  className={mirrored ? secondaryBtn('bg-[#F283AF]') : SECONDARY_BTN}
                >
                  <FlipHorizontal className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                  <span>Mirror Preview</span>
                </button>

                <div
                  role="group"
                  aria-label="Countdown timer"
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border-2 border-[#C43670] bg-[#FBF4EB] p-1"
                >
                  {BOOTH_COUNTDOWN_SECONDS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      aria-pressed={countdownSec === sec}
                      onClick={() => setCountdownSec(sec)}
                      className={`min-h-8 min-w-10 rounded-lg border-2 px-2.5 py-1 text-xs font-bold tabular-nums text-[#6B1B3D] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] motion-reduce:transition-none ${
                        countdownSec === sec
                          ? 'border-[#C43670] bg-[#F3CC97]'
                          : 'border-transparent hover:bg-[#FBD9E5]'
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
                className={PRIMARY_BTN}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>{activeCountdown !== null ? `Capturing in ${activeCountdown}...` : 'Capture Photo'}</span>
              </button>
            </div>
          )}

          {saveMessage ? (
            <div
              role={saveStatus === 'error' ? 'alert' : 'status'}
              className={`flex items-center gap-2 rounded-xl border-2 border-[#C43670] px-3.5 py-2.5 text-xs font-semibold text-[#6B1B3D] shadow-[0_2px_0_#C43670] ${
                saveStatus === 'error' ? 'bg-[#FBC2D6]' : 'bg-[#F3CC97]'
              }`}
            >
              {saveStatus === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
              )}
              <span>{saveMessage}</span>
            </div>
          ) : null}

          {shareMessage ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border-2 border-[#C43670] bg-[#FBF4EB] px-3.5 py-2.5 text-xs font-semibold text-[#6B1B3D] shadow-[0_2px_0_#C43670]"
            >
              <Share2 className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>{shareMessage}</span>
            </div>
          ) : null}
        </div>

        <aside
          aria-label="Photo Booth filters"
          className="self-start overflow-hidden rounded-[24px] border-2 border-[#C43670] bg-[#FBD9E5] shadow-[0_2px_0_#C43670]"
        >
          <div className="flex items-center gap-2 border-b-2 border-[#C43670] bg-[#F3CC97] px-4 py-3">
            <Sliders className="h-4 w-4 text-[#C43670]" aria-hidden="true" />
            <h2 className="text-sm font-extrabold tracking-wide text-[#6B1B3D]">Live Filters</h2>
          </div>

          <div className="space-y-4 p-4">
            <div className="space-y-2 rounded-2xl border-2 border-[#C43670] bg-[#FBF4EB] p-3">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={intensityId} className="font-bold text-[#6B1B3D]">
                  Filter Intensity
                </label>
                <span className="font-extrabold tabular-nums text-[#C43670]">{intensity}%</span>
              </div>
              <input
                id={intensityId}
                type="range"
                min={0}
                max={100}
                value={intensity}
                disabled={Boolean(captured)}
                onChange={(event) => setIntensity(Number(event.target.value))}
                className="w-full cursor-pointer accent-[#C43670] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-60"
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
                  className={`min-h-11 rounded-[16px] border-2 border-[#C43670] px-3 py-2 text-left text-xs font-bold text-[#6B1B3D] ${PRESS_FX} ${
                    presetId === preset.id
                      ? 'bg-[#F283AF] shadow-[0_2px_0_#C43670]'
                      : 'bg-[#FBF4EB] hover:bg-[#FBC2D6] disabled:hover:bg-[#FBF4EB]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
