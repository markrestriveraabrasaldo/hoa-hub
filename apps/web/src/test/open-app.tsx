import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { StrictMode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { HOA_FEATURES } from '../lib/hoa-features.ts';
import { setPageHoa } from '../lib/page-hoa.ts';
import { createQueryClient } from '../lib/query-client.ts';
import { routes } from '../routes.tsx';

/** Opens the whole app at an address, as a browser would. */
export function openApp(address: string) {
  // As in a tab that was just opened.
  setPageHoa(null);
  const router = createMemoryRouter(routes, { initialEntries: [address] });
  const { unmount } = render(
    <StrictMode>
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
  return {
    // Tests that set the clock let it run on as someone types.
    user: userEvent.setup({ advanceTimers: advanceSetClock }),
    address: () => router.state.location.pathname,
    query: () => router.state.location.search,
    goTo: async (path: string) => {
      await act(async () => {
        await router.navigate(path);
      });
    },
    /** Closes the app, as when someone closes the tab. */
    close: unmount,
  };
}

function advanceSetClock(milliseconds: number): void {
  if (vi.isFakeTimers()) {
    vi.advanceTimersByTime(milliseconds);
  }
}

type Reply = () => Response | Promise<Response>;

/** An answer with no body, as most of the auth routes give. */
export const done: Reply = () => new Response(null, { status: 204 });

export function refused(status: number, code: string, message: string, fields?: object[]): Reply {
  return () => Response.json({ code, message, fields }, { status });
}

export const notSignedIn = refused(401, 'not_signed_in', 'Sign in to continue.');
/** An answer with a body. */
export function answer(body: object): Reply {
  return () => Response.json(body);
}

const ALL_FEATURES: readonly string[] = HOA_FEATURES;

/** Somebody of Greenfield Village, where everything is on unless it says otherwise. */
export function signedInWithRole(role: string, features = ALL_FEATURES): Reply {
  return answer({
    isProductOwner: false,
    membership: { hoaId: 1, hoaName: 'Greenfield Village', role, features },
    estate: null,
  });
}

export const signedIn = signedInWithRole('hoa_member');
export const signedInAsGuard = signedInWithRole('security');
export const signedInAsAdmin = signedInWithRole('hoa_admin');
/** The admin or a guard of an estate, who is in no HOA. */
export function signedInToEstate(role: 'estate_admin' | 'security'): Reply {
  return answer({
    isProductOwner: false,
    membership: null,
    estate: { estateName: 'Greenwoods Estate', role },
  });
}

export const signedInAsProductOwner = answer({
  isProductOwner: true,
  membership: null,
  estate: null,
});

/** What `GET auth/account` says about someone who has only ever used a password. */
export const PEDRO_ACCOUNT = {
  name: 'Pedro Cruz',
  email: 'pedro.cruz@hoa-hub.test',
  phone: '09170000000',
  signsInWith: { google: false, password: true },
};

/** A form is given back as an object with its fields. */
function bodyOf(body: BodyInit | null | undefined): unknown {
  if (body instanceof FormData) {
    return Object.fromEntries(body);
  }
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}

/**
 * Answers in the backend's place, by method and path, such as
 * `'POST auth/sign-in'`. Gives back the bodies sent to each, and the HOA that
 * the page said it shows. A request with
 * no answer here fails like a lost connection. Change `replies` to change
 * what comes next.
 */
export function stubBackend(replies: Record<string, Reply>) {
  const sent: Record<string, unknown[]> = {};
  const pageHoas: Record<string, (string | null)[]> = {};
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const path = typeof input === 'string' ? input.replace('/api/', '') : '';
      const key = `${init?.method ?? 'GET'} ${path}`;
      (sent[key] ??= []).push(bodyOf(init?.body));
      (pageHoas[key] ??= []).push(new Headers(init?.headers).get('x-page-hoa'));
      const reply = replies[key];
      if (reply === undefined) {
        throw new TypeError('Failed to fetch');
      }
      return reply();
    }),
  );
  return { sent, pageHoas, replies };
}
