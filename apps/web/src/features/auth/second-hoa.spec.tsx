import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  answer,
  done,
  notSignedIn,
  openApp,
  PEDRO_ACCOUNT,
  refused,
  signedIn,
  signedInAsGuard,
  signedInAsProductOwner,
  signedInToEstate,
  stubBackend,
} from '../../test/open-app.tsx';
import { pageAfterSignIn } from '../../lib/after-sign-in.ts';
import { pageHoa } from '../../lib/page-hoa.ts';
import { HOA_FEATURES } from '../../lib/hoa-features.ts';

const ME = 'GET auth/me';
const OPEN = 'PUT auth/open-hoa';
const LOTS = 'GET join/abc123/lots?pageSize=6&search=';
const ASK = 'POST join/abc123/request';
const NONE = answer({ items: [], total: 0, sum: 0 });

const GREENFIELD = {
  hoaId: 1,
  hoaName: 'Greenfield Village',
  role: 'hoa_member',
  lotName: 'Lot 9',
  status: 'active',
  newThings: null as number | null,
};
const RIVERSIDE = {
  hoaId: 2,
  hoaName: 'Riverside Homes',
  role: 'hoa_admin',
  lotName: null as string | null,
  status: 'active',
  newThings: 2 as number | null,
};

/** Somebody of several HOAs, the first of which is open. */
function inHoas(
  open: typeof GREENFIELD | typeof RIVERSIDE,
  others: readonly object[],
  features: readonly string[] = HOA_FEATURES,
) {
  return answer({
    isProductOwner: false,
    membership: { hoaId: open.hoaId, hoaName: open.hoaName, role: open.role, features },
    estate: null,
    places: [{ ...open, newThings: null }, ...others].toSorted(
      (a, b) => ('hoaId' in a ? Number(a.hoaId) : 0) - ('hoaId' in b ? Number(b.hoaId) : 0),
    ),
  });
}

const both = inHoas(GREENFIELD, [RIVERSIDE]);
const inRiverside = inHoas(RIVERSIDE, [{ ...GREENFIELD, newThings: 0 }]);

const bar = () => screen.findByRole('button', { name: /Change HOA/ });
const list = () => screen.findByRole('dialog', { name: 'Your HOAs' });

/** The server as it is for someone who is in both, and changes when it is told to. */
function backend(replies: Parameters<typeof stubBackend>[0] = {}) {
  const stub = stubBackend({
    [ME]: both,
    'GET auth/account': answer(PEDRO_ACCOUNT),
    [OPEN]: () => {
      stub.replies[ME] = inRiverside;
      return new Response(null, { status: 204 });
    },
    ...replies,
  });
  return stub;
}

afterEach(() => {
  sessionStorage.clear();
});

const ACCEPT = 'POST invites/accept-signed-in';

async function fillIn(user: ReturnType<typeof openApp>['user']) {
  await user.click(await screen.findByRole('radio', { name: 'Lot 2' }));
  await user.click(screen.getByRole('radio', { name: 'Owner' }));
}

function openInvite(
  accept: string,
  me: ReturnType<typeof answer>,
  replies: Parameters<typeof stubBackend>[0] = {},
) {
  const stub = backend({
    [ME]: me,
    'POST invites/look-up': answer({
      organisation: 'Riverside Homes',
      role: accept === 'needs_own_email' ? 'security' : 'hoa_admin',
      email: PEDRO_ACCOUNT.email,
      accept,
    }),
    ...replies,
  });
  return { ...stub, ...openApp('/invite#token=secret-1') };
}

describe('the bar and the list of HOAs', () => {
  it('One HOA only: nothing to press at its name', async () => {
    backend({ [ME]: inHoas(GREENFIELD, []) });
    openApp('/account');
    expect(await screen.findByRole('button', { name: 'Change your password' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Change HOA/ })).not.toBeInTheDocument();
  });

  it('New things in the other HOA: the bar has the total, and the list says how many in each', async () => {
    backend();
    const { user } = openApp('/account');
    expect(await bar()).toHaveAccessibleName(
      'Greenfield Village, Resident · Lot 9. Change HOA. 2 new in your other HOAs',
    );
    // The initials of the person are in the bar, and not a second time beside the title.
    expect(screen.getAllByRole('link', { name: 'Your account' })).toHaveLength(1);
    await user.click(await bar());
    const sheet = within(await list());
    expect(sheet.getByRole('button', { name: /Riverside Homes/ })).toHaveTextContent(
      '2 new things',
    );
    expect(sheet.getByText('Open')).toBeVisible();
  });

  it('HOA that waits for approval: is in the list, and cannot be pressed', async () => {
    backend({ [ME]: inHoas(GREENFIELD, [{ ...RIVERSIDE, status: 'waiting', newThings: null }]) });
    const { user } = openApp('/account');
    await user.click(await bar());
    const sheet = within(await list());
    expect(sheet.getByText('Waiting')).toBeVisible();
    expect(sheet.getByText('An admin has to approve you first')).toBeVisible();
    expect(sheet.queryByRole('button', { name: /Riverside Homes/ })).not.toBeInTheDocument();
  });

  it('Change: opens the first page of the other HOA with its own menu, and nothing of the first stays', async () => {
    const { sent, pageHoas } = backend({ 'GET bills/own?page=1&pageSize=20': NONE });
    const { user, address } = openApp('/account');
    await user.click(await bar());
    await user.click(within(await list()).getByRole('button', { name: /Riverside Homes/ }));

    expect(await screen.findByText(/You are in Riverside Homes now, as HOA Admin/)).toBeVisible();
    expect(sent[OPEN]).toEqual([{ hoaId: 2 }]);
    await waitFor(() => {
      expect(address()).toBe('/requests');
    });
    expect(screen.queryByRole('dialog', { name: 'Your HOAs' })).not.toBeInTheDocument();
    expect(await bar()).toHaveAccessibleName('Riverside Homes, HOA Admin. Change HOA');
    expect(screen.queryByText('Greenfield Village')).not.toBeInTheDocument();
    // From now on every request says the new one.
    expect(pageHoas['GET waiting-counts']).toContain('2');
    expect(pageHoas['GET waiting-counts']).not.toContain('1');
  });

  it('Different features: a tab is there only in the HOA that has it on', async () => {
    const riverside = { ...RIVERSIDE, role: 'hoa_member', lotName: 'Lot 2' };
    const { replies } = backend();
    replies[OPEN] = () => {
      replies[ME] = inHoas(riverside, [{ ...GREENFIELD, newThings: 0 }], ['dues']);
      return new Response(null, { status: 204 });
    };
    const { user } = openApp('/account');
    await bar();
    expect(screen.getByRole('link', { name: 'Passes' })).toBeInTheDocument();
    await user.click(await bar());
    await user.click(within(await list()).getByRole('button', { name: /Riverside Homes/ }));
    expect(await screen.findByText(/You are in Riverside Homes now, as a resident/)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Passes' })).not.toBeInTheDocument();
  });

  it('No connection: says so, and still shows the HOA it had', async () => {
    const { replies } = backend();
    delete replies[OPEN];
    const { user, address } = openApp('/account');
    await user.click(await bar());
    await user.click(within(await list()).getByRole('button', { name: /Riverside Homes/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You are still in Greenfield Village.',
    );
    expect(address()).toBe('/account');
  });

  it('Form that is filled in: asks first', async () => {
    const { sent } = backend();
    const { user } = openApp('/account');
    await user.click(await screen.findByRole('button', { name: 'Change your password' }));
    await user.type(screen.getByLabelText('Current password'), 'old-pass');
    await user.click(await bar());
    await user.click(within(await list()).getByRole('button', { name: /Riverside Homes/ }));
    expect(sent[OPEN]).toBeUndefined();
    await user.click(await screen.findByRole('button', { name: 'Stay here' }));
    expect(screen.getByLabelText('Current password')).toHaveValue('old-pass');

    await user.click(await bar());
    await user.click(within(await list()).getByRole('button', { name: /Riverside Homes/ }));
    await user.click(await screen.findByRole('button', { name: 'Open Riverside Homes' }));
    await waitFor(() => {
      expect(sent[OPEN]).toEqual([{ hoaId: 2 }]);
    });
  });
});

describe('an HOA that changed somewhere else', () => {
  const PASSWORD = 'POST auth/password/change';
  /** Presses a button in a tab that still shows Greenfield Village. */
  async function pressInOldTab(now: ReturnType<typeof answer>) {
    const { replies } = backend({ 'GET bills/own?page=1&pageSize=20': NONE });
    const app = openApp('/account');
    await app.user.click(await screen.findByRole('button', { name: 'Change your password' }));
    await app.user.type(screen.getByLabelText('Current password'), 'old-password');
    await app.user.type(screen.getByLabelText('New password'), 'a-new-password');
    replies[PASSWORD] = refused(409, 'other_hoa_open', 'Another HOA of yours is open now.');
    replies[ME] = now;
    await app.user.click(screen.getByRole('button', { name: 'Save new password' }));
    return app;
  }

  it('Two tabs: the old tab shows what is open now', async () => {
    await pressInOldTab(inRiverside);
    expect(await screen.findByText(/Riverside Homes is open now/)).toBeVisible();
    expect(await bar()).toHaveAccessibleName(/^Riverside Homes/);
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
  });

  it('Removed from the one that is open: says so and goes on in the other', async () => {
    await pressInOldTab(inHoas(RIVERSIDE, []));
    expect(
      await screen.findByText(/You are no longer in Greenfield Village. This is Riverside Homes/),
    ).toBeVisible();
  });
});

describe('links that name an HOA', () => {
  const POST = 'GET announcements/5';
  const gone = refused(404, 'not_found', 'Not found.');

  it('Notification of the other HOA: changes to it and opens that page', async () => {
    const { sent } = backend({ [POST]: gone });
    const { address, query } = openApp('/announcements/5?hoa=2#from-notification');
    expect(await screen.findByText(/You are in Riverside Homes now/)).toBeVisible();
    expect(sent[OPEN]).toEqual([{ hoaId: 2 }]);
    expect([address(), query()]).toEqual(['/announcements/5', '']);
  });

  it.each([
    ['Link with an HOA they are not in', '?hoa=77'],
    ['the HOA that is open', '?hoa=1'],
    ['something that is no HOA', '?hoa=abc'],
  ])('%s: stays in the open one', async (_, search) => {
    const { sent } = backend({ [POST]: gone });
    const { address } = openApp(`/announcements/5${search}`);
    expect(await bar()).toHaveAccessibleName(/^Greenfield Village/);
    expect(address()).toBe('/announcements/5');
    expect(sent[OPEN]).toBeUndefined();
  });

  it('No connection: says that it did not open, and shows nothing of it', async () => {
    const { replies, sent } = backend({ [POST]: gone });
    delete replies[OPEN];
    openApp('/announcements/5?hoa=2');
    expect(await screen.findByText(/Riverside Homes did not open/)).toBeVisible();
    expect(await bar()).toHaveAccessibleName(/^Greenfield Village/);
    expect(sent[POST]).toBeUndefined();
  });

  it('opens its HOA after signing in', async () => {
    const { replies } = backend({ [ME]: notSignedIn, 'POST auth/sign-in': done, [POST]: gone });
    const { user, address } = openApp('/announcements/5?hoa=2');
    await user.type(await screen.findByLabelText('Email'), 'pedro.cruz@hoa-hub.test');
    await user.type(screen.getByLabelText('Password'), 'a-password');
    replies[ME] = both;
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/You are in Riverside Homes now/)).toBeVisible();
    expect(address()).toBe('/announcements/5');
  });
});

describe('the join link of a second HOA', () => {
  const joinPage = answer({ hoaId: 3, hoaName: 'Maple Court', hasLots: true });
  const lots = answer({ items: [{ id: 7, name: 'Lot 2' }], total: 1 });

  function openJoin(
    me: ReturnType<typeof answer>,
    replies: Parameters<typeof stubBackend>[0] = {},
  ) {
    const stub = backend({ [ME]: me, 'GET join/abc123': joinPage, [LOTS]: lots, ...replies });
    return { ...stub, ...openApp('/join/abc123') };
  }

  it('Asking: needs the lot only, and then waits for the admins there', async () => {
    const { user, replies, sent } = openJoin(both);
    await fillIn(user);
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    replies[ASK] = () => {
      const waiting = { ...RIVERSIDE, hoaId: 3, hoaName: 'Maple Court', status: 'waiting' };
      replies[ME] = inHoas(GREENFIELD, [RIVERSIDE, waiting]);
      return new Response(null, { status: 204 });
    };
    await user.click(screen.getByRole('button', { name: 'Ask to join' }));
    expect(await screen.findByText('Waiting for approval')).toBeVisible();
    expect(sent[ASK]).toEqual([{ lotId: 7, residency: 'owner' }]);
  });

  it('Told what the admins will see', async () => {
    openJoin(both);
    expect(
      await screen.findByText(
        /will see your name, email and mobile number: Pedro Cruz, pedro.cruz@hoa-hub.test, 09170000000/,
      ),
    ).toBeVisible();
  });

  it('asks for the lot and owner or tenant first', async () => {
    const { user, sent } = openJoin(both);
    await user.click(await screen.findByRole('button', { name: 'Ask to join' }));
    expect(screen.getByText('Pick your lot from the list.')).toBeVisible();
    expect(screen.getByText('Choose owner or tenant.')).toBeVisible();
    expect(sent[ASK]).toBeUndefined();
  });

  it('Connection drops while asking: says that it got no answer, and can send again', async () => {
    const { user, sent } = openJoin(both);
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Ask to join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We got no answer');
    await user.click(screen.getByRole('button', { name: 'Ask to join' }));
    await waitFor(() => {
      expect(sent[ASK]).toHaveLength(2);
    });
  });

  it('Sixth HOA: says why it is refused', async () => {
    const reason = 'You can belong to 5 HOAs at most.';
    const { user } = openJoin(both, { [ASK]: refused(409, 'too_many_hoas', reason) });
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Ask to join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(reason);
  });

  it('Already there: says so and offers to open that HOA', async () => {
    openJoin(both, {
      'GET join/abc123': answer({ hoaId: 2, hoaName: 'Riverside Homes', hasLots: true }),
    });
    expect(await screen.findByText('You are in this HOA already')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Riverside Homes' })).toHaveAttribute(
      'href',
      '/?hoa=2',
    );
  });

  it.each([
    ['guard', signedInAsGuard],
    ['Estate Admin', signedInToEstate('estate_admin')],
    ['Product Owner', signedInAsProductOwner],
  ])('Guard asks to join: no form for a %s', async (role, me) => {
    openJoin(role === 'guard' ? inHoas({ ...GREENFIELD, role: 'security', lotName: '' }, []) : me);
    expect(await screen.findByRole('alert')).toHaveTextContent('Use another email');
    expect(screen.queryByRole('button', { name: /Ask to join|Next/ })).not.toBeInTheDocument();
  });

  it('No active place yet: says to wait for the first one', async () => {
    openJoin(
      answer({
        isProductOwner: false,
        membership: null,
        estate: null,
        places: [{ ...GREENFIELD, status: 'waiting' }],
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'once your first one has approved you',
    );
  });

  it('Rejected: someone without any place signs up again', async () => {
    openJoin(answer({ isProductOwner: false, membership: null, estate: null, places: [] }));
    expect(await screen.findByRole('button', { name: 'Next' })).toBeVisible();
    expect(screen.queryByRole('link', { name: /Sign in/ })).not.toBeInTheDocument();
  });

  it('Not signed in: comes back to the join link after signing in', async () => {
    const { user, replies, address } = openJoin(notSignedIn, { 'POST auth/sign-in': done });
    await user.click(await screen.findByRole('link', { name: /Already have an account/ }));
    await user.type(await screen.findByLabelText('Email'), 'pedro.cruz@hoa-hub.test');
    await user.type(screen.getByLabelText('Password'), 'a-password');
    replies[ME] = both;
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('button', { name: 'Ask to join' })).toBeVisible();
    expect(address()).toBe('/join/abc123');
    expect(pageAfterSignIn()).toBeNull();
  });
});

describe('an invite for an email that has an account', () => {
  it('Invite to an existing account: signs in, comes back and accepts, without a new password', async () => {
    const { user, replies, sent, address } = openInvite('sign_in', notSignedIn, {
      'POST auth/sign-in': done,
    });
    await user.click(await screen.findByRole('link', { name: 'Sign in to accept' }));
    // The link is a secret, and is not written down.
    expect(sessionStorage).toHaveLength(0);
    await user.type(await screen.findByLabelText('Email'), PEDRO_ACCOUNT.email);
    await user.type(screen.getByLabelText('Password'), 'a-password');
    replies[ME] = inHoas(GREENFIELD, []);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    replies[ACCEPT] = () => {
      replies[ME] = inRiverside;
      return new Response(null, { status: 204 });
    };
    await user.click(await screen.findByRole('button', { name: 'Accept the invite' }));
    expect(await bar()).toHaveAccessibleName(/^Riverside Homes, HOA Admin/);
    expect(sent[ACCEPT]).toEqual([{ token: 'secret-1' }]);
    await waitFor(() => {
      expect(address()).toBe('/requests');
    });
  });

  it('Another person opens the invite: is told that it is for another email', async () => {
    const { user } = openInvite('sign_in', signedIn, {
      [ACCEPT]: refused(403, 'invite_for_someone_else', 'This invite is for another email.'),
    });
    await user.click(await screen.findByRole('button', { name: 'Accept the invite' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('for another email');
  });

  it('Account invited as a guard: is told that a guard needs an own email', async () => {
    openInvite('needs_own_email', notSignedIn);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A guard needs an email of their own',
    );
    expect(screen.queryByRole('button', { name: /Accept|Create/ })).not.toBeInTheDocument();
  });
});

it('Signing out: says it for the whole account, and forgets which HOA was open', async () => {
  const { replies } = backend({ 'POST auth/sign-out': done });
  const { user, address } = openApp('/account');
  await bar();
  replies[ME] = notSignedIn;
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => {
    expect(address()).toBe('/sign-in');
  });
  expect(pageHoa()).toBeNull();
});
