import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-client.ts';

const MAX_RETRIES = 2;

/** How often a page asks again while the backend starts. */
const STARTING_MS = 5000;

/** Where the cache keeps who is signed in. */
export const ME_KEY = ['auth', 'me'] as const;

/** Where the cache keeps how many things wait for an admin. */
export const WAITING_COUNTS_KEY = ['waiting-counts'] as const;

/**
 * The session has ended, an admin has to type their sign-in code first, a
 * Product Owner turned the feature off, or another HOA of the person is open now.
 */
const ASK_WHO_AGAIN: readonly string[] = [
  'not_signed_in',
  'sign_in_code_needed',
  'feature_off',
  'other_hoa_open',
];

/** The one cache for data from the backend (WEB-3). It lives in memory only, never on the device. */
export function createQueryClient(): QueryClient {
  // When any request finds one of these, ask again who is signed in. The answer
  // sends the person to the sign-in page, asks for the code, or hides the feature.
  const noticeChange = (error: Error): void => {
    if (error instanceof ApiError && ASK_WHO_AGAIN.includes(error.code)) {
      void client.invalidateQueries({ queryKey: ME_KEY });
    }
  };
  const onMutationError = (error: Error): void => {
    noticeChange(error);
    showProblem();
  };
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.queryKey[1] !== ME_KEY[1]) {
          noticeChange(error);
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: onMutationError,
      // Whatever an admin did, fewer or more things may wait now. Nobody else has these numbers.
      onSettled: () => {
        void client.invalidateQueries({ queryKey: WAITING_COUNTS_KEY });
      },
    }),
    defaultOptions: {
      // By default a request without a connection waits for one and says nothing.
      // Here it goes out and fails, so that the page can say there is no connection.
      mutations: { networkMode: 'always' },
      queries: {
        networkMode: 'always',
        refetchOnReconnect: true,
        // Asking again helps when the connection dropped, not when the backend said no.
        retry: (failures, error) =>
          failures < MAX_RETRIES && error instanceof ApiError && error.code === 'no_connection',
        // The page then opens by itself.
        refetchInterval: ({ state }) =>
          state.data === undefined &&
          state.error instanceof ApiError &&
          state.error.code === 'no_answer'
            ? STARTING_MS
            : false,
      },
    },
  });
  return client;
}

/** A date is a button, which can't have `aria-invalid`. */
const WRONG_FIELD = '[aria-invalid="true"], [data-invalid="true"]';
const PROBLEMS = `${WRONG_FIELD}, [role="alert"]`;

/** How many frames to look for what the page draws about an error, about a third of a second. */
const LOOKS = 20;

/**
 * Brings what went wrong into view. In a long form it is often above the
 * button. The keyboard goes to the first wrong field, and a message about the
 * whole form is only shown. The page draws them after this is called, so it
 * looks until there is one that was not there before.
 */
function showProblem(): void {
  const before = new Set(document.querySelectorAll(PROBLEMS));
  const look = (looksLeft: number): void => {
    const drawn = [...document.querySelectorAll<HTMLElement>(PROBLEMS)].filter(
      (element) => !before.has(element),
    );
    const field = drawn.find((element) => element.matches(WRONG_FIELD));
    if (field !== undefined) {
      // Choices are wrong as a group. The keyboard goes to the first of them.
      const control = field.matches('fieldset') ? field.querySelector('input') : field;
      control?.focus();
    } else if (drawn[0] !== undefined) {
      drawn[0].scrollIntoView({ block: 'nearest' });
    } else if (looksLeft > 0) {
      requestAnimationFrame(() => {
        look(looksLeft - 1);
      });
    }
  };
  look(LOOKS);
}
