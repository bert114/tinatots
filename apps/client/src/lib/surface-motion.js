import { flushSync } from 'react-dom';

let activeChange = null;
let managedCommit = false;
let lastPress = null;

export const EASE_ENTER = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const EASE_EXIT = 'cubic-bezier(0.32, 0, 0.67, 0)';

const OVERLAY_SPECS = {
  dialog: { curtain: '[data-motion-dialog]', sheet: '[data-motion-dialog] > :first-child', scale: 0.78 },
  help: { curtain: '[data-booth-help-backdrop]', sheet: '#booth-help-dialog', scale: 0.78 },
  zoom: { curtain: null, sheet: '#booth-review-zoom-dialog', scale: 0.88 },
  print: { curtain: '[data-print-viewer]', sheet: '[data-print-viewer] > :first-child', scale: 0.78 },
  studio: { curtain: '[data-studio-dialog]', sheet: '[data-studio-dialog] > :first-child', scale: 0.82 },
};

const origins = {};

if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      lastPress = target?.closest('button, a, [role="button"], [role="menuitem"]') ?? null;
    },
    true
  );
  window.addEventListener(
    'keydown',
    () => {
      lastPress = null;
    },
    true
  );
}

const fallbackTargets = {
  'public-page': '#root > :first-child',
};

export function isSurfaceTransitionManaged() {
  return managedCommit;
}

function commitManaged(update) {
  managedCommit = true;
  try {
    flushSync(update);
  } finally {
    managedCommit = false;
  }
}

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

function isDesktopViewport() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(min-width: 1024px)')?.matches);
}

function isTabletOrUpViewport() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(min-width: 768px)')?.matches);
}

function canUseWaapi() {
  return typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
}

function validOrigin(element) {
  return element instanceof Element &&
    element.isConnected &&
    element !== document.body &&
    element !== document.documentElement
    ? element
    : null;
}

function findMenuTrigger(element) {
  const menu = element?.closest?.('[role="menu"]');
  return menu?.parentElement?.querySelector('[aria-haspopup="menu"]') ?? null;
}

function hasRect(rect) {
  return Boolean(rect && rect.width > 0 && rect.height > 0);
}

function readRect(element) {
  if (!(element instanceof Element)) return null;
  const rect = element.getBoundingClientRect?.();
  return hasRect(rect) ? rect : null;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function computeOriginVector(originRect, targetRect, maxDist = 320) {
  if (!hasRect(originRect) || !hasRect(targetRect)) {
    return { dx: 0, dy: 16 };
  }
  const rawDx = originRect.left + originRect.width / 2 - (targetRect.left + targetRect.width / 2);
  const rawDy = originRect.top + originRect.height / 2 - (targetRect.top + targetRect.height / 2);
  const dist = Math.hypot(rawDx, rawDy);
  const ratio = dist > maxDist ? maxDist / dist : 1;
  return { dx: Math.round(rawDx * ratio), dy: Math.round(rawDy * ratio) };
}

function computeAnchoredOriginX(triggerRect, targetRect, fallback = 'top right') {
  if (!hasRect(triggerRect) || !hasRect(targetRect)) {
    return fallback;
  }
  const triggerCenterX = triggerRect.left + triggerRect.width / 2;
  const maxX = Math.max(16, Math.round(targetRect.width) - 16);
  const x = clamp(Math.round(triggerCenterX - targetRect.left), 16, maxX);
  return `${x}px top`;
}

function resetScrollTop() {
  if (typeof window !== 'undefined' && window.scrollY > 0) {
    window.scrollTo?.({ top: 0, behavior: 'instant' });
  }
}

function saveStyles(element, keys) {
  const saved = {};
  for (const key of keys) {
    saved[key] = element.style[key];
  }
  return saved;
}

function restoreStyles(element, saved) {
  if (!element || !saved) return;
  for (const [key, value] of Object.entries(saved)) {
    element.style[key] = value;
  }
}

function awaitAnimations(animations, onDone) {
  const promises = animations
    .map((anim) => anim?.finished)
    .filter((p) => Boolean(p && typeof p.then === 'function'));
  if (promises.length === 0) {
    onDone();
    return;
  }
  Promise.allSettled(promises).finally(onDone);
}

function trackExit(animations, { onCleanup, commitOnce }) {
  const change = {
    finish() {
      for (const anim of animations) {
        anim?.cancel();
      }
      onCleanup();
      commitOnce();
    },
  };
  activeChange = change;
  awaitAnimations(animations, () => {
    if (activeChange !== change) return;
    for (const anim of animations) {
      anim?.cancel();
    }
    onCleanup();
    commitOnce();
    activeChange = null;
  });
}

function trackEnter(animations, onCleanup = () => {}) {
  const change = {
    finish() {
      for (const anim of animations) {
        anim?.cancel();
      }
      onCleanup();
    },
  };
  activeChange = change;
  awaitAnimations(animations, () => {
    if (activeChange !== change) return;
    onCleanup();
    activeChange = null;
  });
}

function runOverlayChange(kind, update, source, pressed) {
  const spec = OVERLAY_SPECS[kind];
  const root = document.documentElement;
  const reduced = prefersReducedMotion();
  const existingSheet = document.querySelector(spec.sheet);

  if (existingSheet) {
    const saved = origins[kind];
    delete origins[kind];
    const origin = validOrigin(source) ?? validOrigin(saved?.element) ?? validOrigin(saved?.fallback);
    const originRect = readRect(origin) ?? saved?.rect ?? null;
    const sheetRect = readRect(existingSheet);
    const { dx, dy } = computeOriginVector(originRect, sheetRect);
    const curtainEl = spec.curtain ? document.querySelector(spec.curtain) : null;
    const distinctCurtain = curtainEl && curtainEl !== existingSheet ? curtainEl : null;

    const savedSheet = saveStyles(existingSheet, ['pointerEvents']);
    const savedCurtain = distinctCurtain ? saveStyles(distinctCurtain, ['pointerEvents']) : null;
    existingSheet.style.pointerEvents = 'none';
    if (distinctCurtain) distinctCurtain.style.pointerEvents = 'none';

    root.dataset.surfaceChange = kind;
    origin?.setAttribute('data-surface-origin', '');

    let committed = false;
    const cleanup = () => {
      restoreStyles(existingSheet, savedSheet);
      if (distinctCurtain) restoreStyles(distinctCurtain, savedCurtain);
      delete root.dataset.surfaceChange;
      delete root.dataset.surfaceBack;
      origin?.removeAttribute('data-surface-origin');
    };
    const commitOnce = () => {
      if (committed) return;
      committed = true;
      commitManaged(update);
    };

    const animations = [];
    const sheetAnim = existingSheet.animate(
      reduced
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
            { opacity: 0, transform: `translate3d(${dx}px, ${dy}px, 0) scale(${spec.scale})` },
          ],
      { duration: reduced ? 110 : 170, easing: EASE_EXIT, fill: 'forwards' }
    );
    if (sheetAnim) animations.push(sheetAnim);

    if (distinctCurtain) {
      const curtainAnim = distinctCurtain.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: reduced ? 115 : 180, easing: EASE_EXIT, fill: 'forwards' }
      );
      if (curtainAnim) animations.push(curtainAnim);
    }

    if (animations.length === 0) {
      cleanup();
      commitOnce();
      return;
    }
    trackExit(animations, { onCleanup: cleanup, commitOnce });
    return;
  }

  // Opening overlay: measure origin BEFORE commitManaged unmounts any menuitem.
  const origin = validOrigin(source) ?? validOrigin(pressed) ?? validOrigin(document.activeElement);
  const originRect = readRect(origin);
  if (origin) {
    origins[kind] = {
      element: origin,
      fallback: findMenuTrigger(origin),
      rect: originRect,
    };
  } else {
    delete origins[kind];
  }

  root.dataset.surfaceChange = kind;
  origin?.setAttribute('data-surface-origin', '');

  commitManaged(update);

  const sheetEl = document.querySelector(spec.sheet);
  const curtainEl = spec.curtain ? document.querySelector(spec.curtain) : null;
  const distinctCurtain = curtainEl && curtainEl !== sheetEl ? curtainEl : null;

  const cleanup = () => {
    delete root.dataset.surfaceChange;
    delete root.dataset.surfaceBack;
    origin?.removeAttribute('data-surface-origin');
  };

  if (!sheetEl && !distinctCurtain) {
    cleanup();
    return;
  }

  const animations = [];
  if (distinctCurtain) {
    const curtainAnim = distinctCurtain.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: reduced ? 150 : 210, easing: EASE_ENTER }
    );
    if (curtainAnim) animations.push(curtainAnim);
  }

  if (sheetEl) {
    const { dx, dy } = computeOriginVector(originRect, readRect(sheetEl));
    const sheetAnim = sheetEl.animate(
      reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: `translate3d(${dx}px, ${dy}px, 0) scale(${spec.scale})` },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          ],
      { duration: reduced ? 160 : 260, easing: EASE_ENTER }
    );
    if (sheetAnim) animations.push(sheetAnim);
  }

  if (animations.length === 0) {
    cleanup();
    return;
  }
  trackEnter(animations, cleanup);
}

function runMenuChange(update, backwards) {
  const reduced = prefersReducedMotion();

  if (backwards) {
    const menuEl = document.querySelector('[role="menu"]');
    if (!menuEl) {
      commitManaged(update);
      return;
    }
    const triggerEl = menuEl.parentElement?.querySelector('[aria-haspopup="menu"]');
    const origin = computeAnchoredOriginX(readRect(triggerEl), readRect(menuEl), 'top right');
    const saved = saveStyles(menuEl, ['transformOrigin', 'pointerEvents']);
    menuEl.style.transformOrigin = origin;
    menuEl.style.pointerEvents = 'none';

    let committed = false;
    const cleanup = () => restoreStyles(menuEl, saved);
    const commitOnce = () => {
      if (committed) return;
      committed = true;
      commitManaged(update);
    };

    const anim = menuEl.animate(
      reduced
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
            { opacity: 0, transform: 'translate3d(0, -8px, 0) scale(0.84)' },
          ],
      { duration: reduced ? 100 : 145, easing: EASE_EXIT, fill: 'forwards' }
    );
    if (!anim) {
      cleanup();
      commitOnce();
      return;
    }
    trackExit([anim], { onCleanup: cleanup, commitOnce });
    return;
  }

  commitManaged(update);
  const menuEl = document.querySelector('[role="menu"]');
  if (!menuEl) return;
  const triggerEl = menuEl.parentElement?.querySelector('[aria-haspopup="menu"]');
  const origin = computeAnchoredOriginX(readRect(triggerEl), readRect(menuEl), 'top right');
  const saved = saveStyles(menuEl, ['transformOrigin']);
  menuEl.style.transformOrigin = origin;

  const anim = menuEl.animate(
    reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, transform: 'translate3d(0, -8px, 0) scale(0.84)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        ],
    { duration: reduced ? 140 : 220, easing: EASE_ENTER }
  );
  if (!anim) {
    restoreStyles(menuEl, saved);
    return;
  }
  trackEnter([anim], () => restoreStyles(menuEl, saved));
}

function runAlbumSearchChange(update, backwards) {
  if (!backwards) {
    commitManaged(update);
    return;
  }
  const searchWrap = document.querySelector('.album-search-inline:not([hidden])');
  if (!searchWrap) {
    commitManaged(update);
    return;
  }
  const reduced = prefersReducedMotion();
  const saved = saveStyles(searchWrap, ['pointerEvents']);
  searchWrap.style.pointerEvents = 'none';

  let committed = false;
  const cleanup = () => restoreStyles(searchWrap, saved);
  const commitOnce = () => {
    if (committed) return;
    committed = true;
    commitManaged(update);
  };

  const anim = searchWrap.animate(
    reduced
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ clipPath: 'inset(-5px)' }, { clipPath: 'inset(-5px -5px -5px 100%)' }],
    { duration: reduced ? 100 : 160, easing: EASE_EXIT, fill: 'forwards' }
  );
  if (!anim) {
    cleanup();
    commitOnce();
    return;
  }
  trackExit([anim], { onCleanup: cleanup, commitOnce });
}

function runAlbumFormChange(update, source, pressed) {
  const reduced = prefersReducedMotion();
  const existingForm = document.querySelector('.album-form');

  if (existingForm) {
    const savedOrigin = origins['album-form'];
    delete origins['album-form'];
    const originEl =
      validOrigin(savedOrigin?.element) ?? validOrigin(savedOrigin?.fallback) ?? validOrigin(source);
    const originRect = readRect(originEl) ?? savedOrigin?.rect ?? null;
    const transformOrigin = computeAnchoredOriginX(originRect, readRect(existingForm), 'top right');
    const startH = existingForm.getBoundingClientRect().height || existingForm.offsetHeight;

    const saved = saveStyles(existingForm, [
      'overflow',
      'overflowClipMargin',
      'pointerEvents',
      'transformOrigin',
    ]);
    existingForm.style.overflow = 'clip';
    existingForm.style.overflowClipMargin = '4px';
    existingForm.style.pointerEvents = 'none';
    existingForm.style.transformOrigin = transformOrigin;

    let committed = false;
    const cleanup = () => restoreStyles(existingForm, saved);
    const commitOnce = () => {
      if (committed) return;
      committed = true;
      commitManaged(update);
    };

    const anim = existingForm.animate(
      reduced || startH <= 0
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { height: `${startH}px`, opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
            { height: '0px', opacity: 0, transform: 'translate3d(0, -8px, 0) scale(0.94)' },
          ],
      { duration: reduced ? 110 : 165, easing: EASE_EXIT, fill: 'forwards' }
    );
    if (!anim) {
      cleanup();
      commitOnce();
      return;
    }
    trackExit([anim], { onCleanup: cleanup, commitOnce });
    return;
  }

  const originEl = validOrigin(source) ?? validOrigin(pressed) ?? validOrigin(document.activeElement);
  const originRect = readRect(originEl);
  if (originEl) {
    origins['album-form'] = {
      element: originEl,
      fallback: findMenuTrigger(originEl),
      rect: originRect,
    };
  } else {
    delete origins['album-form'];
  }

  commitManaged(update);
  const nextForm = document.querySelector('.album-form');
  if (!nextForm) return;

  const transformOrigin = computeAnchoredOriginX(originRect, readRect(nextForm), 'top right');
  const targetH = nextForm.getBoundingClientRect().height || nextForm.offsetHeight;
  const saved = saveStyles(nextForm, ['overflow', 'overflowClipMargin', 'transformOrigin']);
  nextForm.style.overflow = 'clip';
  nextForm.style.overflowClipMargin = '4px';
  nextForm.style.transformOrigin = transformOrigin;

  const anim = nextForm.animate(
    reduced || targetH <= 0
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { height: '0px', opacity: 0, transform: 'translate3d(0, -8px, 0) scale(0.94)' },
          { height: `${targetH}px`, opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        ],
    { duration: reduced ? 150 : 250, easing: EASE_ENTER }
  );
  if (!anim) {
    restoreStyles(nextForm, saved);
    return;
  }
  trackEnter([anim], () => restoreStyles(nextForm, saved));
}

function runInfoChange(update) {
  const reduced = prefersReducedMotion();
  const offset = isDesktopViewport() ? '28px, 0, 0' : '0, 20px, 0';
  const existingAside = document.querySelector('[data-print-info]');

  if (existingAside) {
    const saved = saveStyles(existingAside, ['pointerEvents']);
    existingAside.style.pointerEvents = 'none';
    let committed = false;
    const cleanup = () => restoreStyles(existingAside, saved);
    const commitOnce = () => {
      if (committed) return;
      committed = true;
      commitManaged(update);
    };
    const anim = existingAside.animate(
      reduced
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
            { opacity: 0, transform: `translate3d(${offset})` },
          ],
      { duration: reduced ? 110 : 160, easing: EASE_EXIT, fill: 'forwards' }
    );
    if (!anim) {
      cleanup();
      commitOnce();
      return;
    }
    trackExit([anim], { onCleanup: cleanup, commitOnce });
    return;
  }

  commitManaged(update);
  const aside = document.querySelector('[data-print-info]');
  if (!aside) return;
  const anim = aside.animate(
    reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, transform: `translate3d(${offset})` },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        ],
    { duration: reduced ? 150 : 240, easing: EASE_ENTER }
  );
  if (anim) trackEnter([anim]);
}

function runReviewDrawerChange(update, backwards) {
  const reduced = prefersReducedMotion();

  if (backwards) {
    const card = document.querySelector('[data-review-panel-card]');
    if (!card) {
      commitManaged(update);
      return;
    }
    const saved = saveStyles(card, ['transformOrigin', 'pointerEvents']);
    card.style.transformOrigin = 'top center';
    card.style.pointerEvents = 'none';

    let committed = false;
    const cleanup = () => restoreStyles(card, saved);
    const commitAndSettle = () => {
      if (committed) return;
      committed = true;
      commitManaged(update);
      const panels = Array.from(
        document.querySelectorAll(
          '[data-review-sidebar] [data-booth-controls-deck], [data-review-sidebar] [data-review-shots-panel]'
        )
      );
      const settleAnims = panels
        .map((panel) =>
          panel.animate?.(
            reduced
              ? [{ opacity: 0.2 }, { opacity: 1 }]
              : [
                  { opacity: 0.2, translate: '0 -10px' },
                  { opacity: 1, translate: 'none' },
                ],
            { duration: reduced ? 120 : 200, easing: EASE_ENTER }
          )
        )
        .filter(Boolean);
      if (settleAnims.length > 0) {
        trackEnter(settleAnims);
      }
    };

    const anim = card.animate(
      reduced
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
            { opacity: 0, transform: 'translate3d(0, -14px, 0) scale(0.95)' },
          ],
      { duration: reduced ? 110 : 160, easing: EASE_EXIT, fill: 'forwards' }
    );
    if (!anim) {
      cleanup();
      commitAndSettle();
      return;
    }
    const change = {
      finish() {
        anim.cancel();
        cleanup();
        commitAndSettle();
      },
    };
    activeChange = change;
    awaitAnimations([anim], () => {
      if (activeChange !== change) return;
      anim.cancel();
      cleanup();
      activeChange = null;
      commitAndSettle();
    });
    return;
  }

  commitManaged(update);
  const card = document.querySelector('[data-review-panel-card]');
  if (!card) return;
  const saved = saveStyles(card, ['transformOrigin']);
  card.style.transformOrigin = 'top center';
  const anim = card.animate(
    reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, transform: 'translate3d(0, -14px, 0) scale(0.95)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        ],
    { duration: reduced ? 150 : 240, easing: EASE_ENTER }
  );
  if (!anim) {
    restoreStyles(card, saved);
    return;
  }
  trackEnter([anim], () => restoreStyles(card, saved));
}

function getCaptureDrawerStartTransform(drawerEl, originRect) {
  if (isTabletOrUpViewport()) {
    const { dx, dy } = computeOriginVector(originRect, readRect(drawerEl), 220);
    return `translate3d(${dx}px, ${dy}px, 0) scale(0.88)`;
  }
  return drawerEl.dataset.sheetEdge === 'top'
    ? 'translate3d(0, -24px, 0)'
    : 'translate3d(0, 24px, 0)';
}

function runCaptureDrawerChange(update, source, pressed, backwards) {
  const reduced = prefersReducedMotion();

  if (backwards) {
    const drawerEl = document.querySelector('#booth-filters-drawer, #meme-deck-drawer');
    const savedOrigin = origins['capture-drawer'];
    delete origins['capture-drawer'];
    if (!drawerEl) {
      commitManaged(update);
      return;
    }
    const origin = validOrigin(source) ?? validOrigin(savedOrigin?.element) ?? validOrigin(savedOrigin?.fallback);
    const originRect = readRect(origin) ?? savedOrigin?.rect ?? null;
    const backdropEl = document.querySelector('[data-capture-drawer-backdrop]');

    const savedDrawer = saveStyles(drawerEl, ['pointerEvents']);
    const savedBackdrop = backdropEl ? saveStyles(backdropEl, ['pointerEvents']) : null;
    drawerEl.style.pointerEvents = 'none';
    if (backdropEl) backdropEl.style.pointerEvents = 'none';

    let committed = false;
    const cleanup = () => {
      restoreStyles(drawerEl, savedDrawer);
      if (backdropEl) restoreStyles(backdropEl, savedBackdrop);
    };
    const commitOnce = () => {
      if (committed) return;
      committed = true;
      commitManaged(update);
    };

    const startTransform = getCaptureDrawerStartTransform(drawerEl, originRect);
    const animations = [];
    const drawerAnim = drawerEl.animate(
      reduced
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
            { opacity: 0, transform: startTransform },
          ],
      { duration: reduced ? 110 : 160, easing: EASE_EXIT, fill: 'forwards' }
    );
    if (drawerAnim) animations.push(drawerAnim);

    if (backdropEl) {
      const backdropAnim = backdropEl.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: reduced ? 110 : 160, easing: EASE_EXIT, fill: 'forwards' }
      );
      if (backdropAnim) animations.push(backdropAnim);
    }

    if (animations.length === 0) {
      cleanup();
      commitOnce();
      return;
    }
    trackExit(animations, { onCleanup: cleanup, commitOnce });
    return;
  }

  const origin = validOrigin(source) ?? validOrigin(pressed) ?? validOrigin(document.activeElement);
  const originRect = readRect(origin);
  if (origin) {
    origins['capture-drawer'] = {
      element: origin,
      fallback: findMenuTrigger(origin),
      rect: originRect,
    };
  } else {
    delete origins['capture-drawer'];
  }

  commitManaged(update);
  const drawerEl = document.querySelector('#booth-filters-drawer, #meme-deck-drawer');
  const backdropEl = document.querySelector('[data-capture-drawer-backdrop]');
  if (!drawerEl && !backdropEl) return;

  const animations = [];
  if (backdropEl) {
    const backdropAnim = backdropEl.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: reduced ? 150 : 200, easing: EASE_ENTER }
    );
    if (backdropAnim) animations.push(backdropAnim);
  }
  if (drawerEl) {
    const startTransform = getCaptureDrawerStartTransform(drawerEl, originRect);
    const drawerAnim = drawerEl.animate(
      reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: startTransform },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          ],
      { duration: reduced ? 150 : 240, easing: EASE_ENTER }
    );
    if (drawerAnim) animations.push(drawerAnim);
  }
  if (animations.length > 0) {
    trackEnter(animations);
  }
}

function runDisclosureChange(update, backwards, selector) {
  if (!backwards) {
    commitManaged(update);
    return;
  }
  const el = selector ? document.querySelector(selector) : null;
  if (!el) {
    commitManaged(update);
    return;
  }
  const reduced = prefersReducedMotion();
  const startH = el.getBoundingClientRect().height || el.offsetHeight;
  const saved = saveStyles(el, ['overflow', 'overflowClipMargin', 'pointerEvents']);
  el.style.overflow = 'clip';
  el.style.overflowClipMargin = '4px';
  el.style.pointerEvents = 'none';

  let committed = false;
  const cleanup = () => restoreStyles(el, saved);
  const commitOnce = () => {
    if (committed) return;
    committed = true;
    commitManaged(update);
  };

  const anim = el.animate(
    reduced || startH <= 0
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [
          { height: `${startH}px`, opacity: 1 },
          { height: '0px', opacity: 0 },
        ],
    { duration: reduced ? 110 : 160, easing: EASE_EXIT, fill: 'forwards' }
  );
  if (!anim) {
    cleanup();
    commitOnce();
    return;
  }
  trackExit([anim], { onCleanup: cleanup, commitOnce });
}

function resolveDirectionalSpec(kind, backwards) {
  const sign = backwards ? -1 : 1;
  switch (kind) {
    case 'workspace': {
      const target =
        document.querySelector('[data-workspace-stage]') ?? document.querySelector('.bs-main');
      const offset = isDesktopViewport() ? `0 ${sign * 14}px` : `${sign * 16}px 0`;
      return {
        targets: target ? [target] : [],
        from: { opacity: 0, translate: offset },
        reducedFrom: { opacity: 0.35 },
        duration: 240,
      };
    }
    case 'album-page': {
      const target =
        document.querySelector('[data-workspace-stage]') ?? document.querySelector('.bs-main');
      return {
        targets: target ? [target] : [],
        from: { opacity: 0, translate: `${sign * 16}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 240,
      };
    }
    case 'setup': {
      const target = document.querySelector('.bs-setup-body');
      return {
        targets: target ? [target] : [],
        from: { opacity: 0, translate: `${sign * 14}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 230,
      };
    }
    case 'tools': {
      const children = Array.from(document.querySelectorAll('[data-editor-tools] > *'));
      const fallback = document.querySelector('[data-editor-tools]');
      return {
        targets: children.length > 0 ? children : fallback ? [fallback] : [],
        from: { opacity: 0, translate: `${sign * 14}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 220,
      };
    }
    case 'review-tab': {
      const children = Array.from(document.querySelectorAll('[data-review-panel-body] > *'));
      const fallback = document.querySelector('[data-review-panel-body]');
      return {
        targets: children.length > 0 ? children : fallback ? [fallback] : [],
        from: { opacity: 0, translate: `${sign * 14}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 220,
      };
    }
    case 'photo-swap': {
      const image = document.querySelector('[data-print-image]');
      return {
        targets: image ? [image] : [],
        from: { opacity: 0.15, translate: `${sign * 18}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 230,
      };
    }
    default:
      return { targets: [], from: { opacity: 0 }, reducedFrom: { opacity: 0.35 }, duration: 220 };
  }
}

function runDirectionalChange(kind, update, backwards) {
  commitManaged(update);
  if (kind === 'workspace') {
    resetScrollTop();
  }
  const reduced = prefersReducedMotion();
  const spec = resolveDirectionalSpec(kind, backwards);
  const animations = spec.targets
    .map((target) => {
      if (typeof target.animate !== 'function') return null;
      const keyframes = reduced
        ? [spec.reducedFrom, { opacity: 1 }]
        : [spec.from, { opacity: 1, translate: 'none' }];
      return target.animate(keyframes, {
        duration: reduced ? 150 : spec.duration,
        easing: EASE_ENTER,
      });
    })
    .filter(Boolean);

  if (animations.length === 0) return;
  trackEnter(animations);
}

function fadeThroughChange(kind, update) {
  const selector = fallbackTargets[kind];
  const target = () => (selector ? document.querySelector(selector) : null);
  let animation;
  let committed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    commitManaged(update);
    if (kind === 'public-page') {
      resetScrollTop();
    }
  };
  const change = {
    finish() {
      animation?.cancel();
      commit();
    },
  };
  activeChange = change;
  async function play() {
    try {
      animation = target()?.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 110,
        easing: EASE_EXIT,
        fill: 'forwards',
      });
      await animation?.finished;
      if (activeChange !== change) return;
      animation?.cancel();
      commit();
      animation = target()?.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 160,
        easing: EASE_ENTER,
      });
      await animation?.finished;
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      if (activeChange === change) activeChange = null;
    }
  }
  void play();
}

// Unified surface motion engine:
// 1. Never linear (EASE_ENTER on arrivals, EASE_EXIT on departures).
// 2. Short 200-300ms arrivals; faster 145-180ms exits.
// 3. Geometric origin-based FLIP / anchored transform-origin from the clicked control.
// 4. Symmetric reverse exits before unmount (synchronous in jsdom without WAAPI).
// Only public-page route swaps use document.startViewTransition (:root crossfade).
export function changeSurface(kind, update, { source, backwards = false, selector = null } = {}) {
  const root = document.documentElement;
  const pressed = lastPress;
  lastPress = null;
  activeChange?.finish();

  const canAnimate = canUseWaapi();

  if (document.visibilityState === 'hidden') {
    commitManaged(update);
    if (kind === 'workspace' || kind === 'public-page') {
      resetScrollTop();
    }
    return;
  }

  if (kind === 'public-page') {
    if (!document.startViewTransition && !canAnimate) {
      commitManaged(update);
      resetScrollTop();
      return;
    }
    if (!document.startViewTransition) {
      fadeThroughChange(kind, update);
      return;
    }
    const clean = () => {
      delete root.dataset.surfaceChange;
      delete root.dataset.surfaceBack;
    };
    root.dataset.surfaceChange = kind;
    if (backwards) root.dataset.surfaceBack = '';
    let committed = false;
    const commit = () => {
      if (committed) return;
      committed = true;
      commitManaged(update);
      resetScrollTop();
    };
    let transition;
    try {
      transition = document.startViewTransition(commit);
    } catch {
      clean();
      commit();
      return;
    }
    const change = {
      finish() {
        transition.skipTransition();
        commit();
        clean();
      },
    };
    activeChange = change;
    // A superseded transition rejects ready even though its update still runs.
    transition.ready.catch(() => {});
    transition.finished.finally(() => {
      if (activeChange === change) {
        clean();
        activeChange = null;
      }
    });
    return;
  }

  if (!canAnimate) {
    commitManaged(update);
    if (kind === 'workspace') {
      resetScrollTop();
    }
    return;
  }

  if (OVERLAY_SPECS[kind]) {
    runOverlayChange(kind, update, source, pressed);
    return;
  }
  if (kind === 'menu') {
    runMenuChange(update, backwards);
    return;
  }
  if (kind === 'album-search') {
    runAlbumSearchChange(update, backwards);
    return;
  }
  if (kind === 'album-form') {
    runAlbumFormChange(update, source, pressed);
    return;
  }
  if (kind === 'info') {
    runInfoChange(update);
    return;
  }
  if (kind === 'review-drawer') {
    runReviewDrawerChange(update, backwards);
    return;
  }
  if (kind === 'capture-drawer') {
    runCaptureDrawerChange(update, source, pressed, backwards);
    return;
  }
  if (kind === 'disclosure') {
    runDisclosureChange(update, backwards, selector);
    return;
  }
  runDirectionalChange(kind, update, backwards);
}
