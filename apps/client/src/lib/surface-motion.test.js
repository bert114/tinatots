import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeSurface } from './surface-motion';

function mockViewTransitions() {
  const transitions = [];
  const original = document.startViewTransition;
  document.startViewTransition = vi.fn((commit) => {
    let resolveFinished;
    const finished = new Promise((resolve) => {
      resolveFinished = resolve;
    });
    const entry = {
      ready: Promise.resolve(),
      finished,
      skipTransition: vi.fn(),
      complete() {
        resolveFinished();
        return finished;
      },
    };
    commit();
    transitions.push(entry);
    return entry;
  });
  return {
    transitions,
    restore() {
      document.startViewTransition = original;
    },
  };
}

describe('surface-motion origin capture', () => {
  let vt;

  beforeEach(() => {
    document.body.innerHTML = '';
    vt = mockViewTransitions();
  });

  afterEach(() => {
    vt.restore();
    document.body.innerHTML = '';
    delete document.documentElement.dataset.surfaceChange;
    delete document.documentElement.dataset.surfaceBack;
  });

  it('marks the pressed button as dialog origin and cleans it after the transition', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Share';
    document.body.appendChild(trigger);

    trigger.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    changeSurface('dialog', () => {
      const dialog = document.createElement('div');
      dialog.setAttribute('data-motion-dialog', '');
      document.body.appendChild(dialog);
    });

    expect(document.documentElement.dataset.surfaceChange).toBe('dialog');
    expect(trigger.hasAttribute('data-surface-origin')).toBe(true);

    await vt.transitions[0].complete();
    expect(trigger.hasAttribute('data-surface-origin')).toBe(false);
    expect(document.documentElement.dataset.surfaceChange).toBeUndefined();
  });

  it('reuses the original trigger when closing a dialog from its close button', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Delete';
    document.body.appendChild(trigger);

    let closeBtn;
    trigger.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    changeSurface('dialog', () => {
      const dialog = document.createElement('div');
      dialog.setAttribute('data-motion-dialog', '');
      closeBtn = document.createElement('button');
      dialog.appendChild(closeBtn);
      document.body.appendChild(dialog);
    });
    await vt.transitions[0].complete();

    closeBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    changeSurface('dialog', () => {
      document.querySelector('[data-motion-dialog]')?.remove();
    });

    expect(trigger.hasAttribute('data-surface-origin')).toBe(true);
    expect(closeBtn.hasAttribute('data-surface-origin')).toBe(false);

    await vt.transitions[1].complete();
    expect(trigger.hasAttribute('data-surface-origin')).toBe(false);
  });

  it('falls back to the menu trigger when closing a dialog opened from a menuitem', async () => {
    const wrapper = document.createElement('div');
    const menuTrigger = document.createElement('button');
    menuTrigger.setAttribute('aria-haspopup', 'menu');
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    const menuItem = document.createElement('button');
    menuItem.setAttribute('role', 'menuitem');
    menu.appendChild(menuItem);
    wrapper.append(menuTrigger, menu);
    document.body.appendChild(wrapper);

    menuItem.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    changeSurface('dialog', () => {
      menu.remove();
      const dialog = document.createElement('div');
      dialog.setAttribute('data-motion-dialog', '');
      document.body.appendChild(dialog);
    });

    expect(menuItem.hasAttribute('data-surface-origin')).toBe(true);
    await vt.transitions[0].complete();
    expect(menuItem.hasAttribute('data-surface-origin')).toBe(false);

    changeSurface('dialog', () => {
      document.querySelector('[data-motion-dialog]')?.remove();
    });

    expect(menuTrigger.hasAttribute('data-surface-origin')).toBe(true);
    await vt.transitions[1].complete();
    expect(menuTrigger.hasAttribute('data-surface-origin')).toBe(false);
  });

  it('uses explicit source for zoom without setting data-print-origin', async () => {
    const zoomBtn = document.createElement('button');
    document.body.appendChild(zoomBtn);

    changeSurface(
      'zoom',
      () => {
        const zoomDialog = document.createElement('div');
        zoomDialog.id = 'booth-review-zoom-dialog';
        document.body.appendChild(zoomDialog);
      },
      { source: zoomBtn }
    );

    expect(zoomBtn.hasAttribute('data-surface-origin')).toBe(true);
    expect(zoomBtn.hasAttribute('data-print-origin')).toBe(false);
    await vt.transitions[0].complete();
    expect(zoomBtn.hasAttribute('data-surface-origin')).toBe(false);
  });
});
