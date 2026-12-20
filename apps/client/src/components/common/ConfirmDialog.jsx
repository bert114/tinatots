import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getVisibleFocusableElements } from '../../lib/use-dialog-focus-trap';
import './confirm-dialog.css';

/**
 * Shared in-app confirmation modal.
 *
 * - Renders into `document.body` above every other surface (including open dialogs).
 * - Focuses the safe action on open, traps Tab, and closes on Escape or backdrop click
 *   unless the confirmed action is still running.
 * - Marks every other `body` child `inert` + `aria-hidden` while open and restores the
 *   previous state on close, then returns focus to `returnFocusRef` or the prior trigger.
 * - Uses `role="alertdialog"` for destructive confirmations, `role="dialog"` otherwise.
 * - Intercepts keyboard events in the window capture phase so page shortcuts and the
 *   Escape handlers of any underlying dialog never fire while it is open.
 */
export function ConfirmDialog({
  isOpen,
  title,
  description,
  details = null,
  confirmLabel,
  pendingLabel = null,
  cancelLabel = 'Cancel',
  secondaryAction = null,
  onConfirm,
  onCancel,
  onDismiss = null,
  isPending = false,
  error = null,
  destructive = true,
  returnFocusRef = null,
  testId = undefined,
}) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef(null);
  const cancelBtnRef = useRef(null);
  const dismissHandler = onDismiss ?? onCancel;
  const onDismissRef = useRef(dismissHandler);
  onDismissRef.current = dismissHandler;
  const isPendingRef = useRef(isPending);
  isPendingRef.current = isPending;

  useLayoutEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const dialogEl = dialogRef.current;
    const portalRoot = dialogEl?.parentElement === document.body ? dialogEl : null;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const returnNode = returnFocusRef?.current ?? null;

    const restored = [];
    for (const sibling of Array.from(document.body.children)) {
      if (
        sibling === portalRoot ||
        sibling.tagName === 'SCRIPT' ||
        sibling.tagName === 'STYLE' ||
        sibling.tagName === 'TEMPLATE'
      ) {
        continue;
      }
      const hadInertAttr = sibling.hasAttribute('inert');
      const prevAriaHidden = sibling.getAttribute('aria-hidden');
      if (!hadInertAttr) sibling.setAttribute('inert', '');
      if (prevAriaHidden !== 'true') sibling.setAttribute('aria-hidden', 'true');
      restored.push({ sibling, hadInertAttr, prevAriaHidden });
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    (cancelBtnRef.current ?? dialogEl)?.focus?.();

    function handleKeyDown(event) {
      const el = dialogRef.current;
      if (!el) return;
      // Nothing beneath the modal may react to keys while it is open.
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!isPendingRef.current) onDismissRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = getVisibleFocusableElements(el);
      if (focusables.length === 0) {
        event.preventDefault();
        el.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !el.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !el.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
      for (const { sibling, hadInertAttr, prevAriaHidden } of restored) {
        if (!hadInertAttr) sibling.removeAttribute('inert');
        if (prevAriaHidden === null) sibling.removeAttribute('aria-hidden');
        else sibling.setAttribute('aria-hidden', prevAriaHidden);
      }
      const dynamicReturn = returnFocusRef?.current ?? null;
      const target = [dynamicReturn, returnNode, previouslyFocused].find(
        (node) => node?.isConnected && !node.hasAttribute?.('disabled') && !node.closest?.('[inert]')
      );
      target?.focus?.();
    };
    // returnFocusRef is a stable ref object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Disabled buttons drop focus; keep it inside the modal while the action runs,
  // then hand it back to the safe action once the buttons are usable again.
  useEffect(() => {
    const el = dialogRef.current;
    if (!isOpen || !el) return;
    if (isPending) {
      if (!el.contains(document.activeElement) || document.activeElement?.disabled) el.focus();
    } else if (!el.contains(document.activeElement) || document.activeElement === el) {
      cancelBtnRef.current?.focus?.();
    }
  }, [isOpen, isPending, error]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const errorMessage = typeof error === 'string' ? error : error?.message || null;

  return createPortal(
    <div
      ref={dialogRef}
      className="confirm-dialog-backdrop"
      data-confirm-dialog=""
      data-testid={testId}
      role={destructive ? 'alertdialog' : 'dialog'}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      tabIndex={-1}
      // React events bubble through portals; keep modal clicks away from parent handlers.
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget && !isPending) {
          event.preventDefault();
          dismissHandler?.();
        }
      }}
    >
      <div className="confirm-dialog-sheet" data-destructive={destructive ? 'true' : 'false'}>
        <h2 id={titleId} className="confirm-dialog-title">
          {title}
        </h2>
        <div id={descId} className="confirm-dialog-description">
          {description}
        </div>
        {details ? <div className="confirm-dialog-details">{details}</div> : null}

        {errorMessage ? (
          <p role="alert" className="confirm-dialog-error">
            {errorMessage}
          </p>
        ) : null}

        <div
          className={`confirm-dialog-actions${secondaryAction ? ' confirm-dialog-actions--three' : ''}`}
        >
          <button
            ref={cancelBtnRef}
            type="button"
            className="confirm-dialog-button confirm-dialog-button--safe"
            disabled={isPending}
            onClick={() => onCancel?.()}
          >
            {cancelLabel}
          </button>
          {secondaryAction ? (
            <button
              type="button"
              className="confirm-dialog-button confirm-dialog-button--warm"
              disabled={isPending}
              onClick={() => {
                if (!isPending) secondaryAction.onClick?.();
              }}
            >
              {secondaryAction.label}
            </button>
          ) : null}
          <button
            type="button"
            className={`confirm-dialog-button ${
              destructive ? 'confirm-dialog-button--danger' : 'confirm-dialog-button--primary'
            }`}
            disabled={isPending}
            aria-busy={isPending ? 'true' : undefined}
            onClick={() => {
              if (!isPending) onConfirm?.();
            }}
          >
            {isPending && pendingLabel ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default ConfirmDialog;
