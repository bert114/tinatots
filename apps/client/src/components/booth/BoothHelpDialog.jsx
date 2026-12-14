import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

export function BoothHelpDialog({
  isOpen = false,
  stage = 'setup',
  mode = 'classic',
  returnFocusRef = null,
  onClose,
}) {
  const headingId = useId();
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);

  useDialogFocusTrap({
    isOpen,
    dialogRef,
    initialFocusRef: closeBtnRef,
    returnFocusRef,
    onClose,
  });

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    function handleOutsidePointerDown(event) {
      if (dialogRef.current && !dialogRef.current.contains(event.target)) {
        onClose?.();
      }
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const isMeme = mode === 'meme';

  return (
    <>
      <div
        data-booth-help-backdrop="true"
        aria-hidden="true"
        onClick={() => onClose?.()}
        className="fixed inset-0 z-[65] bg-[#1E1E20]/50"
      />
      <div
        ref={dialogRef}
        id="booth-help-dialog"
        data-booth-help-stage={stage}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="fixed top-1/2 left-1/2 z-[70] max-h-[82dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-3 overflow-y-auto rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] p-5 text-[#6B1B3D] shadow-[0_2px_0_#C43670]"
      >
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#C43670]/25 pb-2.5">
          <h2 id={headingId} className="text-base font-extrabold text-[#C43670]">
            Photo Booth Guide
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Done, close guide"
            onClick={() => onClose?.()}
            className={`inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Done</span>
          </button>
        </div>

        {stage === 'capture' ? (
          <ul className="space-y-2 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
            <li>
              <strong className="font-extrabold">Taking photos:</strong> Tap the shutter button or
              press <code>Space</code> to capture. Use <strong>Timer</strong> for a countdown and{' '}
              <strong>Mirror</strong> to flip your preview (turn Mirror off if wearing text).
            </li>
            <li>
              <strong className="font-extrabold">
                {isMeme ? 'Filters & Poses:' : 'Filters & Props:'}
              </strong>{' '}
              {isMeme
                ? 'Open Filters to change your photo look, Choose Pose to switch reference poses, or Shuffle to roll a new pose. Multi-shot strips pause 1.2s between shots.'
                : 'Open Filters & Props to preview live color filters or try face-tracked Cowboy Hat and Sunglasses. Everything runs on your device.'}
            </li>
            <li>
              <strong className="font-extrabold">Setup &amp; Privacy:</strong> Tap{' '}
              <strong>Setup</strong> anytime to adjust your mode or timer. Your camera stays on your
              device and downloads strip GPS metadata.
            </li>
          </ul>
        ) : stage === 'review' ? (
          <ul className="space-y-2 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
            <li>
              <strong className="font-extrabold">Filters &amp; Compare:</strong> Pick a preset in{' '}
              <strong>{isMeme ? 'Frame & Layout or Filters' : 'Photo Filters'}</strong> on the side
              panel, adjust intensity, and press <strong>Hold to compare</strong> under your photo
              to view the clean original.
            </li>
            <li>
              <strong className="font-extrabold">Save &amp; Albums:</strong> Choose an existing
              album or tap <strong>New Album</strong> right beside <strong>Save to Library</strong>,
              or use <strong>Download</strong> and <strong>Share</strong> (GPS metadata is stripped
              automatically).
            </li>
            <li>
              <strong className="font-extrabold">Retake or Edit:</strong> Tap{' '}
              <strong>Retake</strong> (or retake a single strip shot) to reshoot, or click{' '}
              <strong>Save &amp; Edit in Studio</strong> for cropping, stickers, and text.
            </li>
          </ul>
        ) : (
          <ul className="space-y-2 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
            <li>
              <strong className="font-extrabold">Classic &amp; Props:</strong> Pick a countdown
              timer and tap <strong>Open Camera</strong> to snap portraits with live filters and
              optional Cowboy Hat or Sunglasses.
            </li>
            <li>
              <strong className="font-extrabold">Hearts &amp; My Mix:</strong> Tap the heart on any
              Built-in, Library, or uploaded photo to save favorites into your My Mix tab.
            </li>
            <li>
              <strong className="font-extrabold">Uploads vs Library:</strong> Device uploads stay
              saved locally in this browser (no cloud quota used) until you choose Save set as album
              (up to 25 photos).
            </li>
            <li>
              <strong className="font-extrabold">Privacy &amp; Sharing:</strong> Camera stays on
              your device and GPS metadata is stripped on download. Multi-shot strips pause 1.2s
              between shots automatically.
            </li>
          </ul>
        )}

        <div className="space-y-1.5 rounded-[14px] bg-[#FBD9E5] p-3 text-xs font-bold text-[#6B1B3D]">
          <p className="font-extrabold tracking-wide uppercase">Capture shortcuts</p>
          <p>
            <code>Space</code> Take photo · <code>R</code> Shuffle pose · <code>M</code> Mirror ·{' '}
            <code>F</code> {isMeme ? 'Filters' : 'Filters & Props'} · <code>T</code> Timer ·{' '}
            <code>P</code> Choose pose · <code>Esc</code> Cancel / close
          </p>
        </div>
      </div>
    </>
  );
}
