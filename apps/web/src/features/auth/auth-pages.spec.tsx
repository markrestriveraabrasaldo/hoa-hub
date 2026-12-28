import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  done,
  notSignedIn,
  openApp,
  refused,
  signedIn,
  stubBackend,
} from '../../test/open-app.tsx';

const EMAIL = 'ana.reyes@hoa-hub.test';
const PASSWORD = 'made-up-test-password';
const LINK_NOT_VALID = refused(
  400,
  'link_not_valid',
  'This link has expired or was already used. Ask for a new one.',
);

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const button = (name: string) => screen.getByRole('button', { name });

async function fillInSignIn(user: ReturnType<typeof openApp>['user']): Promise<void> {
  await user.type(await screen.findByLabelText('Email'), EMAIL);
  await user.type(screen.getByLabelText('Password'), PASSWORD);
}

async function fillInNewPassword(
  user: ReturnType<typeof openApp>['user'],
  first: string,
  second = first,
) {
  await user.type(await screen.findByLabelText('New password'), first);
  await user.type(screen.getByLabelText('Type it again'), second);
  await user.click(button('Save password'));
}

describe('opening the app', () => {
  it('goes to the sign-in page when nobody is signed in', async () => {
    stubBackend({ 'GET auth/me': notSignedIn });

    const { address } = openApp('/');

    expect(await heading('Sign in')).toBeVisible();
    expect(address()).toBe('/sign-in');
  });

  it('opens the home page when someone is signed in', async () => {
    stubBackend({ 'GET auth/me': signedIn });

    openApp('/');

    expect(await screen.findByText(/You are signed in/)).toBeVisible();
  });

  it('says so when the backend fails, and can try again', async () => {
    const { replies } = stubBackend({
      'GET auth/me': refused(500, 'unexpected', 'Something went wrong. Please try again.'),
    });
    const { user } = openApp('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');

    replies['GET auth/me'] = signedIn;
    await user.click(button('Try again'));

    expect(await screen.findByText(/You are signed in/)).toBeVisible();
  });

  it('shows a page for an address that does not exist', async () => {
    stubBackend({});

    openApp('/nothing-here');

    expect(await heading('Page not found')).toBeVisible();
  });
});

describe('the sign-in page', () => {
  it('signs in and opens the home page', async () => {
    const { sent } = stubBackend({ 'POST auth/sign-in': done, 'GET auth/me': signedIn });
    const { user } = openApp('/sign-in');

    await fillInSignIn(user);
    await user.keyboard('{Enter}');

    expect(await screen.findByText(/You are signed in/)).toBeVisible();
    expect(sent['POST auth/sign-in']).toEqual([{ email: EMAIL, password: PASSWORD }]);
  });

  it('shows the message for a wrong password and keeps what was typed', async () => {
    stubBackend({
      'POST auth/sign-in': refused(401, 'wrong_email_or_password', 'Wrong email or password'),
    });
    const { user } = openApp('/sign-in');

    await fillInSignIn(user);
    await user.click(button('Sign in'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password');
    expect(screen.getByLabelText('Email')).toHaveValue(EMAIL);
  });

  it('shows a problem with a field beside that field', async () => {
    stubBackend({
      'POST auth/sign-in': refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'email', message: 'Enter a valid email address.' },
      ]),
    });
    const { user } = openApp('/sign-in');

    await user.click(button('Sign in'));

    await waitFor(() => {
      expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
        'Enter a valid email address.',
      );
    });
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sends one request however often the button is pressed', async () => {
    const { sent } = stubBackend({ 'POST auth/sign-in': () => new Promise(() => undefined) });
    const { user } = openApp('/sign-in');

    await fillInSignIn(user);
    await user.click(button('Sign in'));
    await user.click(button('Sign in'));
    await user.type(screen.getByLabelText('Password'), '{Enter}');

    expect(sent['POST auth/sign-in']).toHaveLength(1);
  });

  it('says so when there is no connection', async () => {
    stubBackend({});
    const { user } = openApp('/sign-in');

    await fillInSignIn(user);
    await user.click(button('Sign in'));

    expect(await screen.findByRole('alert')).toHaveTextContent('No connection');
  });

  it('offers the verification email again when the email is not verified', async () => {
    const { sent, replies } = stubBackend({
      'POST auth/sign-in': refused(403, 'email_not_verified', 'Verify your email first.'),
      'POST auth/verify-email/resend': done,
    });
    const { user } = openApp('/sign-in');
    await fillInSignIn(user);
    await user.click(button('Sign in'));

    expect(await heading('Check your email')).toBeVisible();
    expect(screen.getByText(new RegExp(EMAIL))).toBeVisible();
    await user.click(button('Resend email'));

    expect(await screen.findByRole('status')).toHaveTextContent('a new link is on its way');
    expect(sent['POST auth/verify-email/resend']).toEqual([{ email: EMAIL }]);

    replies['POST auth/verify-email/resend'] = refused(
      429,
      'email_sent_recently',
      'You can ask again in 40 seconds.',
    );
    await user.click(button('Resend email'));
    expect(await screen.findByRole('alert')).toHaveTextContent('in 40 seconds');
  });
});

describe('signing in with Google', () => {
  it("opens Google's page", async () => {
    const assign = vi.fn<(url: string) => void>();
    vi.stubGlobal('location', { assign });
    stubBackend({
      'POST auth/google': () => Response.json({ url: 'https://accounts.google.com/made-up' }),
    });
    const { user } = openApp('/sign-in');

    await user.click(button('Sign in with Google'));

    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('https://accounts.google.com/made-up');
    });
  });

  it('says so when Google is unavailable, and the password form still works', async () => {
    stubBackend({
      'POST auth/google': refused(503, 'google_unavailable', 'Google sign-in is unavailable.'),
      'POST auth/sign-in': done,
      'GET auth/me': signedIn,
    });
    const { user } = openApp('/sign-in');
    await user.click(button('Sign in with Google'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Google sign-in is unavailable.');

    await fillInSignIn(user);
    await user.click(button('Sign in'));

    expect(await screen.findByText(/You are signed in/)).toBeVisible();
  });

  it.each([
    ['no_account', 'Ask your HOA for its join link'],
    ['google_email_not_verified', 'Google has not verified that email'],
    ['email_not_verified', 'Verify your email before'],
    ['access_ended', 'Your access has ended'],
    ['unavailable', 'unavailable right now'],
  ])('explains "%s" when Google sends the person back', async (word, message) => {
    stubBackend({});

    openApp(`/sign-in?google=${word}`);

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it.each(['cancelled', 'made-up-word'])('says nothing for "%s"', async (word) => {
    stubBackend({});

    openApp(`/sign-in?google=${word}`);

    expect(await heading('Sign in')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('the forgot password page', () => {
  it('says the same for every email', async () => {
    const { sent } = stubBackend({ 'POST auth/password-reset/request': done });
    const { user } = openApp('/sign-in');
    await user.click(await screen.findByRole('link', { name: 'Forgot password?' }));

    await user.type(await screen.findByLabelText('Email'), EMAIL);
    await user.click(button('Send reset link'));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If this email has an account, we sent a link.',
    );
    expect(sent['POST auth/password-reset/request']).toEqual([{ email: EMAIL }]);
  });
});

describe('the new password page', () => {
  const ADDRESS = '/reset-password#token=made-up-token';

  it('sets the password with the token from the link', async () => {
    const { sent } = stubBackend({ 'POST auth/password-reset': done });
    const { user } = openApp(ADDRESS);

    await fillInNewPassword(user, PASSWORD);

    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeVisible();
    expect(sent['POST auth/password-reset']).toEqual([
      { token: 'made-up-token', password: PASSWORD },
    ]);
  });

  it('sends nothing when the two passwords differ', async () => {
    const { sent } = stubBackend({ 'POST auth/password-reset': done });
    const { user } = openApp(ADDRESS);

    await fillInNewPassword(user, PASSWORD, 'something-else');

    expect(screen.getByLabelText('Type it again')).toHaveAccessibleDescription(
      'The two passwords are not the same.',
    );
    expect(sent['POST auth/password-reset']).toBeUndefined();
  });

  it('says beside the field why a password is refused', async () => {
    stubBackend({
      'POST auth/password-reset': refused(400, 'invalid_input', 'Check the details.', [
        { field: 'password', message: 'Use at least 10 characters.' },
      ]),
    });
    const { user } = openApp(ADDRESS);

    await fillInNewPassword(user, 'nine-char');

    expect(await screen.findByText('Use at least 10 characters.')).toBeVisible();
    expect(screen.getByLabelText('New password')).toBeInvalid();
  });

  it('offers a new link when this one no longer works', async () => {
    stubBackend({ 'POST auth/password-reset': LINK_NOT_VALID });
    const { user } = openApp(ADDRESS);

    await fillInNewPassword(user, PASSWORD);

    expect(await screen.findByRole('alert')).toHaveTextContent('expired or was already used');
    await user.click(screen.getByRole('link', { name: 'Send a new link' }));
    expect(await heading('Forgot password')).toBeVisible();
  });

  it('offers a new link when the address has no token', async () => {
    stubBackend({});

    openApp('/reset-password');

    expect(await screen.findByRole('link', { name: 'Send a new link' })).toBeVisible();
  });
});

describe('the emailed verification link', () => {
  it('verifies the email as soon as it is opened, with one request', async () => {
    const { sent } = stubBackend({ 'POST auth/verify-email': done });

    openApp('/verify-email#token=made-up-token');

    expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeVisible();
    expect(sent['POST auth/verify-email']).toEqual([{ token: 'made-up-token' }]);
  });

  it('lets the person ask for a new link when it is used or expired', async () => {
    const { sent } = stubBackend({
      'POST auth/verify-email': LINK_NOT_VALID,
      'POST auth/verify-email/resend': done,
    });
    const { user } = openApp('/verify-email#token=made-up-token');
    expect(await screen.findByRole('alert')).toHaveTextContent('expired or was already used');

    await user.type(screen.getByLabelText('Email'), EMAIL);
    await user.click(button('Send a new link'));

    expect(await screen.findByRole('status')).toHaveTextContent('a new link is on its way');
    expect(sent['POST auth/verify-email/resend']).toEqual([{ email: EMAIL }]);
  });

  it('says so when the email could not be sent', async () => {
    stubBackend({
      'POST auth/verify-email/resend': refused(
        503,
        'email_not_sent',
        'The email could not be sent. Try again in a few minutes.',
      ),
    });
    const { user } = openApp('/verify-email');

    await user.type(await screen.findByLabelText('Email'), EMAIL);
    await user.click(button('Send a new link'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in a few minutes');
  });

  it('can try again after a lost connection', async () => {
    const { replies } = stubBackend({});
    const { user } = openApp('/verify-email#token=made-up-token');
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection');

    replies['POST auth/verify-email'] = done;
    await user.click(button('Try again'));

    expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeVisible();
  });
});

describe('signing out', () => {
  it('ends the session and goes back to the sign-in page', async () => {
    const { sent, replies } = stubBackend({ 'GET auth/me': signedIn, 'POST auth/sign-out': done });
    const { user, address } = openApp('/');
    await screen.findByText(/You are signed in/);

    replies['GET auth/me'] = notSignedIn;
    await user.click(button('Sign out'));

    expect(await heading('Sign in')).toBeVisible();
    expect(address()).toBe('/sign-in');
    expect(sent['POST auth/sign-out']).toHaveLength(1);
  });

  it('stays on the page and says so when it could not sign out', async () => {
    stubBackend({ 'GET auth/me': signedIn });
    const { user } = openApp('/');
    await screen.findByText(/You are signed in/);

    await user.click(button('Sign out'));

    expect(await screen.findByRole('alert')).toHaveTextContent('No connection');
  });
});
