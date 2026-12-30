import { useCallback, useRef, useState } from 'react';

/** What a page has open in its drawer. Closing puts the keyboard back on what opened it. */
export interface Opened<T> {
  readonly item: T | null;
  readonly show: (item: T, opener: HTMLButtonElement) => void;
  readonly close: () => void;
}

export function useOpened<T>(): Opened<T> {
  const [item, setItem] = useState<T | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const show = useCallback((next: T, button: HTMLButtonElement) => {
    opener.current = button;
    setItem(next);
  }, []);
  const close = useCallback(() => {
    setItem(null);
    opener.current?.focus();
  }, []);
  return { item, show, close };
}
