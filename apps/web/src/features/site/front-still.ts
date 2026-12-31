import css from './front-page.module.css';
import type { VillageScene } from './village-scene.js';

/** The class of the page's styles as a selector, such as `.hero`. */
export const cls = (name: string): string => `.${css[name] ?? name}`;

const has = (part: Element, name: string) => part.classList.contains(css[name] ?? name);

/** Under the floating name, in pixels from the top of the window. */
const PROBE = 34;
/** After this long without scrolling, there is nothing new to work out. */
const IDLE_MS = 1200;

/**
 * Keeps the floating name and menu readable: white over a dark part, dark over
 * a light one. It looks at which part is under them while the page moves.
 */
export function watchTone(root: HTMLElement): () => void {
  const parts = [...root.querySelectorAll(`section, footer, ${cls('band')}, ${cls('veil')}`)];
  const officers = root.querySelector(cls('officers'));
  let wasLight: boolean | null = null;
  let lastY = -1;
  let movedAt = 0;
  let frame = 0;

  const isLightUnderName = (): boolean => {
    let isLight = false;
    for (const part of parts) {
      const box = part.getBoundingClientRect();
      if (box.bottom <= PROBE) {
        continue;
      }
      if (has(part, 'veil')) {
        // A veil is a cover that rises over the part before it: it counts once it is well under the name.
        if (box.top + window.innerHeight * 0.3 <= PROBE) {
          isLight = !has(part, 'veilDark');
        }
      } else if (box.top <= PROBE) {
        isLight = has(part, 'band') ? PROBE < box.top + box.height * 0.45 : has(part, 'light');
      }
    }
    // The photo of the officers' part fills the screen for a while.
    return officers !== null && has(officers, 'onPhoto') ? false : isLight;
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (window.scrollY !== lastY) {
      lastY = window.scrollY;
      movedAt = now;
    }
    if (now - movedAt > IDLE_MS && wasLight !== null) {
      return;
    }
    const isLight = isLightUnderName();
    if (isLight !== wasLight) {
      wasLight = isLight;
      root.classList.toggle(css.onLight ?? 'onLight', isLight);
    }
  };
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
  };
}

/** How much a drag of one pixel turns the view. */
const TURN_PER_PIXEL = 0.004;

/**
 * Fetches and builds the 3D village only when the reader comes near the part
 * before it (WEB-13), so it is ready when they get there. `onFlat` is called
 * instead when the file does not load or the device cannot draw 3D.
 */
export function loadVillageWhenNear(
  partBefore: Element,
  canvas: HTMLCanvasElement,
  { onScene, onFlat }: { onScene: (scene: VillageScene) => void; onFlat: () => void },
): () => void {
  const stop = new AbortController();
  let scene: VillageScene | null = null;
  // A browser too old to say when the part comes near is too old for the 3D village too.
  if (!('IntersectionObserver' in window)) {
    onFlat();
    return () => {};
  }

  const start = async () => {
    let made: VillageScene;
    try {
      const { makeVillageScene } = await import('./village-scene.js');
      if (stop.signal.aborted) {
        return;
      }
      made = await makeVillageScene(canvas, { signal: stop.signal });
    } catch {
      // The file did not arrive or the device has no WebGL: the flat drawing says the same.
      if (!stop.signal.aborted) {
        onFlat();
      }
      return;
    }
    if (stop.signal.aborted) {
      made.stop();
      return;
    }
    scene = made;
    let lastX: number | null = null;
    const listen = { signal: stop.signal };
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        lastX = event.clientX;
        canvas.setPointerCapture(event.pointerId);
      },
      listen,
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (lastX !== null) {
          made.turn((lastX - event.clientX) * TURN_PER_PIXEL);
          lastX = event.clientX;
        }
      },
      listen,
    );
    const release = () => {
      lastX = null;
      made.rest();
    };
    canvas.addEventListener('pointerup', release, listen);
    canvas.addEventListener('pointercancel', release, listen);
    onScene(made);
  };

  const near = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        near.disconnect();
        void start();
      }
    },
    { rootMargin: '100% 0px' },
  );
  near.observe(partBefore);

  return () => {
    stop.abort();
    near.disconnect();
    scene?.stop();
  };
}
