import { flushSync } from 'react-dom';

let activeChange = null;
let managedCommit = false;
let lastPress = null;

const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EASE_EXIT = 'cubic-bezier(0.4, 0, 1, 1)';

const IN_DOM_KINDS = new Set([
  'workspace',
  'album-page',
  'setup',
  'tools',
  'review-drawer',
  'review-tab',
  'photo-swap',
  'info',
  'album-form',
]);

const originTargets = {
  dialog: '[data-motion-dialog]',
  help: '#booth-help-dialog',
  zoom: '#booth-review-zoom-dialog',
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
  dialog: '[data-motion-dialog]',
  help: '#booth-help-dialog',
  zoom: '#booth-review-zoom-dialog',
  print: '[data-print-viewer]',
  studio: '[data-studio-dialog], [data-print-viewer]',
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

function validOrigin(element) {
  return element instanceof Element &&
    element.isConnected &&
    element !== document.body &&
    element !== document.documentElement
    ? element
    : null;
}

function findMenuTrigger(element) {
  const menu = element.closest('[role="menu"]');
  return menu?.parentElement?.querySelector('[aria-haspopup="menu"]') ?? null;
}

function resolveOrigin(kind, source, pressed) {
  const surfaceSelector = originTargets[kind];
  if (!surfaceSelector) return null;
  if (document.querySelector(surfaceSelector)) {
    const saved = origins[kind];
    delete origins[kind];
    return validOrigin(source) ?? validOrigin(saved?.element) ?? validOrigin(saved?.fallback);
  }
  const candidate =
    validOrigin(source) ?? validOrigin(pressed) ?? validOrigin(document.activeElement);
  if (candidate) {
    origins[kind] = { element: candidate, fallback: findMenuTrigger(candidate) };
  } else {
    delete origins[kind];
  }
  return candidate;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function computeSheetOffset(element) {
  if (!(element instanceof Element) || typeof window === 'undefined') {
    return { x: '0px', y: '8px' };
  }
  const rect = element.getBoundingClientRect?.();
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return { x: '0px', y: '8px' };
  }
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  const ex = rect.left + rect.width / 2;
  const ey = rect.top + rect.height / 2;
  const dx = clamp(Math.round((ex - cx) * 0.06), -14, 14);
  const dy = clamp(Math.round((ey - cy) * 0.06), -14, 14);
  return { x: `${dx}px`, y: `${dy}px` };
}

function resetScrollTop() {
  if (typeof window !== 'undefined' && window.scrollY > 0) {
    window.scrollTo?.({ top: 0, behavior: 'instant' });
  }
}

function saveClipStyles(element) {
  return {
    overflow: element.style.overflow,
    overflowClipMargin: element.style.overflowClipMargin,
    pointerEvents: element.style.pointerEvents,
  };
}

function restoreClipStyles(element, saved) {
  element.style.overflow = saved.overflow;
  element.style.overflowClipMargin = saved.overflowClipMargin;
  element.style.pointerEvents = saved.pointerEvents;
}

function runAlbumFormChange(update) {
  const reduced = prefersReducedMotion();
  const existingForm = document.querySelector('.album-form');

  if (existingForm && !reduced) {
    const startH = existingForm.getBoundingClientRect().height || existingForm.offsetHeight;
    if (startH <= 0) {
      commitManaged(update);
      return;
    }
    const saved = saveClipStyles(existingForm);
    existingForm.style.overflow = 'clip';
    existingForm.style.overflowClipMargin = '4px';
    existingForm.style.pointerEvents = 'none';

    let animation = null;
    let committed = false;
    const cleanup = () => {
      restoreClipStyles(existingForm, saved);
    };
    const commitOnce = () => {
      if (committed) return;
      committed = true;
      cleanup();
      commitManaged(update);
    };
    const change = {
      finish() {
        animation?.cancel();
        commitOnce();
      },
    };
    activeChange = change;
    animation = existingForm.animate(
      [
        { height: `${startH}px`, opacity: 1 },
        { height: '0px', opacity: 0 },
      ],
      { duration: 150, easing: EASE_EXIT }
    );
    const finished = animation?.finished;
    if (finished?.then) {
      finished
        .then(() => {
          if (activeChange !== change) return;
          commitOnce();
        })
        .catch(() => {})
        .finally(() => {
          if (activeChange === change) activeChange = null;
        });
    } else {
      commitOnce();
      if (activeChange === change) activeChange = null;
    }
    return;
  }

  commitManaged(update);
  const nextForm = document.querySelector('.album-form');
  if (!nextForm) return;

  if (reduced) {
    const animation = nextForm.animate(
      [{ opacity: 0.25 }, { opacity: 1 }],
      { duration: 90, easing: 'ease-out' }
    );
    if (!animation) return;
    const change = {
      finish() {
        animation.cancel();
      },
    };
    activeChange = change;
    animation.finished
      ?.catch(() => {})
      .finally(() => {
        if (activeChange === change) activeChange = null;
      });
    return;
  }

  const targetH = nextForm.getBoundingClientRect().height || nextForm.offsetHeight;
  if (targetH <= 0) {
    const animation = nextForm.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 180, easing: EASE_OUT }
    );
    if (!animation) return;
    const change = {
      finish() {
        animation.cancel();
      },
    };
    activeChange = change;
    animation.finished
      ?.catch(() => {})
      .finally(() => {
        if (activeChange === change) activeChange = null;
      });
    return;
  }

  const saved = saveClipStyles(nextForm);
  nextForm.style.overflow = 'clip';
  nextForm.style.overflowClipMargin = '4px';
  const animation = nextForm.animate(
    [
      { height: '0px', opacity: 0 },
      { height: `${targetH}px`, opacity: 1 },
    ],
    { duration: 200, easing: EASE_OUT }
  );
  if (!animation) {
    restoreClipStyles(nextForm, saved);
    return;
  }
  const restore = () => {
    restoreClipStyles(nextForm, saved);
  };
  const change = {
    finish() {
      animation.cancel();
      restore();
    },
  };
  activeChange = change;
  animation.finished
    ?.catch(() => {})
    .finally(() => {
      restore();
      if (activeChange === change) activeChange = null;
    });
}

function resolveInDomSpec(kind, backwards) {
  const sign = backwards ? -1 : 1;
  switch (kind) {
    case 'workspace': {
      const target =
        document.querySelector('[data-workspace-stage]') ?? document.querySelector('.bs-main');
      const offset = isDesktopViewport() ? `0 ${sign * 10}px` : `${sign * 12}px 0`;
      return {
        targets: target ? [target] : [],
        from: { opacity: 0, translate: offset },
        reducedFrom: { opacity: 0.35 },
        duration: 180,
      };
    }
    case 'album-page': {
      const target =
        document.querySelector('[data-workspace-stage]') ?? document.querySelector('.bs-main');
      return {
        targets: target ? [target] : [],
        from: { opacity: 0, translate: `${sign * 12}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 180,
      };
    }
    case 'setup': {
      const target = document.querySelector('.bs-setup-body');
      return {
        targets: target ? [target] : [],
        from: { opacity: 0, translate: `${sign * 10}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 165,
      };
    }
    case 'tools': {
      const children = Array.from(document.querySelectorAll('[data-editor-tools] > *'));
      const fallback = document.querySelector('[data-editor-tools]');
      return {
        targets: children.length > 0 ? children : fallback ? [fallback] : [],
        from: { opacity: 0, translate: `${sign * 10}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 155,
      };
    }
    case 'review-tab': {
      const children = Array.from(document.querySelectorAll('[data-review-panel-body] > *'));
      const fallback = document.querySelector('[data-review-panel-body]');
      return {
        targets: children.length > 0 ? children : fallback ? [fallback] : [],
        from: { opacity: 0, translate: `${sign * 10}px 0` },
        reducedFrom: { opacity: 0.35 },
        duration: 155,
      };
    }
    case 'review-drawer': {
      if (!backwards) {
        const card = document.querySelector('[data-review-panel-card]');
        return {
          targets: card ? [card] : [],
          from: { opacity: 0, translate: '0 14px' },
          reducedFrom: { opacity: 0.35 },
          duration: 200,
        };
      }
      const panels = Array.from(
        document.querySelectorAll(
          '[data-review-sidebar] [data-booth-controls-deck], [data-review-sidebar] [data-review-shots-panel]'
        )
      );
      return {
        targets: panels,
        from: { opacity: 0.2, translate: '0 -10px' },
        reducedFrom: { opacity: 0.35 },
        duration: 180,
      };
    }
    case 'photo-swap': {
      const image = document.querySelector('[data-print-image]');
      return {
        targets: image ? [image] : [],
        from: { opacity: 0.2, translate: `${sign * 12}px 0` },
        reducedFrom: { opacity: 0.4 },
        duration: 165,
      };
    }
    case 'info': {
      const aside = document.querySelector('[data-print-info]');
      return {
        targets: aside ? [aside] : [],
        from: { opacity: 0, translate: isDesktopViewport() ? '14px 0' : '0 10px' },
        reducedFrom: { opacity: 0.35 },
        duration: 180,
      };
    }
    default:
      return { targets: [], from: { opacity: 0 }, reducedFrom: { opacity: 0.35 }, duration: 160 };
  }
}

function runInDomChange(kind, update, backwards) {
  if (kind === 'album-form') {
    runAlbumFormChange(update);
    return;
  }

  commitManaged(update);
  if (kind === 'workspace') {
    resetScrollTop();
  }

  const reduced = prefersReducedMotion();
  const spec = resolveInDomSpec(kind, backwards);
  const animations = spec.targets
    .map((target) => {
      if (typeof target.animate !== 'function') return null;
      const keyframes = reduced
        ? [spec.reducedFrom, { opacity: 1 }]
        : [spec.from, { opacity: 1, translate: 'none' }];
      return target.animate(keyframes, {
        duration: reduced ? 90 : spec.duration,
        easing: reduced ? 'ease-out' : EASE_OUT,
      });
    })
    .filter(Boolean);

  if (animations.length === 0) return;

  const change = {
    finish() {
      for (const anim of animations) {
        anim.cancel();
      }
    },
  };
  activeChange = change;
  Promise.allSettled(animations.map((anim) => anim.finished).filter(Boolean)).finally(() => {
    if (activeChange === change) activeChange = null;
  });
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
      animation = target()?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 70, fill: 'both' });
      await animation?.finished;
      if (activeChange !== change) return;
      animation?.cancel();
      commit();
      animation = target()?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100 });
      await animation?.finished;
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      if (activeChange === change) activeChange = null;
    }
  }
  void play();
}

// In-flow workspace, setup, editor, and review changes animate inside their real
// clipped containers via WAAPI. Only viewport-locked overlays and public routes
// use View Transitions so nothing escapes above persistent chrome.
export function changeSurface(kind, update, { source, backwards = false } = {}) {
  const root = document.documentElement;
  const pressed = lastPress;
  lastPress = null;
  activeChange?.finish();

  const canAnimate = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
  if (document.visibilityState === 'hidden' || (!document.startViewTransition && !canAnimate)) {
    commitManaged(update);
    if (kind === 'workspace' || kind === 'public-page') {
      resetScrollTop();
    }
    return;
  }

  if (IN_DOM_KINDS.has(kind)) {
    if (!canAnimate) {
      commitManaged(update);
      if (kind === 'workspace') {
        resetScrollTop();
      }
      return;
    }
    runInDomChange(kind, update, backwards);
    return;
  }

  if (!document.startViewTransition) {
    fadeThroughChange(kind, update);
    return;
  }

  const origin = resolveOrigin(kind, source, pressed);
  const offsetSource = origin ?? (kind === 'print' ? validOrigin(source) : null);
  const sheetOffset = computeSheetOffset(offsetSource);

  const clean = () => {
    delete root.dataset.surfaceChange;
    delete root.dataset.surfaceBack;
    root.style.removeProperty('--sheet-from-x');
    root.style.removeProperty('--sheet-from-y');
    origin?.removeAttribute('data-surface-origin');
  };

  root.dataset.surfaceChange = kind;
  if (backwards) root.dataset.surfaceBack = '';
  root.style.setProperty('--sheet-from-x', sheetOffset.x);
  root.style.setProperty('--sheet-from-y', sheetOffset.y);
  origin?.setAttribute('data-surface-origin', '');

  let committed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    commitManaged(update);
    if (kind === 'public-page') {
      resetScrollTop();
    }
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
}
