import { useEffect } from 'react';

/** Sooner than this the gate has hardly been seen, so it only fades. */
const QUICK_MS = 600;
/** A little more than the gate takes to open, in `index.html`. */
const OPENED_MS = 1200;

/** Opens the gate that `index.html` shows while the app loads. Does nothing once it is open. */
function openApp(): void {
  const opening = document.getElementById('opening');
  if (opening === null || opening.className !== '') {
    return;
  }
  opening.className = performance.now() < QUICK_MS ? 'quick' : 'open';
  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (isStill) {
    opening.remove();
  } else {
    setTimeout(() => {
      opening.remove();
    }, OPENED_MS);
  }
}

/** For what is first drawn when there is something to see: a page, or what went wrong. */
export function useOpenApp(isReady = true): void {
  useEffect(() => {
    if (isReady) {
      openApp();
    }
  }, [isReady]);
}
