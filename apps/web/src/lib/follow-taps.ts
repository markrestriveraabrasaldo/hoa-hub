import { fieldOf, FROM_NOTIFICATION, OPEN, pathInApp } from './phone-news.ts';

/** Goes to the page of a notification that was tapped while this window is open. */
export function followTaps(goTo: (address: string) => void): void {
  if (!('serviceWorker' in navigator)) {
    return;
  }
  navigator.serviceWorker.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
    if (fieldOf(data, 'type') === OPEN) {
      goTo(pathInApp(fieldOf(data, 'path'), window.location.origin) + FROM_NOTIFICATION);
    }
  });
  // Without this, what was sent while the page was still loading would never come.
  navigator.serviceWorker.startMessages();
}
