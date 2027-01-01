import { createContext, type ReactNode } from 'react';

/** What stands at the end of the top bar of a main page: the initials of who is signed in. Nothing where a bar over the page has them. */
export const PagePerson = createContext<ReactNode>(null);
