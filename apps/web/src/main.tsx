import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import '@fontsource/archivo/400.css';
import '@fontsource/archivo/500.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import '@fontsource/archivo/800.css';
import '@fontsource/dm-mono/300.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
// The design tokens have one home, in docs/design. Do not copy them here.
import '../../../docs/design/tokens/paper-pass.css';
// The public pages have a few values of their own. The app does not use them.
import '../../../docs/design/tokens/evening.css';
import './base.css';
import { NewVersion } from './components/new-version.tsx';
import { followTaps } from './lib/follow-taps.ts';
import { watchForOffer } from './lib/home-screen.ts';
import { createQueryClient } from './lib/query-client.ts';
import { routes } from './routes.tsx';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('index.html has no #root element.');
}

const router = createBrowserRouter(routes);
watchForOffer();
followTaps((address) => void router.navigate(address));

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
    {/* Outside the pages, so it shows on one that failed to draw too. */}
    <NewVersion />
  </StrictMode>,
);
