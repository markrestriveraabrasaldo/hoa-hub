import { useEffect, useState } from 'react';
import { Button } from './button.tsx';
import styles from './new-version.module.css';
import { Note } from './slip.tsx';

/**
 * Says that a new version of the app is ready. The browser keeps the old one
 * until every tab of the app is closed, and a refresh does not change that, so
 * the person has to be told. They choose when, because a form that is being
 * filled in would be lost.
 */
export function NewVersion() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  useEffect(
    () =>
      watchForNewVersion((worker) => {
        setWaiting(worker);
        // An even newer version takes the place of one that was about to start.
        setIsUpdating(false);
      }),
    [],
  );

  if (waiting === null) {
    return null;
  }
  return (
    <aside className={styles.place} aria-label="New version">
      <Note>
        <output>A new version of HOA Hub is ready. Finish what you are typing, then update.</output>
      </Note>
      <div className={styles.buttons}>
        <Button
          busy={isUpdating}
          onPress={() => {
            setIsUpdating(true);
            navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
            // The service worker that vite-plugin-pwa makes waits for these words.
            // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a service worker, not a window
            waiting.postMessage({ type: 'SKIP_WAITING' });
          }}
        >
          Update
        </Button>
        <Button
          kind="secondary"
          onPress={() => {
            setWaiting(null);
          }}
        >
          Later
        </Button>
      </div>
    </aside>
  );
}

function reload(): void {
  window.location.reload();
}

/** Calls `onReady` with each new version that has loaded and waits. Gives back how to stop. */
function watchForNewVersion(onReady: (worker: ServiceWorker) => void): () => void {
  if (!('serviceWorker' in navigator)) {
    return () => undefined;
  }
  const stop = new AbortController();
  const { signal } = stop;

  const watch = async (): Promise<void> => {
    const registration = await navigator.serviceWorker.ready;
    if (signal.aborted) {
      return;
    }
    if (registration.waiting !== null) {
      onReady(registration.waiting);
    }
    const follow = (): void => {
      const worker = registration.installing;
      worker?.addEventListener(
        'statechange',
        () => {
          // It goes straight past `waiting` when no older version is in the way.
          if (registration.waiting === worker) {
            onReady(worker);
          }
        },
        { signal },
      );
    };
    follow();
    registration.addEventListener('updatefound', follow, { signal });
    // The browser looks for a new version when a page loads. A tab can stay open
    // for days, so look again each time someone comes back to it.
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState === 'visible') {
          // Without a connection there is nothing to find. The next time will do.
          registration.update().catch(() => undefined);
        }
      },
      { signal },
    );
  };
  void watch();
  return () => {
    stop.abort();
  };
}
