import { useEffect, useState } from 'react';
import { type ApiStatus, fetchApiStatus } from '../lib/api-client.ts';

export type ApiStatusState = 'checking' | ApiStatus;

/**
 * Checks the backend once when the screen opens.
 *
 * This is a hand-written Effect only because the setup page is the single
 * caller. Feature screens load server data through the data layer in WEB-3,
 * once that library is picked.
 */
export function useApiStatus(): ApiStatusState {
  const [state, setState] = useState<ApiStatusState>('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetchApiStatus(controller.signal).then(setState, () => {
      // The check was cancelled because the screen closed. Nothing to show.
    });
    return () => {
      controller.abort();
    };
  }, []);

  return state;
}
