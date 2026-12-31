import { createContext, useContext } from 'react';

/** The parts of the home page that the menu and the footer lead to. */
export type FrontPart = 'who' | 'dues' | 'visitors' | 'map' | 'officers' | 'join';

/** How the page moves to one of its parts. The motion code scrolls smoothly, and without it the browser jumps. */
export interface FrontNav {
  go(part: FrontPart): void;
  toTop(): void;
  /** The list of the menu is about to show: the motion code opens it from its top edge. */
  reveal(list: HTMLElement): void;
}

export const JUMP: FrontNav = {
  go: (part) => document.querySelector(`[data-part="${part}"]`)?.scrollIntoView(),
  toTop: () => {
    window.scrollTo(0, 0);
  },
  reveal: () => {},
};

export const FrontNavContext = createContext<FrontNav>(JUMP);

export function useFrontNav(): FrontNav {
  return useContext(FrontNavContext);
}
