import { createContext, type ReactNode } from 'react';

/** What the app shows above whatever page is open, such as a question for the person. Inside the page, under its title. */
export const PageTop = createContext<ReactNode>(null);
