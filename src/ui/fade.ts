/**
 * Dungeon Starter 3D - screen fade for room and floor changes.
 *
 * Every room of a floor lives in the same world area and is rebuilt on the fly,
 * so leaving a room is a hard cut. This thin black layer hides that cut: fade
 * to black, swap the room, fade back in.
 */

export interface Fade {
  /** Fades the screen to black and resolves when it is fully dark. */
  toBlack(durationMs: number): Promise<void>;
  /** Fades the black layer away again. */
  fromBlack(durationMs: number): Promise<void>;
  /** True while the layer is (almost) opaque. */
  readonly dark: boolean;
}

const DEFAULT_DURATION = 240;

/** Creates the fade layer and attaches it to the app root. */
export function createFade(): Fade {
  const layer = document.createElement('div');
  layer.className = 'fade';
  layer.setAttribute('aria-hidden', 'true');
  (document.getElementById('app') ?? document.body).append(layer);

  let dark = false;

  const wait = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      window.setTimeout(resolve, Math.max(0, ms));
    });

  const run = async (opacity: number, durationMs: number): Promise<void> => {
    const duration = Math.max(0, durationMs);
    layer.style.transitionDuration = `${duration}ms`;
    layer.style.opacity = String(opacity);
    await wait(duration);
  };

  return {
    async toBlack(durationMs = DEFAULT_DURATION) {
      dark = true;
      await run(1, durationMs);
    },
    async fromBlack(durationMs = DEFAULT_DURATION) {
      await run(0, durationMs);
      dark = false;
    },
    get dark() {
      return dark;
    },
  };
}
