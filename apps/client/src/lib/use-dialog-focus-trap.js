import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(', ');

export function getVisibleFocusableElements(container) {
  if (!container) {
    return [];
  }
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('disabled')) {
      return false;
    }
    let node = el;
    while (node && node !== container) {
      if (
        node.hasAttribute('hidden') ||
        node.hasAttribute('inert') ||
        node.getAttribute('aria-hidden') === 'true'
      ) {
        return false;
      }
      if (typeof window.getComputedStyle === 'function') {
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return false;
        }
      }
      node = node.parentElement;
    }
    return true;
  });
}

function getFocusableElements(container) {
  return getVisibleFocusableElements(container);
}

/**
 * Shared accessible modal focus trap:
 * - Marks background sibling subtrees outside `dialogRef` with `inert` + `aria-hidden="true"`
 * - Focuses `initialFocusRef` (or first focusable element inside the dialog) on open
 * - Traps Tab / Shift+Tab inside the dialog and closes on Escape when `!isDisabled`
 * - Removes `inert` BEFORE restoring focus to `returnFocusRef` (or prior active element) on close
 */
export function useDialogFocusTrap({
  isOpen,
  dialogRef,
  initialFocusRef,
  returnFocusRef,
  onClose,
  isDisabled = false,
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isDisabledRef = useRef(isDisabled);
  isDisabledRef.current = isDisabled;

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const dialogEl = dialogRef.current;
    if (!dialogEl) {
      return undefined;
    }

    const returnFocusNode = returnFocusRef?.current ?? null;
    const previouslyFocusedNode =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const restoredNodes = [];
    let current = dialogEl;
    while (current && current !== document.body && current.parentElement) {
      const parent = current.parentElement;
      for (const sibling of Array.from(parent.children)) {
        if (sibling === current || sibling.tagName === 'SCRIPT' || sibling.tagName === 'STYLE') {
          continue;
        }
        const hadInertAttr = sibling.hasAttribute('inert');
        const prevInertProp = Boolean(sibling.inert);
        const prevAriaHidden = sibling.getAttribute('aria-hidden');
        if (!hadInertAttr) {
          sibling.setAttribute('inert', '');
        }
        sibling.inert = true;
        if (prevAriaHidden !== 'true') {
          sibling.setAttribute('aria-hidden', 'true');
        }
        restoredNodes.push({ sibling, hadInertAttr, prevInertProp, prevAriaHidden });
      }
      current = parent;
    }

    const initialTarget =
      initialFocusRef?.current ?? getFocusableElements(dialogEl)[0] ?? dialogEl;
    initialTarget?.focus?.();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        if (!isDisabledRef.current) {
          event.preventDefault();
          onCloseRef.current?.();
        }
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const focusables = getFocusableElements(dialogEl);
      if (focusables.length === 0) {
        event.preventDefault();
        dialogEl.focus?.();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || active === dialogEl || !dialogEl.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogEl.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);

      for (const { sibling, hadInertAttr, prevInertProp, prevAriaHidden } of restoredNodes) {
        if (!hadInertAttr) {
          sibling.removeAttribute('inert');
        }
        sibling.inert = prevInertProp;
        if (prevAriaHidden === null) {
          sibling.removeAttribute('aria-hidden');
        } else {
          sibling.setAttribute('aria-hidden', prevAriaHidden);
        }
      }

      const dynamicReturnNode = returnFocusRef?.current ?? null;
      const restoreTarget =
        (dynamicReturnNode?.isConnected ? dynamicReturnNode : null) ??
        (returnFocusNode?.isConnected ? returnFocusNode : null) ??
        (previouslyFocusedNode?.isConnected ? previouslyFocusedNode : null);
      restoreTarget?.focus?.();
    };
  }, [isOpen, dialogRef, initialFocusRef, returnFocusRef]);
}
