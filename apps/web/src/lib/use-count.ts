import { useEffect, useRef, useState } from 'react';

const COUNT_MS = 800;

/** A whole number that counts to its new value when it changes, instead of jumping there. */
export function useCount(value: number): number {
  const shown = useRef(value);
  const [count, setCount] = useState(value);

  useEffect(() => {
    const start = shown.current;
    const show = (next: number) => {
      shown.current = next;
      setCount(next);
    };
    if (start === value) {
      return undefined;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(value);
      return undefined;
    }
    let startedAt: number | undefined;
    const step = (now: number) => {
      startedAt ??= now;
      const left = Math.max(0, 1 - (now - startedAt) / COUNT_MS);
      show(Math.round(value + (start - value) * left ** 4));
      if (left > 0) {
        frame = requestAnimationFrame(step);
      }
    };
    let frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return count;
}
