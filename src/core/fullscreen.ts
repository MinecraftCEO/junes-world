/**
 * Dungeon Starter 3D - automatic fullscreen for landscape phones.
 *
 * Browsers only allow the Fullscreen API after a real user gesture, so this
 * helper remembers the last gesture and enters fullscreen as soon as the device
 * is in landscape. Turning the phone upright leaves fullscreen again.
 *
 * iOS Safari does not support element fullscreen at all: there the helper simply
 * does nothing (the page still fills the screen because of the fixed layout).
 */

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export interface AutoFullscreen {
  /** True while the page owns the whole screen. */
  readonly active: boolean;
  /** Call on every real user gesture (pointer down, key press, touch). */
  noteUserGesture(): void;
  /** Re-checks the current orientation and enters/leaves fullscreen. */
  sync(): void;
  /** Manual toggle for the HUD button. */
  toggle(): void;
}

function fullscreenElement(): Element | null {
  const doc = document as WebkitDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export function isFullscreenSupported(): boolean {
  return typeof document === 'undefined' ? false : Boolean(document.fullscreenEnabled);
}

export function isFullscreenActive(): boolean {
  return fullscreenElement() !== null;
}

/** Landscape detection that also works while the browser bar hides/shows. */
export function isLandscape(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  if (typeof window.matchMedia === 'function') {
    const query = window.matchMedia('(orientation: landscape)');
    if (query.matches || window.innerWidth > window.innerHeight) {
      return true;
    }
    return false;
  }
  return window.innerWidth > window.innerHeight;
}

async function requestFullscreenNow(): Promise<boolean> {
  if (!isFullscreenSupported() || isFullscreenActive()) {
    return isFullscreenActive();
  }
  const element = document.documentElement as WebkitElement;
  try {
    if (element.requestFullscreen) {
      await element.requestFullscreen({ navigationUI: 'hide' });
    } else if (element.webkitRequestFullscreen) {
      await element.webkitRequestFullscreen();
    }
    return isFullscreenActive();
  } catch {
    // NotAllowedError (no gesture yet) or a browser that refuses the call.
    return false;
  }
}

async function exitFullscreenNow(): Promise<void> {
  if (!isFullscreenActive()) {
    return;
  }
  const doc = document as WebkitDocument;
  try {
    if (doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore: the browser keeps its current state.
  }
}

/**
 * Creates the controller. `onChange` fires whenever fullscreen state changes,
 * so the HUD can swap its button icon.
 */
export function createAutoFullscreen(onChange?: (active: boolean) => void): AutoFullscreen {
  let hadGesture = false;
  let lastState = isFullscreenActive();
  let requestingExit = false;
  /** Set when the player leaves fullscreen on purpose (ESC / browser button). */
  let pausedUntil = 0;

  const notify = (): void => {
    const active = isFullscreenActive();
    if (active !== lastState) {
      lastState = active;
      onChange?.(active);
    }
  };

  const sync = (): void => {
    if (!isFullscreenSupported()) {
      return;
    }
    if (!isLandscape()) {
      pausedUntil = 0;
      if (isFullscreenActive()) {
        requestingExit = true;
        void exitFullscreenNow().then(() => {
          requestingExit = false;
          notify();
        });
      }
      return;
    }
    const paused = performance.now() < pausedUntil;
    if (!isFullscreenActive() && hadGesture && !paused) {
      void requestFullscreenNow().then(notify);
    }
  };

  document.addEventListener('fullscreenchange', () => {
    const active = isFullscreenActive();
    if (!active && !requestingExit) {
      // The player closed it by hand: do not force it back for a while.
      pausedUntil = performance.now() + 8000;
    }
    notify();
    // Keep the canvas in sync with the new viewport after the browser bar hides.
    window.dispatchEvent(new Event('resize'));
  });

  const noteUserGesture = (): void => {
    const firstGesture = !hadGesture;
    hadGesture = true;
    if (firstGesture) {
      sync();
    }
  };

  const toggle = (): void => {
    hadGesture = true;
    if (isFullscreenActive()) {
      requestingExit = true;
      void exitFullscreenNow().then(() => {
        requestingExit = false;
        notify();
      });
      pausedUntil = performance.now() + 8000;
      return;
    }
    pausedUntil = 0;
    void requestFullscreenNow().then(notify);
  };

  return {
    get active() {
      return isFullscreenActive();
    },
    noteUserGesture,
    sync,
    toggle,
  };
}
