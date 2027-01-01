import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedInAsAdmin,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';

const LIST = 'GET product-owners';
const HISTORY = 'GET product-owners/history?page=1&pageSize=50';
const INVITE = 'POST product-owners/invites';
const ANA = 'ana.reyes@hoa-hub.test';
const SAM_ROW = {
  id: 1,
  name: 'Sam Navarro',
  email: 'sam.navarro@hoa-hub.test',
  isYou: true,
  addedAt: '2026-12-30T04:00:00.000Z',
  addedByName: null,
};
const ANA_ROW = {
  id: 2,
  name: 'Ana Reyes',
  email: ANA,
  isYou: false,
  addedAt: '2027-01-01T04:00:00.000Z',
  addedByName: 'Sam Navarro',
};
const OPEN_INVITE = {
  id: 7,
  email: 'leo.cruz@hoa-hub.test',
  expiresAt: '2027-01-08T04:00:00.000Z',
  expired: false,
  emailSent: true,
};
const event = (id: number, action: string, more: object = {}) => ({
  id,
  at: '2027-01-01T04:00:00.000Z',
  action,
  actorName: 'Sam Navarro',
  personName: null,
  invitedEmail: null,
  ...more,
});
const wrongCode = refused(400, 'invalid_input', 'Check the details and try again.', [
  { field: 'code', message: 'That code is wrong or was used already. Try the newest one.' },
]);

const button = (name: string) => screen.getByRole('button', { name });
const code = () => screen.getByLabelText('Your sign-in code');
const list = (name: string) => screen.findByRole('list', { name });

function openPage(replies: Parameters<typeof stubBackend>[0] = {}) {
  const backend = stubBackend({
    'GET auth/me': signedInAsProductOwner,
    [LIST]: answer({ owners: [SAM_ROW, ANA_ROW], invites: [OPEN_INVITE] }),
    [HISTORY]: answer({ items: [], total: 0 }),
    ...replies,
  });
  return { ...backend, ...openApp('/product-owners') };
}

describe('the page of Product Owners', () => {
  it('shows who they are, who added them, and who was invited', async () => {
    openPage();

    const owners = await list('Product owners');
    expect(within(owners).getByText('Sam Navarro (you)')).toBeVisible();
    expect(within(owners).getByText('The first Product Owner')).toBeVisible();
    expect(within(owners).getByText('Added by Sam Navarro, Jan 1, 2027')).toBeVisible();
    const waiting = await list('Waiting for an answer');
    expect(waiting).toHaveTextContent('leo.cruz@hoa-hub.test');
    expect(waiting).toHaveTextContent('Expires Jan 8');
  });

  it('says what happened in words', async () => {
    openPage({
      [HISTORY]: answer({
        items: [
          event(6, 'product_owner_removed', { personName: 'Ana Reyes' }),
          event(5, 'product_owner_joined', { actorName: 'Ana Reyes', personName: 'Ana Reyes' }),
          event(4, 'product_owner_invited', { invitedEmail: ANA }),
          event(3, 'product_owner_invite_cancelled'),
          event(2, 'product_owner_invited'),
          event(1, 'first_product_owner_added', { actorName: null, personName: 'Sam Navarro' }),
        ],
        total: 6,
      }),
    });

    const rows = within(await list('History')).getAllByRole('listitem');
    expect(rows.map((row) => row.querySelector('p')?.textContent)).toEqual([
      'Sam Navarro removed Ana Reyes',
      'Ana Reyes joined',
      `Sam Navarro invited ${ANA}`,
      'Sam Navarro cancelled an invite',
      'Sam Navarro invited someone',
      'Sam Navarro was made the first Product Owner',
    ]);
  });

  it('invites someone with the sign-in code, and says when that is wrong', async () => {
    const { user, sent, replies } = openPage({ [INVITE]: wrongCode });
    await user.click(await screen.findByRole('button', { name: 'Invite' }));
    await user.type(screen.getByLabelText('Their email'), ANA);
    await user.type(code(), '111111');
    await user.click(button('Send invite'));
    expect(await screen.findByText(/That code is wrong/)).toBeVisible();

    replies[INVITE] = done;
    await user.clear(code());
    await user.type(code(), '482913');
    await user.click(button('Send invite'));

    expect(await screen.findByText(`We sent an invite to ${ANA}.`)).toBeVisible();
    expect(sent[INVITE]?.at(-1)).toEqual({ email: ANA, code: '482913' });
  });

  it('sends an invite again', async () => {
    const { user, sent } = openPage({ [INVITE]: done });
    await user.click(await screen.findByRole('button', { name: /^Open the invite of leo/ }));
    await user.type(code(), '482913');
    await user.click(button('Send again'));

    expect(await screen.findByText(/The older link no longer works/)).toBeVisible();
    expect(sent[INVITE]).toEqual([{ email: 'leo.cruz@hoa-hub.test', code: '482913' }]);
  });

  it('cancels an invite, such as one with a typing mistake', async () => {
    const { user, replies } = openPage({ 'DELETE product-owners/invites/7': done });
    await user.click(await screen.findByRole('button', { name: /^Open the invite of leo/ }));
    replies[LIST] = answer({ owners: [SAM_ROW], invites: [] });
    await user.click(button('Cancel invite'));

    expect(await screen.findByText(/is cancelled. Its link no longer works/)).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByText('Waiting for an answer')).not.toBeInTheDocument();
    });
  });

  it('asks first and needs the code before it removes someone', async () => {
    const REMOVE = 'POST product-owners/2/remove';
    const { user, sent, replies } = openPage({ [REMOVE]: wrongCode });
    await user.click(await screen.findByRole('button', { name: 'Open Ana Reyes' }));
    await user.click(button('Remove Ana Reyes'));
    expect(screen.getByRole('group', { name: /Remove Ana Reyes\?/ })).toBeVisible();
    expect(sent).not.toHaveProperty([REMOVE]);

    await user.type(code(), '111111');
    await user.click(button('Remove'));
    expect(await screen.findByText(/That code is wrong/)).toBeVisible();

    replies[REMOVE] = done;
    replies[LIST] = answer({ owners: [SAM_ROW], invites: [] });
    await user.clear(code());
    await user.type(code(), '482913');
    await user.click(button('Remove'));

    expect(
      await screen.findByText('Ana Reyes is removed and signed out everywhere.'),
    ).toBeVisible();
    expect(sent[REMOVE]?.at(-1)).toEqual({ code: '482913' });
    await waitFor(() => {
      expect(screen.queryByText('Ana Reyes')).not.toBeInTheDocument();
    });
  });

  it('has no Remove on your own card', async () => {
    const { user } = openPage();
    await user.click(await screen.findByRole('button', { name: 'Open Sam Navarro' }));

    expect(screen.getByText(/You can’t remove yourself/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it('is in the menu of a Product Owner, and closed to an HOA Admin', async () => {
    const { close } = openPage();
    expect(await screen.findByRole('link', { name: 'Product owners' })).toBeInTheDocument();
    close();

    const { address, sent } = openPage({ 'GET auth/me': signedInAsAdmin });
    await waitFor(() => {
      expect(address()).toBe('/requests');
    });
    expect(sent).not.toHaveProperty([LIST]);
  });

  it('tells an invited person what they become', async () => {
    stubBackend({
      'POST invites/look-up': answer({
        organisation: 'HOA Hub',
        role: 'product_owner',
        email: ANA,
        accept: 'new_password',
      }),
    });
    openApp('/invite#token=made-up-token');

    expect(await screen.findByText('Become a Product Owner of HOA Hub')).toBeVisible();
  });
});
