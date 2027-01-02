import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  notSignedIn,
  openApp,
  refused,
  signedInAsAdmin,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';
import { LIVE_SITE } from '../../test/site-content.ts';

const EMAIL = 'pedro.cruz@hoa-hub.test';
const PLACES = 'GET lots/areas?pageSize=100';
const JOIN = 'GET join/abc123';
const LOTS = 'GET join/abc123/lots?pageSize=6&search=';
const SIGN_UP = 'POST join/abc123/sign-up';
const GOOGLE = 'POST join/abc123/google';
const REQUESTS = 'GET member-requests?page=1&pageSize=50';
const MEMBERS = 'GET members?page=1&pageSize=50&group=residents';
const REMOVED = 'GET members?page=1&pageSize=50&group=removed';
const STAFF = 'GET members?page=1&pageSize=50&group=guards_and_admins';
const SUPPORT = 'GET hoas/1/members?page=1&pageSize=50';
const ME = 'GET auth/me';
const NONE = answer({ items: [], total: 0 });

const hoa = answer({ hoaId: 1, hoaName: 'Greenfield Village', hasLots: true });
const lots = answer({
  items: [
    { id: 1, name: 'Lot 2' },
    { id: 2, name: 'Lot 14' },
  ],
  total: 2,
});
const noMembership = answer({ isProductOwner: false, membership: null, estate: null });
const REQUEST = {
  id: 5,
  name: 'Pedro Cruz',
  email: EMAIL,
  lotName: 'Lot 14',
  residency: 'tenant',
  requestedAt: '2026-12-25T04:00:00.000Z',
  lotMemberCount: 0,
  reminded: false,
  removedBefore: false,
};
const withRequest = (changes: object = {}) =>
  answer({ items: [{ ...REQUEST, ...changes }], total: 1 });
const joinLink = answer({ joinLink: 'https://hoa-hub.test/join/abc123' });

const button = (name: string) => screen.getByRole('button', { name });
const heading = (name: string) => screen.findByRole('heading', { name });

// A day of another year has its year too, so these tests don't go by today.
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-29T04:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the join page', () => {
  it('sends everything in the form, then says to check the email', async () => {
    const { sent } = stubBackend({ [ME]: notSignedIn, [JOIN]: hoa, [LOTS]: lots, [SIGN_UP]: done });
    const { user, address } = openApp('/join/abc123');
    expect(await heading('Join Greenfield Village')).toBeVisible();

    await user.click(await screen.findByRole('radio', { name: 'Lot 14' }));
    await user.click(screen.getByRole('radio', { name: 'Tenant' }));
    await user.click(button('Next'));
    await user.type(screen.getByLabelText('Mobile number (optional)'), '0917 000 0000');
    await user.type(screen.getByLabelText('Full name'), 'Pedro Cruz');
    await user.click(button('Next'));
    await user.type(screen.getByLabelText('Email'), EMAIL);
    await user.type(screen.getByLabelText('Password'), 'made-up-password');
    await user.click(button('Ask to join'));

    expect(await heading('Verify your email')).toBeVisible();
    expect(screen.getByText(new RegExp(EMAIL))).toBeVisible();
    expect(address()).toBe('/verify-email');
    expect(sent[SIGN_UP]).toEqual([
      {
        lotId: 2,
        residency: 'tenant',
        phone: '0917 000 0000',
        name: 'Pedro Cruz',
        email: EMAIL,
        password: 'made-up-password',
      },
    ]);
  });

  it('Before signing in: links to the privacy policy and the terms, which open beside the form', async () => {
    stubBackend({ [ME]: notSignedIn, [JOIN]: hoa, [LOTS]: lots, 'GET site': answer(LIVE_SITE) });
    openApp('/join/abc123');
    expect(await heading('Join Greenfield Village')).toBeVisible();

    const policy = await screen.findByRole('link', { name: 'Privacy policy' });
    expect(policy).toHaveAttribute('href', '/privacy');
    expect(policy).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
  });

  it('stays on the first step until a lot and owner or tenant are picked', async () => {
    const { sent } = stubBackend({ [ME]: notSignedIn, [JOIN]: hoa, [LOTS]: lots });
    const { user } = openApp('/join/abc123');

    await user.click(await screen.findByRole('button', { name: 'Next' }));

    expect(screen.getByText('Choose owner or tenant.')).toBeVisible();
    expect(screen.getByRole('group', { name: 'Your lot' })).toHaveAccessibleDescription(
      'Pick your lot from the list.',
    );
    expect(screen.getByText('Step 1 of 3')).toBeVisible();
    expect(sent).not.toHaveProperty([SIGN_UP]);
  });

  it('goes back to the step with a problem, and keeps what was typed', async () => {
    stubBackend({
      [ME]: notSignedIn,
      [JOIN]: hoa,
      [LOTS]: lots,
      [SIGN_UP]: refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'phone', message: 'Enter a valid phone number.' },
        { field: 'password', message: 'Use at least 10 characters.' },
      ]),
    });
    const { user } = openApp('/join/abc123');
    await user.click(await screen.findByRole('radio', { name: 'Lot 14' }));
    await user.click(screen.getByRole('radio', { name: 'Owner' }));
    await user.click(button('Next'));
    await user.type(screen.getByLabelText('Full name'), 'Pedro Cruz');
    await user.click(button('Next'));
    await user.click(button('Ask to join'));

    expect(await screen.findByText('Enter a valid phone number.')).toBeVisible();
    expect(screen.getByText('Step 2 of 3')).toBeVisible();
    expect(screen.getByLabelText('Full name')).toHaveValue('Pedro Cruz');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(button('Next'));
    expect(screen.getByText('Use at least 10 characters.')).toBeVisible();
  });

  it('keeps the picked lot while searching on, and Enter there does not send the form', async () => {
    const { sent } = stubBackend({
      [ME]: notSignedIn,
      [JOIN]: hoa,
      [LOTS]: lots,
      [`${LOTS}30`]: answer({ items: [{ id: 3, name: 'Lot 30' }], total: 40 }),
    });
    const { user } = openApp('/join/abc123');
    await user.click(await screen.findByRole('radio', { name: 'Lot 2' }));

    await user.type(screen.getByLabelText('Find your lot'), '30{Enter}');

    expect(await screen.findByRole('radio', { name: 'Lot 30' })).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Lot 2' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'Lot 14' })).not.toBeInTheDocument();
    expect(screen.getByText(/Showing 1 of 40 lots/)).toBeVisible();
    expect(sent).not.toHaveProperty([SIGN_UP]);
  });

  it('takes the lot along to Google', async () => {
    const assign = vi.fn<(url: string) => void>();
    vi.stubGlobal('location', { assign });
    const { sent } = stubBackend({
      [ME]: notSignedIn,
      [JOIN]: hoa,
      [LOTS]: lots,
      [GOOGLE]: answer({ url: 'https://accounts.google.com/made-up' }),
    });
    const { user } = openApp('/join/abc123');

    await user.click(await screen.findByRole('radio', { name: 'Lot 14' }));
    await user.click(screen.getByRole('radio', { name: 'Owner' }));
    await user.click(button('Next'));
    await user.click(button('Next'));
    expect(button('Continue with Google').querySelector('svg')).toBeInTheDocument();
    await user.click(button('Continue with Google'));

    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('https://accounts.google.com/made-up');
    });
    expect(sent[GOOGLE]).toEqual([{ lotId: 2, residency: 'owner', phone: '' }]);
  });

  it.each([
    ['has_account', /already has an account/],
    ['too_many_sign_ups', /Try again in an hour/],
    ['unavailable', /Fill in the form instead/],
  ])('explains why Google sent them back: %s', async (word, message) => {
    stubBackend({ [ME]: notSignedIn, [JOIN]: hoa, [LOTS]: lots });

    openApp(`/join/abc123?google=${word}`);

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('says so when the link is not valid', async () => {
    stubBackend({
      [JOIN]: refused(404, 'join_link_not_valid', 'This join link is not valid.'),
    });

    openApp('/join/abc123');

    expect(await screen.findByRole('alert')).toHaveTextContent('This join link is not valid.');
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('offers no form while the HOA has no lots', async () => {
    stubBackend({
      [ME]: notSignedIn,
      [JOIN]: answer({ hoaId: 1, hoaName: 'New HOA', hasLots: false }),
    });

    openApp('/join/abc123');

    expect(await screen.findByRole('alert')).toHaveTextContent('hasn’t set up lots yet');
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });
});

describe('the page of someone with no access yet', () => {
  it.each([
    ['pending', 'Waiting for your HOA to approve you'],
    ['rejected', 'Not approved'],
    ['expired', 'Your request expired'],
  ])('says that the request is %s', async (status, title) => {
    const { sent } = stubBackend({
      'GET auth/me': noMembership,
      'GET member-requests/own': answer({
        request: { ...REQUEST, hoaName: 'Greenfield Village', status },
      }),
    });

    openApp('/');

    expect(await heading(title)).toBeVisible();
    expect(button('Sign out')).toBeVisible();
    // Nothing else is even asked for.
    expect(Object.keys(sent).toSorted()).toEqual([
      'GET auth/me',
      'GET hoa-contact',
      'GET member-requests/own',
    ]);
  });

  it.each(['/requests', '/members', '/lots'])('is all they see at %s', async (page) => {
    stubBackend({
      'GET auth/me': noMembership,
      'GET member-requests/own': answer({
        request: { ...REQUEST, hoaName: 'Greenfield Village', status: 'pending' },
      }),
    });

    const { address } = openApp(page);

    expect(await heading('Waiting for your HOA to approve you')).toBeVisible();
    expect(address()).toBe('/');
  });
});

describe('the join requests page', () => {
  const OPEN = 'Open the request of Pedro Cruz';

  it('shows what an admin needs to decide, and approves', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      'GET join-link': joinLink,
      [REQUESTS]: withRequest({ lotMemberCount: 2, reminded: true }),
      'POST member-requests/5/approve': answer({ emailSent: true }),
    });
    const { user } = openApp('/requests');
    const list = within(await screen.findByRole('list', { name: 'Join requests' }));
    expect(list.getByText(/Lot 14 · Tenant/)).toBeVisible();
    await user.click(button('Open the request of Pedro Cruz'));
    const drawer = within(screen.getByRole('region', { name: 'Pedro Cruz' }));
    expect(drawer.getByText(EMAIL)).toBeVisible();
    expect(drawer.getByText('Lot already has 2 members')).toBeVisible();
    expect(drawer.getByText('Reminder sent')).toBeVisible();

    replies[REQUESTS] = NONE;
    await user.click(button('Approve'));

    expect(await screen.findByRole('status')).toHaveTextContent('Pedro Cruz is approved');
    expect(await screen.findByText(/^Nobody is waiting/)).toBeVisible();
    expect(sent['POST member-requests/5/approve']).toHaveLength(1);
  });

  it('warns when the HOA removed the same person before', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      'GET join-link': joinLink,
      [REQUESTS]: withRequest({ removedBefore: true }),
    });

    const { user } = openApp('/requests');
    await user.click(await screen.findByRole('button', { name: OPEN }));

    expect(screen.getByText('Removed before')).toBeVisible();
  });

  it('asks before it rejects', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      'GET join-link': joinLink,
      [REQUESTS]: withRequest(),
      'POST member-requests/5/reject': answer({ emailSent: false }),
    });
    const { user } = openApp('/requests');

    await user.click(await screen.findByRole('button', { name: OPEN }));
    await user.click(button('Reject'));
    expect(screen.getByRole('group', { name: /Reject Pedro Cruz\?/ })).toHaveFocus();
    await user.click(button('Cancel'));
    expect(sent).not.toHaveProperty(['POST member-requests/5/reject']);

    await user.click(button('Reject'));
    replies[REQUESTS] = NONE;
    await user.click(button('Reject'));

    expect(await screen.findByRole('alert')).toHaveTextContent('could not email them');
    expect(await screen.findByText(/^Nobody is waiting/)).toBeVisible();
  });

  it('says so when another admin was first, and loads the list again', async () => {
    const { replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      'GET join-link': joinLink,
      [REQUESTS]: withRequest(),
      'POST member-requests/5/approve': refused(
        409,
        'request_already_handled',
        'This request was already handled.',
      ),
    });
    const { user } = openApp('/requests');
    await user.click(await screen.findByRole('button', { name: OPEN }));

    replies[REQUESTS] = NONE;
    await user.click(button('Approve'));

    expect(await screen.findByRole('alert')).toHaveTextContent('already handled');
    expect(await screen.findByText(/^Nobody is waiting/)).toBeVisible();
  });

  describe('its join link', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('can be copied, and replaced after a question', async () => {
      const { sent } = stubBackend({
        'GET auth/me': signedInAsAdmin,
        'GET join-link': joinLink,
        [REQUESTS]: NONE,
        'POST join-link/replace': answer({ joinLink: 'https://hoa-hub.test/join/new456' }),
      });
      const { user } = openApp('/requests');

      await user.click(await screen.findByRole('button', { name: 'Join link' }));
      await user.click(await screen.findByRole('button', { name: 'Copy link' }));
      expect(await screen.findByText(/The link is copied/)).toBeVisible();
      await expect(navigator.clipboard.readText()).resolves.toBe(
        'https://hoa-hub.test/join/abc123',
      );

      await user.click(button('Replace link'));
      expect(sent).not.toHaveProperty(['POST join-link/replace']);
      await user.click(button('Replace'));

      expect(await screen.findByText('https://hoa-hub.test/join/new456')).toBeVisible();
      expect(screen.queryByText('https://hoa-hub.test/join/abc123')).not.toBeInTheDocument();
      expect(screen.getByText(/The old one no longer works/)).toBeVisible();
    });
  });

  it('goes to the sign-in page when the session has ended', async () => {
    stubBackend({ 'GET auth/me': notSignedIn });

    openApp('/requests');

    expect(await heading('Welcome home Sign in to your village')).toBeVisible();
  });
});

const PEDRO = {
  id: 9,
  name: 'Pedro Cruz',
  email: EMAIL,
  phone: '09170000000',
  role: 'hoa_member',
  lotName: 'Lot 14',
  residency: 'owner',
  removedAt: null,
  erased: false,
  isBack: false,
  isYou: false,
  area: null,
};
const people = (...items: object[]) => answer({ items, total: items.length });

describe('the members page', () => {
  it('shows how to reach a resident, and changes an owner to a tenant', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [MEMBERS]: people(PEDRO),
      [PLACES]: NONE,
      'PATCH members/9': done,
    });
    const { user } = openApp('/members');
    await user.click(await screen.findByRole('button', { name: 'Open Pedro Cruz' }));
    expect(screen.getByRole('radio', { name: 'Owner' })).toBeChecked();
    expect(screen.getByText(EMAIL)).toBeVisible();
    expect(screen.getByText('09170000000')).toBeVisible();

    replies[MEMBERS] = people({ ...PEDRO, residency: 'tenant' });
    await user.click(screen.getByRole('radio', { name: 'Tenant' }));

    expect(await screen.findByText('Lot 14 · Tenant')).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Tenant' })).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('Pedro Cruz is now marked as tenant.');
    expect(sent['PATCH members/9']).toEqual([{ residency: 'tenant' }]);
  });

  it('says so when there is nobody yet', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [MEMBERS]: NONE,
      [REMOVED]: NONE,
      [PLACES]: NONE,
    });

    const { user } = openApp('/members');

    expect(await screen.findByText('No residents yet.')).toBeVisible();
    await user.click(screen.getByRole('link', { name: 'Removed' }));
    expect(await screen.findByText('Nobody has been removed.')).toBeVisible();
  });

  it('finds people by name or lot, and says so when nobody matches', async () => {
    const ana = { ...PEDRO, id: 10, name: 'Ana Reyes', lotName: 'Lot 2' };
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [MEMBERS]: people(ana, PEDRO),
      [`${MEMBERS}&search=ana`]: people(ana),
      [`${MEMBERS}&search=anabel`]: NONE,
      [REMOVED]: NONE,
      [PLACES]: NONE,
    });
    const { user } = openApp('/members');
    expect(await screen.findByText('Pedro Cruz')).toBeVisible();

    await user.type(screen.getByLabelText('Find a person'), 'ana');
    await waitFor(() => {
      expect(screen.queryByText('Pedro Cruz')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Ana Reyes')).toBeVisible();

    await user.type(screen.getByLabelText('Find a person'), 'bel');
    expect(await screen.findByText('Nobody here matches “anabel”.')).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Removed' }));
    expect(screen.getByLabelText('Find a person')).toHaveValue('');
  });

  it('asks before it removes someone, who then moves to the removed list', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [MEMBERS]: people(PEDRO),
      [REMOVED]: NONE,
      [PLACES]: NONE,
      'POST members/9/remove': done,
    });
    const { user } = openApp('/members');

    await user.click(await screen.findByRole('button', { name: 'Open Pedro Cruz' }));
    await user.click(button('Remove Pedro Cruz'));
    expect(sent).not.toHaveProperty(['POST members/9/remove']);
    replies[MEMBERS] = NONE;
    replies[REMOVED] = people({ ...PEDRO, removedAt: '2026-12-28T04:00:00.000Z' });
    await user.click(button('Remove'));

    expect(await screen.findByText(/Pedro Cruz is removed and signed out/)).toBeVisible();
    await user.click(screen.getByRole('link', { name: 'Removed' }));
    await user.click(await screen.findByRole('button', { name: 'Open Pedro Cruz' }));
    expect(screen.getByText(/Lot 14 · Owner · removed Dec 28/)).toBeVisible();
    expect(sent['POST members/9/remove']).toHaveLength(1);

    // Erased straight after, the name is nowhere on the page, not even in what it said before.
    replies['POST members/9/erase'] = done;
    replies[REMOVED] = people({ ...PEDRO, name: 'Former resident', email: null, erased: true });
    await user.click(button('Erase details of Pedro Cruz'));
    await user.click(button('Erase'));
    expect(await screen.findByRole('region', { name: 'Former resident of Lot 14' })).toBeVisible();
    expect(screen.queryByText(/Pedro Cruz/)).not.toBeInTheDocument();
  });

  it("asks before it erases a removed person's details", async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [PLACES]: NONE,
      [REMOVED]: people({ ...PEDRO, removedAt: '2026-12-28T04:00:00.000Z' }),
      'POST members/9/erase': done,
    });
    const { user } = openApp('/members/removed');

    await user.click(await screen.findByRole('button', { name: 'Open Pedro Cruz' }));
    await user.click(button('Erase details of Pedro Cruz'));
    expect(screen.getByRole('group', { name: /cannot be undone/ })).toBeVisible();
    expect(sent).not.toHaveProperty(['POST members/9/erase']);
    replies[REMOVED] = people({
      ...PEDRO,
      name: 'Former resident',
      email: null,
      phone: null,
      removedAt: '2026-12-28T04:00:00.000Z',
      erased: true,
    });
    await user.click(button('Erase'));

    expect(await screen.findByRole('region', { name: 'Former resident of Lot 14' })).toBeVisible();
    expect(screen.queryByText(/Pedro Cruz/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Erase/ })).not.toBeInTheDocument();
  });
});

describe('members of more than one phase', () => {
  const PHASE_1 = { id: 5, name: 'Maple Grove, Phase 1' };
  const PHASE_2 = { id: 6, name: 'Maple Grove, Phase 2' };
  const removedAt = '2026-12-28T04:00:00.000Z';
  const asAdmin = {
    'GET auth/me': signedInAsAdmin,
    [PLACES]: answer({ items: [PHASE_1, PHASE_2], total: 2 }),
  };

  it('stand under their phase, with those who have none first', async () => {
    stubBackend({
      ...asAdmin,
      [MEMBERS]: people(
        { ...PEDRO, id: 1, name: 'Ana Reyes', lotName: 'Corner lot' },
        { ...PEDRO, id: 2, name: 'Tess Garcia', lotName: 'Phase 1, Lot 7', area: PHASE_1 },
        { ...PEDRO, id: 3, lotName: 'Phase 2, Lot 14', residency: 'tenant', area: PHASE_2 },
      ),
    });
    openApp('/members');

    const phase2 = within(await screen.findByRole('list', { name: 'Residents, Phase 2' }));
    expect(phase2.getByText('Lot 14')).toBeVisible();
    expect(phase2.getByText('14')).toBeVisible();
    expect(phase2.getByText('Tenant')).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 2 }).map((name) => name.textContent)).toEqual([
      'No phase yet',
      'Phase 1',
      'Phase 2',
    ]);
  });

  it('have the guards who were removed after them', async () => {
    const guard = { role: 'security', lotName: null, residency: null, removedAt };
    stubBackend({
      ...asAdmin,
      [REMOVED]: people(
        { ...PEDRO, removedAt, area: PHASE_1 },
        { ...PEDRO, ...guard, id: 4, name: 'Rico Santos' },
      ),
    });
    openApp('/members/removed');

    const guards = await screen.findByRole('list', { name: 'Removed, Guards and admins' });
    expect(within(guards).getByText('Security · removed Dec 28')).toBeVisible();
    const phase1 = screen.getByRole('list', { name: 'Removed, Phase 1' });
    expect(within(phase1).getByText('Pedro Cruz')).toBeVisible();
  });

  it('forgets what it said about someone when another person is opened', async () => {
    stubBackend({
      ...asAdmin,
      [MEMBERS]: people(PEDRO, { ...PEDRO, id: 2, name: 'Tess Garcia' }),
      'PATCH members/9': refused(409, 'conflict', 'That did not work.'),
    });
    const { user } = openApp('/members');
    await user.click(await screen.findByRole('button', { name: 'Open Pedro Cruz' }));
    await user.click(screen.getByRole('radio', { name: 'Tenant' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Owner' })).toBeChecked();

    await user.click(button('Open Tess Garcia'));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('a removed person who is back', () => {
  it('stays in the removed list, with nothing to erase', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [PLACES]: NONE,
      [REMOVED]: people({ ...PEDRO, id: 8, removedAt: '2026-12-28T04:00:00.000Z', isBack: true }),
    });

    const { user } = openApp('/members/removed');

    expect(await screen.findByText(/removed Dec 28 · came back/)).toBeVisible();
    await user.click(button('Open Pedro Cruz'));
    expect(screen.queryByRole('button', { name: /Erase/ })).not.toBeInTheDocument();
  });
});

describe('the people on the guards and admins page', () => {
  it('says why the only admin cannot be removed', async () => {
    const message = 'This is the only admin. A Product Owner must appoint another admin first.';
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      'GET invites?page=1&pageSize=50': NONE,
      'GET gates?page=1&pageSize=50': NONE,
      [STAFF]: people({
        ...PEDRO,
        name: 'Maria Lim',
        role: 'hoa_admin',
        lotName: null,
        residency: null,
        isYou: true,
      }),
      'POST members/9/remove': refused(409, 'last_admin', message),
    });
    const { user } = openApp('/guards-and-admins/people');
    const admins = within(await screen.findByRole('list', { name: 'HOA Admins' }));
    expect(admins.getByText('you')).toBeVisible();

    await user.click(button('Open Maria Lim'));
    expect(screen.getByText('HOA Admin · you')).toBeVisible();
    await user.click(button('Remove Maria Lim'));
    await user.click(button('Remove'));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(admins.getByText('Maria Lim')).toBeVisible();
  });
});

describe('the support view', () => {
  const { email: _email, phone: _phone, isYou: _isYou, ...listed } = PEDRO;
  const removed = { ...listed, id: 10, name: 'Leo Lim', removedAt: '2026-12-28T04:00:00.000Z' };
  const greenfield = answer({
    id: 1,
    name: 'Greenfield Village',
    adminCount: 1,
    createdAt: '2026-12-01T04:00:00.000Z',
    joinLink: 'https://hoa-hub.test/join/abc123',
    adminInvites: [],
  });

  it('opens a person only when asked, and says that it is recorded', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas/1': greenfield,
      [SUPPORT]: people(listed),
      'GET hoas/1/members/9': answer(PEDRO),
    });
    const { user } = openApp('/hoas/1/support');
    const residents = within(await screen.findByRole('list', { name: 'Residents' }));
    await user.click(residents.getByRole('button', { name: 'Open Pedro Cruz' }));
    const open = button('Show email and phone');
    expect(screen.getByText(/recorded in this HOA’s audit trail/)).toBeVisible();
    expect(sent).not.toHaveProperty(['GET hoas/1/members/9']);
    expect(screen.queryByRole('button', { name: /Remove|Erase/ })).not.toBeInTheDocument();

    await user.click(open);

    expect(await screen.findByText(EMAIL)).toBeVisible();
    expect(sent['GET hoas/1/members/9']).toHaveLength(1);
  });

  it("can erase a removed person's details", async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas/1': greenfield,
      [SUPPORT]: people(removed),
      'POST hoas/1/members/10/erase': done,
    });
    const { user } = openApp('/hoas/1/support');

    await user.click(await screen.findByRole('button', { name: 'Open Leo Lim' }));
    await user.click(button('Erase details of Leo Lim'));
    replies[SUPPORT] = people({ ...removed, name: 'Former resident', erased: true });
    await user.click(button('Erase'));

    const gone = within(screen.getByRole('list', { name: 'Removed' }));
    expect(await gone.findByText('Former resident of Lot 14')).toBeVisible();
    expect(gone.queryByRole('button')).not.toBeInTheDocument();
    // Nor beside the list: nothing is left to look at or to erase again.
    expect(
      screen.queryByRole('button', { name: /Show email and phone|Erase/ }),
    ).not.toBeInTheDocument();
    expect(sent['POST hoas/1/members/10/erase']).toHaveLength(1);
  });
});
