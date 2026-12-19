import { flushSync } from 'react-dom';

let activeChange;
let lastPress = null;

const originTargets = {
  dialog: '[data-motion-dialog]',
  help: '#booth-help-dialog',
  'album-form': '.album-form',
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
  workspace: '.bs-main',
  'album-page': '.bs-main',
  'public-page': '#root > :first-child',
  setup: '.bs-setup-body',
  tools: '[data-editor-tools]',
  print: '[data-print-viewer]',
  'photo-swap': '[data-print-image]',
  help: '#booth-help-dialog',
  info: '[data-print-info]',
  'album-form': '.album-form',
  dialog: '[data-motion-dialog]',
  studio: '[data-studio-dialog], [data-print-viewer]',
  zoom: '#booth-review-zoom-dialog',
  'review-drawer': '[data-review-sidebar]',
  'review-tab': '[data-review-panel-body]',
};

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

function fadeThroughChange(kind, update) {
  const target = () => document.querySelector(fallbackTargets[kind]);
  let animation;
  let committed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    flushSync(update);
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

// Name only the changing surfaces. Everything else, including the camera and
// document chrome, stays live beneath the browser's temporary snapshots.
export function changeSurface(kind, update, { source, backwards = false } = {}) {
  const root = document.documentElement;
  const pressed = lastPress;
  lastPress = null;
  activeChange?.finish();
  if (document.visibilityState === 'hidden' || !document.startViewTransition && !Element.prototype.animate) {
    update();
    return;
  }
  if (!document.startViewTransition) {
    fadeThroughChange(kind, update);
    return;
  }
  const printSource = kind === 'print' ? source : null;
  const origin = resolveOrigin(kind, source, pressed);
  const clean = () => {
    delete root.dataset.surfaceChange;
    delete root.dataset.surfaceBack;
    printSource?.removeAttribute('data-print-origin');
    origin?.removeAttribute('data-surface-origin');
  };
  root.dataset.surfaceChange = kind;
  if (backwards) root.dataset.surfaceBack = '';
  printSource?.setAttribute('data-print-origin', '');
  origin?.setAttribute('data-surface-origin', '');
  let committed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    flushSync(update);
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
