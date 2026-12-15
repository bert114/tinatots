import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

const KBD_STYLE =
  'inline-flex items-center rounded-md border border-[#C43670]/60 bg-[#FBF4EB] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#6B1B3D]';

function ShortcutItem({ keyLabel, label }) {
  return (
    <span className="inline-flex items-center gap-1">
      <kbd className={KBD_STYLE}>{keyLabel}</kbd>
      <span>{label}</span>
    </span>
  );
}

export function BoothHelpDialog({
  isOpen = false,
  stage = 'setup',
  mode = 'classic',
  shotCount = 1,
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
        data-booth-help-mode={mode}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="fixed top-1/2 left-1/2 z-[70] max-h-[82dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-3 overflow-y-auto rounded-[24px] border-2 border-[#C43670] bg-[#FBF4EB] p-5 text-[#6B1B3D] shadow-[0_2px_0_#C43670]"
      >
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#C43670]/25 pb-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 id={headingId} className="text-base font-extrabold text-[#C43670]">
              Photo Booth Guide
            </h2>
            <span className="inline-flex items-center rounded-full border border-[#C43670]/60 bg-[#FBD9E5] px-2.5 py-0.5 text-xs font-extrabold text-[#6B1B3D]">
              {isMeme ? 'Meme Challenge' : 'Classic Booth'}
            </span>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Done, close guide"
            onClick={() => onClose?.()}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-3 py-1.5 text-xs font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F3CC97] ${PRESS_FX}`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Done</span>
          </button>
        </div>

        {stage === 'capture' ? (
          <ul className="space-y-2 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
            <li>
              <strong className="font-extrabold">Taking photos:</strong> Tap the shutter button to
              capture. Use <strong>Timer</strong> for a countdown, <strong>Mirror</strong> to flip
              your preview (turn Mirror off if wearing text)
              {isMeme ? (
                <>
                  , and <strong>More</strong> for Session Options and Help.
                </>
              ) : (
                '.'
              )}
            </li>
            <li>
              <strong className="font-extrabold">
                {isMeme ? 'Poses & Filters:' : 'Filters & Props:'}
              </strong>{' '}
              {isMeme
                ? 'Tap Pose to pick a reference pose, tap Shuffle for a random pose, or open Filters to change your photo look. Multi-shot strips pause 1.2s between shots.'
                : 'Open Filters & Props to preview live color filters or try face-tracked Cowboy Hat and Sunglasses. Everything runs on your device.'}
            </li>
            <li>
              <strong className="font-extrabold">Setup &amp; Privacy:</strong> Tap{' '}
              <strong>Setup</strong> anytime to adjust your settings or timer. Your camera stays on
              your device and downloads strip GPS metadata.
            </li>
          </ul>
        ) : stage === 'review' ? (
          <ul className="space-y-2 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
            <li>
              <strong className="font-extrabold">Customize &amp; Compare:</strong>{' '}
              {isMeme
                ? 'Adjust Layout, Frame theme, or Badges & Captions in Frame & Layout, or apply presets in Filters. When a filter is active, press Hold to compare under your preview to view the original.'
                : 'Pick a preset in Photo Filters, adjust intensity, and press Hold to compare under your photo when a filter or prop is applied to view the clean original.'}
            </li>
            <li>
              <strong className="font-extrabold">Save &amp; Albums:</strong> Tap{' '}
              <strong>Save to Library</strong> to keep your photo, pick or create an album under{' '}
              <strong>Album</strong>, or use <strong>Download</strong> and <strong>Share</strong>{' '}
              (GPS location is stripped automatically).
            </li>
            <li>
              <strong className="font-extrabold">Retake or Edit:</strong>{' '}
              {isMeme && shotCount > 1 ? (
                <>
                  Tap any captured frame in <strong>Retake a shot</strong> to reshoot just that
                  pose, <strong>Retake All</strong> to start over, or{' '}
                  <strong>Save &amp; Edit in Studio</strong> for cropping, stickers, and text.
                </>
              ) : (
                <>
                  Tap <strong>Retake</strong> to reshoot, or click{' '}
                  <strong>Save &amp; Edit in Studio</strong> for cropping, stickers, and text.
                </>
              )}
            </li>
          </ul>
        ) : isMeme ? (
          <ul className="space-y-2 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
            <li>
              <strong className="font-extrabold">Players &amp; Shots:</strong> Pick{' '}
              <strong>Solo</strong> or <strong>Duo</strong> (with an optional{' '}
              <strong>P1 | P2</strong> framing guide that never appears on your saved photo), then
              choose <strong>1 Shot</strong>, <strong>3-Strip</strong>, or <strong>4-Strip</strong>.
            </li>
            <li>
              <strong className="font-extrabold">Poses &amp; My Mix:</strong> Pick poses in order
              from <strong>Built-in</strong>, <strong>Library</strong>, or <strong>Uploads</strong>,
              or tap <strong>Shuffle</strong> to fill slots randomly. Tap the <strong>heart</strong>{' '}
              on any pose or photo to save favorites to <strong>My Mix</strong>.
            </li>
            <li>
              <strong className="font-extrabold">Uploads vs Library:</strong> Device uploads stay
              saved locally in this browser (no cloud quota used) until you choose{' '}
              <strong>Save set as album</strong> (up to 25 photos).
            </li>
            <li>
              <strong className="font-extrabold">Timer &amp; Privacy:</strong> Multi-shot strips
              need a 3s, 5s, or 10s timer and pause 1.2s between shots. Your camera stays on your
              device and downloads strip GPS metadata.
            </li>
          </ul>
        ) : (
          <ul className="space-y-2 text-xs leading-relaxed font-semibold text-[#6B1B3D]">
            <li>
              <strong className="font-extrabold">Classic Booth</strong> starts with props off. Pick
              Cowboy Hat or Sunglasses before you tap <strong>Open Camera</strong>. Use Filters &amp;
              Props in the camera to change your choice or add a color filter.
            </li>
            <li>
              <strong className="font-extrabold">Mirror &amp; Timer:</strong> Use{' '}
              <strong>Mirror</strong> to flip your live preview (turn it off when wearing text) and
              switch countdown timers anytime before taking a photo.
            </li>
            <li>
              <strong className="font-extrabold">Privacy &amp; Sharing:</strong> Your camera stays
              on your device, and GPS metadata is stripped automatically when you download or share
              photos.
            </li>
          </ul>
        )}

        {stage === 'capture' ? (
          <div
            data-capture-shortcuts="true"
            className="hidden space-y-2 rounded-[14px] bg-[#FBD9E5] p-3 text-xs font-bold text-[#6B1B3D] [@media(hover:hover)_and_(pointer:fine)]:block"
          >
            <p className="font-extrabold tracking-wide uppercase">Capture shortcuts</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1.5">
              <ShortcutItem keyLabel="Space" label="Take photo" />
              {isMeme ? <ShortcutItem keyLabel="R" label="Shuffle pose" /> : null}
              <ShortcutItem keyLabel="M" label="Mirror" />
              <ShortcutItem keyLabel="F" label={isMeme ? 'Filters' : 'Filters & Props'} />
              <ShortcutItem keyLabel="T" label="Timer" />
              {isMeme ? <ShortcutItem keyLabel="P" label="Choose pose" /> : null}
              <ShortcutItem keyLabel="Esc" label="Cancel / close" />
            </div>
          </div>
        ) : stage === 'review' ? (
          <div
            data-review-shortcuts="true"
            className="hidden space-y-2 rounded-[14px] bg-[#FBD9E5] p-3 text-xs font-bold text-[#6B1B3D] [@media(hover:hover)_and_(pointer:fine)]:block"
          >
            <p className="font-extrabold tracking-wide uppercase">Review shortcuts</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1.5">
              <ShortcutItem keyLabel="Z" label="Zoom" />
              <ShortcutItem keyLabel="S" label="Save" />
              <ShortcutItem keyLabel="D" label="Download" />
              {isMeme && shotCount > 1 ? (
                <ShortcutItem keyLabel={`1–${Math.min(shotCount, 4)}`} label="Retake shot" />
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
