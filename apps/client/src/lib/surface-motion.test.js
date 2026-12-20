import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EASE_ENTER,
  EASE_EXIT,
  changeSurface,
  isSurfaceTransitionManaged,
} from './surface-motion';

function setRect(el, rect) {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      ...rect,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
    }),
  });
}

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

async function flushMicrotasks(count = 4) {
  for (let i = 0; i < count; i += 1) {
    await Promise.resolve();
  }
}

describe('surface-motion 4 core laws', () => {
  let vt;
  let animateMock;
  let mm;

  beforeEach(() => {
    document.body.innerHTML = '';
    vt = mockViewTransitions();
    animateMock = mockElementAnimate();
    mm = mockMatchMedia({
      '(prefers-reduced-motion: reduce)': false,
      '(min-width: 1024px)': true,
      '(min-width: 768px)': true,
    });
  });

  afterEach(() => {
    mm.restore();
    animateMock.restore();
    vt.restore();
    document.body.innerHTML = '';
    delete document.documentElement.dataset.surfaceChange;
    delete document.documentElement.dataset.surfaceBack;
  });

  it('opens overlays directly from the clicked button and closes along the exact reverse path faster', async () => {
    const trigger = document.createElement('button');
    setRect(trigger, { left: 100, top: 60, width: 80, height: 40 }); // center (140, 80)
    document.body.appendChild(trigger);

    trigger.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    let curtain;
    let sheet;
    changeSurface('dialog', () => {
      curtain = document.createElement('div');
      curtain.setAttribute('data-motion-dialog', '');
      sheet = document.createElement('div');
      setRect(sheet, { left: 200, top: 100, width: 200, height: 200 }); // center (300, 200)
      curtain.appendChild(sheet);
      document.body.appendChild(curtain);
    });

    // Does NOT use startViewTransition for overlays
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.surfaceChange).toBe('dialog');
    expect(trigger.hasAttribute('data-surface-origin')).toBe(true);

    // Exact vector: (140 - 300, 80 - 200) = (-160, -120)
    const curtainEnter = animateMock.calls.find((c) => c.element === curtain);
    const sheetEnter = animateMock.calls.find((c) => c.element === sheet);
    expect(sheetEnter.keyframes[0].transform).toBe('translate3d(-160px, -120px, 0) scale(0.78)');
    expect(sheetEnter.keyframes[1].transform).toBe('translate3d(0, 0, 0) scale(1)');
    expect(sheetEnter.options.duration).toBeGreaterThanOrEqual(200);
    expect(sheetEnter.options.duration).toBeLessThanOrEqual(300);
    expect(sheetEnter.options.easing).toBe(EASE_ENTER);
    expect(curtainEnter.options.easing).toBe(EASE_ENTER);

    // Finish open
    sheetEnter.finish();
    curtainEnter.finish();
    await flushMicrotasks();
    expect(trigger.hasAttribute('data-surface-origin')).toBe(false);
    expect(document.documentElement.dataset.surfaceChange).toBeUndefined();

    // Now close from a close button inside the dialog: MUST reverse back to original trigger
    const closeBtn = document.createElement('button');
    sheet.appendChild(closeBtn);
    closeBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    animateMock.calls.length = 0;

    let unmounted = false;
    changeSurface('dialog', () => {
      unmounted = true;
      curtain.remove();
    });

    // Still mounted until exit finishes!
    expect(unmounted).toBe(false);
    expect(trigger.hasAttribute('data-surface-origin')).toBe(true);
    expect(closeBtn.hasAttribute('data-surface-origin')).toBe(false);

    const sheetExit = animateMock.calls.find((c) => c.element === sheet);
    const curtainExit = animateMock.calls.find((c) => c.element === curtain);
    expect(sheetExit.keyframes[0].transform).toBe('translate3d(0, 0, 0) scale(1)');
    expect(sheetExit.keyframes[1].transform).toBe('translate3d(-160px, -120px, 0) scale(0.78)');
    expect(sheetExit.options.easing).toBe(EASE_EXIT);
    expect(sheetExit.options.fill).toBe('forwards');
    expect(sheetExit.options.duration).toBeLessThan(sheetEnter.options.duration);
    expect(curtainExit.options.easing).toBe(EASE_EXIT);
    expect(curtainExit.options.duration).toBeLessThan(curtainEnter.options.duration);

    sheetExit.finish();
    curtainExit.finish();
    await flushMicrotasks();
    expect(unmounted).toBe(true);
    expect(trigger.hasAttribute('data-surface-origin')).toBe(false);
    expect(document.documentElement.dataset.surfaceChange).toBeUndefined();
  });

  it('falls back to the parent menu trigger when closing a dialog opened from a menuitem', async () => {
    const wrapper = document.createElement('div');
    const menuTrigger = document.createElement('button');
    menuTrigger.setAttribute('aria-haspopup', 'menu');
    setRect(menuTrigger, { left: 400, top: 20, width: 44, height: 44 }); // center (422, 42)
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    const menuItem = document.createElement('button');
    menuItem.setAttribute('role', 'menuitem');
    setRect(menuItem, { left: 320, top: 80, width: 120, height: 44 });
    menu.appendChild(menuItem);
    wrapper.append(menuTrigger, menu);
    document.body.appendChild(wrapper);

    menuItem.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    let curtain;
    let sheet;
    changeSurface('dialog', () => {
      menu.remove();
      curtain = document.createElement('div');
      curtain.setAttribute('data-motion-dialog', '');
      sheet = document.createElement('div');
      setRect(sheet, { left: 200, top: 100, width: 200, height: 200 });
      curtain.appendChild(sheet);
      document.body.appendChild(curtain);
    });

    expect(menuItem.hasAttribute('data-surface-origin')).toBe(true);
    for (const c of animateMock.calls) c.finish();
    await flushMicrotasks();
    animateMock.calls.length = 0;

    changeSurface('dialog', () => {
      curtain.remove();
    });

    expect(menuTrigger.hasAttribute('data-surface-origin')).toBe(true);
    for (const c of animateMock.calls) c.finish();
    await flushMicrotasks();
    expect(menuTrigger.hasAttribute('data-surface-origin')).toBe(false);
  });

  it('keeps every enter in 200-300ms with EASE_ENTER and every exit faster with EASE_EXIT (never linear)', async () => {
    const trigger = document.createElement('button');
    setRect(trigger, { left: 200, top: 50, width: 44, height: 44 });
    document.body.appendChild(trigger);

    // 1. Directional kinds (enter only)
    const directionalKinds = [
      { kind: 'workspace', el: () => { const d = document.createElement('div'); d.setAttribute('data-workspace-stage', ''); return d; } },
      { kind: 'album-page', el: () => { const d = document.createElement('div'); d.setAttribute('data-workspace-stage', ''); return d; } },
      { kind: 'setup', el: () => { const d = document.createElement('div'); d.className = 'bs-setup-body'; return d; } },
      { kind: 'tools', el: () => { const w = document.createElement('div'); w.setAttribute('data-editor-tools', ''); w.appendChild(document.createElement('div')); return w; } },
      { kind: 'review-tab', el: () => { const w = document.createElement('div'); w.setAttribute('data-review-panel-body', ''); w.appendChild(document.createElement('div')); return w; } },
      { kind: 'photo-swap', el: () => { const i = document.createElement('img'); i.setAttribute('data-print-image', ''); return i; } },
    ];

    for (const item of directionalKinds) {
      document.body.innerHTML = '';
      animateMock.calls.length = 0;
      document.body.appendChild(item.el());
      changeSurface(item.kind, () => {});
      expect(animateMock.calls.length).toBeGreaterThanOrEqual(1);
      for (const call of animateMock.calls) {
        expect(call.options.easing).toBe(EASE_ENTER);
        expect(call.options.easing).not.toContain('linear');
        expect(call.options.duration).toBeGreaterThanOrEqual(200);
        expect(call.options.duration).toBeLessThanOrEqual(300);
        call.finish();
      }
      await flushMicrotasks();
    }

    // 2. Paired enter/exit surfaces
    const pairedCases = [
      {
        name: 'menu',
        setup: () => {
          const wrap = document.createElement('div');
          const btn = document.createElement('button');
          btn.setAttribute('aria-haspopup', 'menu');
          setRect(btn, { left: 160, top: 20, width: 44, height: 44 });
          wrap.appendChild(btn);
          document.body.appendChild(wrap);
          return { wrap, btn };
        },
        open: ({ wrap }) => {
          changeSurface('menu', () => {
            const m = document.createElement('div');
            m.setAttribute('role', 'menu');
            setRect(m, { left: 40, top: 70, width: 200, height: 120 });
            wrap.appendChild(m);
          });
        },
        close: () => {
          changeSurface('menu', () => document.querySelector('[role="menu"]')?.remove(), { backwards: true });
        },
        assertOrigin: () => {
          expect(document.querySelector('[role="menu"]').style.transformOrigin).toBe('142px top');
        },
      },
      {
        name: 'album-form',
        setup: () => {
          const btn = document.createElement('button');
          setRect(btn, { left: 300, top: 20, width: 100, height: 44 });
          document.body.appendChild(btn);
          return { btn };
        },
        open: ({ btn }) => {
          changeSurface(
            'album-form',
            () => {
              const form = document.createElement('form');
              form.className = 'album-form';
              setRect(form, { left: 100, top: 70, width: 320, height: 220 });
              document.body.appendChild(form);
            },
            { source: btn }
          );
        },
        close: () => {
          changeSurface('album-form', () => document.querySelector('.album-form')?.remove());
        },
      },
      {
        name: 'info',
        setup: () => ({}),
        open: () => {
          changeSurface('info', () => {
            const aside = document.createElement('aside');
            aside.setAttribute('data-print-info', '');
            document.body.appendChild(aside);
          });
        },
        close: () => {
          changeSurface('info', () => document.querySelector('[data-print-info]')?.remove());
        },
      },
      {
        name: 'review-drawer',
        setup: () => ({}),
        open: () => {
          changeSurface('review-drawer', () => {
            const card = document.createElement('div');
            card.setAttribute('data-review-panel-card', '');
            document.body.appendChild(card);
          });
        },
        close: () => {
          changeSurface('review-drawer', () => document.querySelector('[data-review-panel-card]')?.remove(), {
            backwards: true,
          });
        },
      },
      {
        name: 'capture-drawer',
        setup: () => {
          const btn = document.createElement('button');
          setRect(btn, { left: 800, top: 20, width: 80, height: 44 });
          document.body.appendChild(btn);
          return { btn };
        },
        open: ({ btn }) => {
          changeSurface(
            'capture-drawer',
            () => {
              const bd = document.createElement('div');
              bd.setAttribute('data-capture-drawer-backdrop', '');
              const dr = document.createElement('aside');
              dr.id = 'booth-filters-drawer';
              setRect(dr, { left: 600, top: 80, width: 320, height: 400 });
              document.body.append(bd, dr);
            },
            { source: btn }
          );
        },
        close: () => {
          changeSurface(
            'capture-drawer',
            () => {
              document.querySelector('#booth-filters-drawer')?.remove();
              document.querySelector('[data-capture-drawer-backdrop]')?.remove();
            },
            { backwards: true }
          );
        },
      },
    ];

    for (const pair of pairedCases) {
      document.body.innerHTML = '';
      animateMock.calls.length = 0;
      const ctx = pair.setup();
      pair.open(ctx);
      pair.assertOrigin?.();
      const enterCalls = [...animateMock.calls];
      expect(enterCalls.length).toBeGreaterThanOrEqual(1);
      const maxEnter = Math.max(...enterCalls.map((c) => c.options.duration));
      expect(maxEnter).toBeGreaterThanOrEqual(200);
      expect(maxEnter).toBeLessThanOrEqual(300);
      for (const c of enterCalls) {
        expect(c.options.easing).toBe(EASE_ENTER);
        expect(c.options.easing).not.toContain('linear');
        c.finish();
      }
      await flushMicrotasks();

      animateMock.calls.length = 0;
      pair.close(ctx);
      const exitCalls = [...animateMock.calls];
      expect(exitCalls.length).toBeGreaterThanOrEqual(1);
      for (const c of exitCalls) {
        expect(c.options.easing).toBe(EASE_EXIT);
        expect(c.options.easing).not.toContain('linear');
        expect(c.options.duration).toBeLessThan(maxEnter);
        c.finish();
      }
      await flushMicrotasks();
    }
  });

  it('animates reverse exits for album-search and inline disclosures before unmount', async () => {
    const searchWrap = document.createElement('div');
    searchWrap.className = 'album-search-inline';
    document.body.appendChild(searchWrap);

    let searchClosed = false;
    changeSurface('album-search', () => { searchClosed = true; searchWrap.remove(); }, { backwards: true });
    expect(searchClosed).toBe(false);
    expect(animateMock.calls[0].options.easing).toBe(EASE_EXIT);
    expect(animateMock.calls[0].options.duration).toBe(160);
    expect(animateMock.calls[0].keyframes[1].clipPath).toBe('inset(-5px -5px -5px 100%)');
    animateMock.calls[0].finish();
    await flushMicrotasks();
    expect(searchClosed).toBe(true);

    animateMock.calls.length = 0;
    const panel = document.createElement('div');
    panel.id = 'r1-mobile-filters';
    setRect(panel, { left: 0, top: 0, width: 320, height: 180 });
    document.body.appendChild(panel);

    let disclosureClosed = false;
    changeSurface(
      'disclosure',
      () => { disclosureClosed = true; panel.remove(); },
      { backwards: true, selector: '#r1-mobile-filters' }
    );
    expect(disclosureClosed).toBe(false);
    expect(animateMock.calls[0].options.easing).toBe(EASE_EXIT);
    expect(animateMock.calls[0].options.duration).toBe(160);
    animateMock.calls[0].finish();
    await flushMicrotasks();
    expect(disclosureClosed).toBe(true);
  });

  it('uses non-linear opacity-only keyframes under prefers-reduced-motion: reduce', async () => {
    mm.restore();
    mm = mockMatchMedia({ '(prefers-reduced-motion: reduce)': true, '(min-width: 1024px)': true });

    const stage = document.createElement('div');
    stage.setAttribute('data-workspace-stage', '');
    document.body.appendChild(stage);

    changeSurface('workspace', () => {});
    expect(animateMock.calls).toHaveLength(1);
    expect(animateMock.calls[0].options.easing).toBe(EASE_ENTER);
    expect(animateMock.calls[0].keyframes[0]).not.toHaveProperty('translate');
    animateMock.calls[0].finish();
    await flushMicrotasks();

    // Also test fadeThroughChange fallback (public-page without startViewTransition)
    vt.restore();
    document.startViewTransition = undefined;
    const rootChild = document.createElement('div');
    const root = document.createElement('div');
    root.id = 'root';
    root.appendChild(rootChild);
    document.body.appendChild(root);
    animateMock.calls.length = 0;

    changeSurface('public-page', () => {});
    await flushMicrotasks();
    expect(animateMock.calls[0].options.easing).toBe(EASE_EXIT);
    animateMock.calls[0].finish();
    await flushMicrotasks(6);
    expect(animateMock.calls[1].options.easing).toBe(EASE_ENTER);
    animateMock.calls[1].finish();
    await flushMicrotasks();
  });

  it('cancels in-flight exits cleanly on rapid interruption and commits once', () => {
    const form = document.createElement('form');
    form.className = 'album-form';
    form.style.overflow = 'visible';
    form.style.pointerEvents = 'auto';
    setRect(form, { left: 0, top: 0, width: 400, height: 180 });
    document.body.appendChild(form);

    let closedCount = 0;
    changeSurface('album-form', () => {
      closedCount += 1;
      form.remove();
    });
    const firstAnim = animateMock.calls[0];
    expect(form.style.overflow).toBe('clip');
    expect(form.style.pointerEvents).toBe('none');

    const stage = document.createElement('div');
    stage.setAttribute('data-workspace-stage', '');
    document.body.appendChild(stage);
    changeSurface('workspace', () => {});

    expect(firstAnim.cancel).toHaveBeenCalledTimes(1);
    expect(closedCount).toBe(1);
    expect(form.style.overflow).toBe('visible');
    expect(form.style.pointerEvents).toBe('auto');
  });

  it('reports isSurfaceTransitionManaged() true only during commit and uses View Transitions for public-page', async () => {
    expect(isSurfaceTransitionManaged()).toBe(false);
    let insideWs = false;
    changeSurface('workspace', () => {
      insideWs = isSurfaceTransitionManaged();
    });
    expect(insideWs).toBe(true);
    expect(isSurfaceTransitionManaged()).toBe(false);

    let insideVt = false;
    changeSurface('public-page', () => {
      insideVt = isSurfaceTransitionManaged();
    });
    expect(insideVt).toBe(true);
    expect(isSurfaceTransitionManaged()).toBe(false);
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.surfaceChange).toBe('public-page');
    await vt.transitions[0].complete();
    expect(document.documentElement.dataset.surfaceChange).toBeUndefined();
  });
});
