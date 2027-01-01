import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  notSignedIn,
  openApp,
  PEDRO_ACCOUNT,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  signedInAsProductOwner,
  signedInToEstate,
  signedInWithRole,
  stubBackend,
} from '../../test/open-app.tsx';

const ACCOUNT = 'GET auth/account';
const CHANGE = 'POST auth/password/change';
const { email: EMAIL } = PEDRO_ACCOUNT;
const HOME = {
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
};

const button = (name: string) => screen.getByRole('button', { name });
const main = () => within(screen.getByRole('main'));
const withWays = (google: boolean, password: boolean) =>
  answer({ ...PEDRO_ACCOUNT, signsInWith: { google, password } });
const way = async (name: string) =>
  within(
    (await screen.findAllByRole('listitem')).find((row) => within(row).queryByText(name)) ??
      document.body,
  );

describe('the account page', () => {
  it('shows a member their own details', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [ACCOUNT]: answer(PEDRO_ACCOUNT),
      'GET members/own': answer(HOME),
    });

    openApp('/account');

    expect(await screen.findByText('Lot 14 · Owner')).toBeVisible();
    for (const detail of ['Pedro Cruz', EMAIL, '09170000000', 'Greenfield Village']) {
      expect(main().getByText(detail)).toBeVisible();
    }
  });

  it('shows a guard the gates they work at', async () => {
    stubBackend({
      'GET auth/me': signedInAsGuard,
      [ACCOUNT]: answer(PEDRO_ACCOUNT),
      'GET gate-duty': answer({
        gateId: null,
        gates: [
          { id: 1, name: 'North Gate' },
          { id: 2, name: 'South Gate' },
        ],
      }),
    });

    openApp('/account');

    expect(await screen.findByText('Security · North Gate · South Gate')).toBeVisible();
  });

  it.each([
    ['a Product Owner', signedInAsProductOwner, 'Product Owner', 'Role'],
    ['an HOA Admin', signedInAsAdmin, 'HOA Admin', 'Greenfield Village'],
    ['an Estate Admin', signedInToEstate('estate_admin'), 'Estate Admin', 'Greenwoods Estate'],
  ])('shows %s who they are signed in as', async (_, me, role, fact) => {
    stubBackend({ 'GET auth/me': me, [ACCOUNT]: answer(PEDRO_ACCOUNT) });

    openApp('/account');

    expect(await screen.findByRole('heading', { name: 'Pedro Cruz' })).toBeVisible();
    expect(main().getAllByText(role)[0]).toBeVisible();
    expect(main().getByText(fact)).toBeVisible();
  });

  it('goes to the sign-in page once the person is removed', async () => {
    const { replies } = stubBackend({
      'GET auth/me': signedIn,
      [ACCOUNT]: answer(PEDRO_ACCOUNT),
      'GET members/own': answer(HOME),
      'POST auth/sign-out': notSignedIn,
    });
    const { user } = openApp('/account');
    await screen.findByText('Pedro Cruz');

    replies['GET auth/me'] = notSignedIn;
    await user.click(button('Sign out'));

    expect(
      await screen.findByRole('heading', { name: 'Welcome home Sign in to your village' }),
    ).toBeVisible();
  });
});

describe('how someone signs in', () => {
  it.each([
    ['both', true, true, EMAIL, 'Press to change it'],
    ['Google only', true, false, EMAIL, 'Not set. Press to add one.'],
    ['a password only', false, true, `Not used yet. It works with ${EMAIL}.`, 'Press to change it'],
  ])('says which ways are on: %s', async (_, google, password, googleLine, passwordLine) => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [ACCOUNT]: withWays(google, password) });

    openApp('/account');

    expect((await way('Google')).getByText(googleLine)).toBeVisible();
    expect((await way('Google')).queryAllByText('On')).toHaveLength(google ? 1 : 0);
    expect((await way('Password')).getByText(passwordLine)).toBeVisible();
    expect((await way('Password')).queryAllByText('On')).toHaveLength(password ? 1 : 0);
  });

  it('changes the password, and says where it signs the person out', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [ACCOUNT]: answer(PEDRO_ACCOUNT),
      [CHANGE]: refused(400, 'wrong_current_password', 'That is not your current password.'),
    });
    const { user } = openApp('/account');
    await user.click(await screen.findByRole('button', { name: 'Change your password' }));
    const drawer = within(screen.getByRole('region', { name: 'Change your password' }));

    await user.type(drawer.getByLabelText('Current password'), 'not-this-one');
    await user.type(drawer.getByLabelText('New password'), 'a-made-up-password');
    await user.click(drawer.getByRole('button', { name: 'Save new password' }));
    expect(await drawer.findByText('That is not your current password.')).toBeVisible();
    expect(drawer.getByLabelText('Current password')).toBeInvalid();

    replies[CHANGE] = done;
    await user.click(drawer.getByRole('button', { name: 'Save new password' }));

    expect(await drawer.findByText('Your password is changed')).toBeVisible();
    expect(drawer.getByText(/You stay signed in here/)).toBeVisible();
    expect(sent[CHANGE]?.[1]).toEqual({
      currentPassword: 'not-this-one',
      newPassword: 'a-made-up-password',
    });
  });

  it('emails a link to someone with no password yet', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedIn,
      [ACCOUNT]: withWays(true, false),
      'GET members/own': answer(HOME),
      'POST auth/password-reset/request': done,
    });
    const { user } = openApp('/account');

    await user.click(await screen.findByRole('button', { name: 'Add a password' }));
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
    await user.click(button('Email me the link'));

    expect(await screen.findByText('Check your email')).toBeVisible();
    expect(sent['POST auth/password-reset/request']).toEqual([{ email: EMAIL }]);
  });
});

describe('who is signed in, in the frame of an admin', () => {
  it('has the initials at the top, and the name and email in the menu', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      [ACCOUNT]: answer(PEDRO_ACCOUNT),
    });
    const { user, address } = openApp('/hoas');

    const badge = await screen.findByRole('link', { name: 'Your account' });
    await waitFor(() => {
      expect(badge).toHaveTextContent('PC');
    });
    expect(screen.getByRole('link', { name: `Pedro Cruz ${EMAIL}` })).toBeInTheDocument();

    await user.click(badge);
    expect(address()).toBe('/account');
    expect(screen.getByRole('link', { name: 'Your account' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('still leads to the account when the details do not load', async () => {
    stubBackend({ 'GET auth/me': signedInAsProductOwner });
    const { user, address } = openApp('/hoas');

    const [badge] = await screen.findAllByRole('link', { name: 'Your account' });
    if (badge !== undefined) {
      await user.click(badge);
    }

    expect(address()).toBe('/account');
    // It asks a few times before it says so.
    expect(
      await screen.findByRole('heading', { name: 'No connection' }, { timeout: 4000 }),
    ).toBeVisible();
  });

  it('Getting them again: turns the emails of Important announcements off and on, for a member and a guard', async () => {
    const EMAILS = 'GET announcements/emails';
    const TURN = 'PUT announcements/emails';
    for (const me of [signedIn, signedInAsGuard]) {
      const { sent, replies } = stubBackend({
        'GET auth/me': me,
        [ACCOUNT]: answer(PEDRO_ACCOUNT),
        [EMAILS]: answer({ isOn: true }),
        [TURN]: done,
      });
      const app = openApp('/account');

      const emails = await screen.findByRole('switch', {
        name: 'Emails about Important announcements',
      });
      expect(emails).toBeChecked();
      expect(screen.getByText('Emailed to you when your HOA marks one Important')).toBeVisible();

      replies[EMAILS] = answer({ isOn: false });
      await app.user.click(emails);
      expect(await screen.findByText('Not emailed. You still see them in the app.')).toBeVisible();
      expect(emails).not.toBeChecked();

      replies[EMAILS] = answer({ isOn: true });
      await app.user.click(emails);
      await waitFor(() => {
        expect(emails).toBeChecked();
      });
      expect(sent[TURN]).toEqual([{ isOn: false }, { isOn: true }]);
      app.close();
    }
  });

  it('says so when the choice about the emails was not saved, and leaves it as it is', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [ACCOUNT]: answer(PEDRO_ACCOUNT),
      'GET announcements/emails': answer({ isOn: true }),
      'PUT announcements/emails': refused(
        500,
        'internal_error',
        'Something went wrong. Try again.',
      ),
    });
    const { user } = openApp('/account');

    const emails = await screen.findByRole('switch', {
      name: 'Emails about Important announcements',
    });
    await user.click(emails);

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(emails).toBeChecked();
  });

  it('HOA where nobody turned it on: has no choice about emails, and none for a Product Owner', async () => {
    for (const me of [signedInWithRole('hoa_member', ['dues']), signedInAsProductOwner]) {
      const { sent } = stubBackend({
        'GET auth/me': me,
        [ACCOUNT]: answer(PEDRO_ACCOUNT),
        'GET members/own': answer(HOME),
      });
      const app = openApp('/account');

      expect((await screen.findAllByText('Pedro Cruz'))[0]).toBeVisible();
      expect(screen.queryByRole('switch')).not.toBeInTheDocument();
      expect(sent['GET announcements/emails']).toBeUndefined();
      app.close();
    }
  });

  it.each([
    ['member', signedIn, '/bills'],
    ['guard', signedInAsGuard, '/gate'],
  ])('is there for a %s too, once', async (_, me, page) => {
    stubBackend({ 'GET auth/me': me, [ACCOUNT]: answer(PEDRO_ACCOUNT) });
    openApp(page);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Your account' })).toHaveTextContent('PC');
    });
  });

  it('is not on a page with a way back', async () => {
    stubBackend({ 'GET auth/me': signedIn, [ACCOUNT]: answer(PEDRO_ACCOUNT) });
    openApp('/bills/pay');
    expect(await screen.findByRole('link', { name: 'Back to bills' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Your account' })).not.toBeInTheDocument();
  });
});
