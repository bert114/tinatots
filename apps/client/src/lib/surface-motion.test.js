import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeSurface, isSurfaceTransitionManaged } from './surface-motion';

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

function mockElementAnimate() {
  const calls = [];
  const original = Element.prototype.animate;
  Element.prototype.animate = vi.fn(function (keyframes, options) {
    let resolveFinished;
    const finished = new Promise((resolve) => {
      resolveFinished = resolve;
    });
    const anim = {
      element: this,
      keyframes,
      options,
      finished,
      cancel: vi.fn(() => resolveFinished()),
      finish() {
        resolveFinished();
        return finished;
      },
    };
    calls.push(anim);
    return anim;
  });
  return {
    calls,
    restore() {
      Element.prototype.animate = original;
    },
  };
}

function mockMatchMedia(matchesMap = {}) {
  const original = window.matchMedia;
  window.matchMedia = vi.fn((query) => ({
    matches: Boolean(matchesMap[query]),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  return {
    restore() {
      window.matchMedia = original;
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
    document.documentElement.style.removeProperty('--sheet-from-x');
    document.documentElement.style.removeProperty('--sheet-from-y');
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

describe('surface-motion contained WAAPI vs viewport-locked View Transitions', () => {
  let vt;
  let animateMock;
  let mm;

  beforeEach(() => {
    document.body.innerHTML = '';
    vt = mockViewTransitions();
    animateMock = mockElementAnimate();
    mm = mockMatchMedia({ '(prefers-reduced-motion: reduce)': false, '(min-width: 1024px)': true });
  });

  afterEach(() => {
    mm.restore();
    animateMock.restore();
    vt.restore();
    document.body.innerHTML = '';
    delete document.documentElement.dataset.surfaceChange;
    delete document.documentElement.dataset.surfaceBack;
    document.documentElement.style.removeProperty('--sheet-from-x');
    document.documentElement.style.removeProperty('--sheet-from-y');
  });

  it('runs contained in-DOM WAAPI for all workspace/panel kinds without calling startViewTransition', () => {
    const cases = [
      {
        kind: 'workspace',
        setup: () => {
          const el = document.createElement('div');
          el.setAttribute('data-workspace-stage', '');
          document.body.appendChild(el);
          return el;
        },
      },
      {
        kind: 'album-page',
        setup: () => {
          const el = document.createElement('div');
          el.setAttribute('data-workspace-stage', '');
          document.body.appendChild(el);
          return el;
        },
      },
      {
        kind: 'setup',
        setup: () => {
          const el = document.createElement('div');
          el.className = 'bs-setup-body';
          document.body.appendChild(el);
          return el;
        },
      },
      {
        kind: 'tools',
        setup: () => {
          const wrapper = document.createElement('div');
          wrapper.setAttribute('data-editor-tools', '');
          const child = document.createElement('div');
          wrapper.appendChild(child);
          document.body.appendChild(wrapper);
          return child;
        },
      },
      {
        kind: 'review-drawer',
        setup: () => {
          const el = document.createElement('div');
          el.setAttribute('data-review-panel-card', '');
          document.body.appendChild(el);
          return el;
        },
      },
      {
        kind: 'review-tab',
        setup: () => {
          const wrapper = document.createElement('div');
          wrapper.setAttribute('data-review-panel-body', '');
          const child = document.createElement('div');
          wrapper.appendChild(child);
          document.body.appendChild(wrapper);
          return child;
        },
      },
      {
        kind: 'photo-swap',
        setup: () => {
          const el = document.createElement('img');
          el.setAttribute('data-print-image', '');
          document.body.appendChild(el);
          return el;
        },
      },
      {
        kind: 'info',
        setup: () => {
          const el = document.createElement('aside');
          el.setAttribute('data-print-info', '');
          document.body.appendChild(el);
          return el;
        },
      },
      {
        kind: 'album-form',
        setup: () => null,
        update: () => {
          const form = document.createElement('form');
          form.className = 'album-form';
          Object.defineProperty(form, 'getBoundingClientRect', {
            value: () => ({ height: 220, width: 400, top: 0, left: 0, right: 400, bottom: 220 }),
          });
          document.body.appendChild(form);
        },
      },
    ];

    for (const testCase of cases) {
      document.body.innerHTML = '';
      animateMock.calls.length = 0;
      const target = testCase.setup();

      changeSurface(testCase.kind, testCase.update ?? (() => {}));

      expect(document.startViewTransition).not.toHaveBeenCalled();
      expect(animateMock.calls.length).toBeGreaterThanOrEqual(1);
      if (target) {
        expect(animateMock.calls[0].element).toBe(target);
      }
      expect(document.documentElement.dataset.surfaceChange).toBeUndefined();
    }
  });

  it('uses opacity-only keyframes under prefers-reduced-motion: reduce', () => {
    mm.restore();
    mm = mockMatchMedia({ '(prefers-reduced-motion: reduce)': true, '(min-width: 1024px)': true });

    const stage = document.createElement('div');
    stage.setAttribute('data-workspace-stage', '');
    document.body.appendChild(stage);

    changeSurface('workspace', () => {});

    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(animateMock.calls).toHaveLength(1);
    const [keyframes, options] = [animateMock.calls[0].keyframes, animateMock.calls[0].options];
    expect(options.duration).toBe(90);
    expect(keyframes[0]).not.toHaveProperty('translate');
    expect(keyframes[1]).not.toHaveProperty('translate');
  });

  it('reports isSurfaceTransitionManaged() true only during the synchronous commit', () => {
    expect(isSurfaceTransitionManaged()).toBe(false);
    let inside = false;
    changeSurface('workspace', () => {
      inside = isSurfaceTransitionManaged();
    });
    expect(inside).toBe(true);
    expect(isSurfaceTransitionManaged()).toBe(false);

    let insideVt = false;
    changeSurface('public-page', () => {
      insideVt = isSurfaceTransitionManaged();
    });
    expect(insideVt).toBe(true);
    expect(isSurfaceTransitionManaged()).toBe(false);
  });

  it('cancels prior WAAPI animation and restores album-form styles on rapid interruption', () => {
    const form = document.createElement('form');
    form.className = 'album-form';
    form.style.overflow = 'visible';
    form.style.pointerEvents = 'auto';
    Object.defineProperty(form, 'getBoundingClientRect', {
      value: () => ({ height: 180, width: 400, top: 0, left: 0, right: 400, bottom: 180 }),
    });
    document.body.appendChild(form);

    let closedCount = 0;
    changeSurface('album-form', () => {
      closedCount += 1;
      form.remove();
    });
    expect(animateMock.calls).toHaveLength(1);
    const firstAnim = animateMock.calls[0];
    expect(form.style.overflow).toBe('clip');
    expect(form.style.pointerEvents).toBe('none');

    // Interrupt immediately with another surface change
    const stage = document.createElement('div');
    stage.setAttribute('data-workspace-stage', '');
    document.body.appendChild(stage);
    changeSurface('workspace', () => {});

    expect(firstAnim.cancel).toHaveBeenCalledTimes(1);
    expect(closedCount).toBe(1);
    expect(form.style.overflow).toBe('visible');
    expect(form.style.pointerEvents).toBe('auto');
  });

  it('sets clamped --sheet-from-x/--sheet-from-y for overlay transitions and cleans them up', async () => {
    const prevWidth = window.innerWidth;
    const prevHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1200 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });

    try {
      const btn = document.createElement('button');
      Object.defineProperty(btn, 'getBoundingClientRect', {
        value: () => ({ left: 1100, top: 0, width: 100, height: 40, right: 1200, bottom: 40 }),
      });
      document.body.appendChild(btn);

      changeSurface(
        'dialog',
        () => {
          const dialog = document.createElement('div');
          dialog.setAttribute('data-motion-dialog', '');
          document.body.appendChild(dialog);
        },
        { source: btn }
      );

      expect(document.documentElement.style.getPropertyValue('--sheet-from-x')).toBe('14px');
      expect(document.documentElement.style.getPropertyValue('--sheet-from-y')).toBe('-14px');

      await vt.transitions[0].complete();
      expect(document.documentElement.style.getPropertyValue('--sheet-from-x')).toBe('');
      expect(document.documentElement.style.getPropertyValue('--sheet-from-y')).toBe('');

      // Also verify print and zoom set and clear offsets without data-print-origin
      changeSurface('print', () => {}, { source: btn });
      expect(btn.hasAttribute('data-print-origin')).toBe(false);
      expect(document.documentElement.style.getPropertyValue('--sheet-from-x')).toBe('14px');
      await vt.transitions[1].complete();
      expect(document.documentElement.style.getPropertyValue('--sheet-from-x')).toBe('');
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: prevHeight });
    }
  });

  it('uses View Transitions for public-page with data-surface-change="public-page" and cleans up', async () => {
    changeSurface('public-page', () => {});
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.surfaceChange).toBe('public-page');
    await vt.transitions[0].complete();
    expect(document.documentElement.dataset.surfaceChange).toBeUndefined();
  });
});
