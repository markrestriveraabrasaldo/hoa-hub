import { useEffect, useEffectEvent } from 'react';

/** What an emailed link did in the tab it opened, or that another HOA was opened. Never who it was for. */
type News = 'password-changed' | 'email-verified' | 'hoa-changed';

const CHANNEL = 'hoa-hub';

/** Tells this browser's other tabs of the app, such as the one that asked for the link. */
export function tellOtherTabs(news: News): void {
  const channel = new BroadcastChannel(CHANNEL);
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- only this app's own address can hear a BroadcastChannel
  channel.postMessage(news);
  channel.close();
}

/** Runs `onNews` when another tab tells it. A link opened on another device is not heard. */
export function useNewsFromOtherTabs(news: News, onNews: () => void): void {
  const hear = useEffectEvent(onNews);
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.addEventListener('message', ({ data }) => {
      if (data === news) {
        hear();
      }
    });
    return () => {
      channel.close();
    };
  }, [news]);
}
