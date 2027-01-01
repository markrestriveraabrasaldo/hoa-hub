import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  type PrecacheEntry,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { fieldOf, openNews, showNews } from './lib/phone-news.ts';

/**
 * Runs beside the app, also while the app is closed. It stores the app's own
 * files only. It never answers for /api and never stores an API response
 * (WEB-12). `vite-plugin-pwa` builds it and fills in the list of files.
 */
declare const self: ServiceWorkerGlobalScope & {
  readonly __WB_MANIFEST: (PrecacheEntry | string)[];
};

// oxlint-disable-next-line no-underscore-dangle -- the plugin looks for this name
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
// Every page of the app is the same file, so that it opens without a connection.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/^\/api\//] }),
);

self.addEventListener('message', ({ data }: ExtendableMessageEvent) => {
  // The words of `new-version.tsx`, when someone presses Update.
  if (fieldOf(data, 'type') === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});
self.addEventListener('push', (event) => {
  event.waitUntil(showNews(self.registration, event.data?.text()));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openNews(self.clients, event.notification.data, self.location.origin));
});
