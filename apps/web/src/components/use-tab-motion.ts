import { type CSSProperties, useState } from 'react';

// Lets `style` hand a stylesheet a value that is only known at run time (UI-10).
declare module 'react' {
  interface CSSProperties {
    readonly [name: `--${string}`]: string | number;
  }
}

/**
 * Where the block under the bottom tabs is, and from which side the page comes
 * in: from the left when its tab is to the left of the last one.
 */
export function useTabMotion({
  pathname,
  pageTab,
  litTab,
  count,
}: {
  readonly pathname: string;
  /** The place of the tab of this page, from 0. -1 when it has none. */
  readonly pageTab: number;
  /** The place of the tab that is lit, which is More while it is open. */
  readonly litTab: number;
  readonly count: number;
}): CSSProperties {
  const [last, setLast] = useState({ pathname, pageTab, from: 1 });
  let { from } = last;
  if (last.pathname !== pathname) {
    from = pageTab < last.pageTab ? -1 : 1;
    setLast({ pathname, pageTab, from });
  }
  // Numbers for the stylesheet, which decides what they do.
  return {
    '--tab-count': count,
    '--tab-lit': litTab,
    '--enter-from': from,
  };
}
