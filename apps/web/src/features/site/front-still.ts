import css from './front-page.module.css';
import type { VillageView } from './village-flight.ts';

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

/** Names of 3D that is worked out on the processor, for browsers that do not say so themselves. */
const NO_CHIP = /swiftshader|llvmpipe|basic render/i;

/**
 * Whether the device draws 3D with a graphics chip. Some computers have none, or
 * their browser does not use it, and work it all out on the processor.
 */
function threeD(): 'chip' | 'processor' | 'none' {
  const canvas = document.createElement('canvas');
  const quick = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  const gl = quick ?? canvas.getContext('webgl2');
  if (gl === null) {
    return 'none';
  }
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const name = names === null ? '' : String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL));
  // A browser keeps only so many of these at a time.
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return quick === null || NO_CHIP.test(name) ? 'processor' : 'chip';
}

/**
 * Fetches the village only when the reader comes near the part before it
 * (WEB-13), so it is ready when they get there. A device that draws it fast
 * enough gets it in 3D. A slower one gets the same flight as a film, and
 * `onFilm` is called first. `onFlat` is called when neither arrives or the
 * device has no 3D.
 */
export function loadVillageWhenNear(
  partBefore: Element,
  { scene: canvas, film }: { scene: HTMLCanvasElement; film: HTMLCanvasElement },
  {
    isMoving,
    onView,
    onFilm,
    onFlat,
  }: {
    isMoving: boolean;
    onView: (view: VillageView) => void;
    onFilm: () => void;
    onFlat: () => void;
  },
): () => void {
  const stop = new AbortController();
  const { signal } = stop;
  let view: VillageView | null = null;
  // A browser too old to say when the part comes near is too old for the village too.
  if (!('IntersectionObserver' in window)) {
    onFlat();
    return () => {};
  }

  const makeView = async (): Promise<VillageView | null> => {
    const kind = threeD();
    if (kind === 'none') {
      return null;
    }
    if (kind === 'chip') {
      const { makeVillageScene } = await import('./village-scene.js');
      signal.throwIfAborted();
      const scene = await makeVillageScene(canvas, { signal, isMoving });
      if (scene !== null) {
        return scene;
      }
      signal.throwIfAborted();
    }
    const { makeVillageFilm } = await import('./village-film.ts');
    const made = await makeVillageFilm(film, signal);
    if (!signal.aborted) {
      onFilm();
    }
    return made;
  };

  const listenToDrags = (made: VillageView) => {
    let lastX: number | null = null;
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        lastX = event.clientX;
        canvas.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (lastX !== null) {
          made.turn((lastX - event.clientX) * TURN_PER_PIXEL);
          lastX = event.clientX;
        }
      },
      { signal },
    );
    const release = () => {
      lastX = null;
      made.rest();
    };
    canvas.addEventListener('pointerup', release, { signal });
    canvas.addEventListener('pointercancel', release, { signal });
  };

  const start = async () => {
    let made: VillageView | null = null;
    try {
      made = await makeView();
    } catch {
      // The files did not arrive, or the device gave up on 3D: the flat drawing says the same.
    }
    if (signal.aborted) {
      made?.stop();
      return;
    }
    if (made === null) {
      onFlat();
      return;
    }
    view = made;
    listenToDrags(made);
    onView(made);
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
    view?.stop();
  };
}
