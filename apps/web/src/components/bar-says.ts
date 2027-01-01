import { createContext } from 'react';

/** What the bar over the page says already, so that the line above a title does not say it again. */
export const BarSays = createContext<readonly string[]>([]);
