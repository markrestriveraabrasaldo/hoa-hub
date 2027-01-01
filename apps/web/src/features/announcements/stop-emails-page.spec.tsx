import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { answer, notSignedIn, openApp, refused, stubBackend } from '../../test/open-app.tsx';

const LOOK = 'POST announcement-emails/look';
const STOP = 'POST announcement-emails/stop';
const TOKEN = '12.abcDEF_ghi-456';
const seen = (isStopped: boolean) => answer({ hoaName: 'Greenfield Village', isStopped });
const NOT_WORKING = refused(
  404,
  'link_not_working',
  'This link does not work. Use the link in your newest email.',
);

/** Opens the page as the link in an email does, with the token after the `#`. */
function openLink(token = TOKEN) {
  window.location.hash = token;
  return openApp('/stop-emails');
}

describe('the page of the link that stops the emails', () => {
  afterEach(() => {
    window.location.hash = '';
  });

  it('Only opened: changes nothing until the button is pressed', async () => {
    const { sent } = stubBackend({ 'GET auth/me': notSignedIn, [LOOK]: seen(false) });
    openLink();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Stop the emails about Important announcements?',
      }),
    ).toBeVisible();
    expect(screen.getByText('Greenfield Village')).toBeVisible();
    expect(screen.getByText(/You still see every announcement in the app/)).toBeVisible();
    expect(screen.getByText(/No sign-in is needed here/)).toBeVisible();
    // The token goes in the body, never in an address.
    expect(sent[LOOK]?.[0]).toEqual({ token: TOKEN });
    expect(sent[STOP]).toBeUndefined();
  });

  it('Link in the email: stops the emails with one button, without a sign-in', async () => {
    const { sent } = stubBackend({
      'GET auth/me': notSignedIn,
      [LOOK]: seen(false),
      [STOP]: seen(true),
    });
    const { user, address } = openLink();

    await user.click(await screen.findByRole('button', { name: 'Stop these emails' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'These emails are stopped.' }),
    ).toBeVisible();
    expect(screen.getByText(/turn them on again on your Account page/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Stop these emails' })).not.toBeInTheDocument();
    expect(sent[STOP]).toEqual([{ token: TOKEN }]);
    expect(address()).toBe('/stop-emails');
  });

  it('Pressed twice, and Link cannot turn them on: says they are stopped, with no button to turn them on', async () => {
    const { sent } = stubBackend({ 'GET auth/me': notSignedIn, [LOOK]: seen(true) });
    openLink();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'These emails are stopped.' }),
    ).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the app' })).toHaveAttribute('href', '/sign-in');
    expect(sent[STOP]).toBeUndefined();
  });

  it('Wrong link: says that it does not work, and nothing about an HOA', async () => {
    stubBackend({ 'GET auth/me': notSignedIn, [LOOK]: NOT_WORKING });
    openLink('12.wrong');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'This link does not work' }),
    ).toBeVisible();
    expect(screen.getByText(/Use the link in your newest email/)).toBeVisible();
    expect(
      screen.getByText(/sign in and turn these emails off on your Account page/),
    ).toBeVisible();
    expect(screen.queryByText(/Greenfield/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop these emails' })).not.toBeInTheDocument();
  });

  it('says that a link without a token does not work, and asks the server nothing', async () => {
    const { sent } = stubBackend({ 'GET auth/me': notSignedIn });
    openLink('');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'This link does not work' }),
    ).toBeVisible();
    expect(sent[LOOK]).toBeUndefined();
  });

  it('Too many wrong links from one address: says to try again later', async () => {
    stubBackend({
      'GET auth/me': notSignedIn,
      [LOOK]: refused(429, 'too_many_link_tries', 'Too many tries. Wait 10 minutes and try again.'),
    });
    openLink();

    expect(await screen.findByRole('heading', { level: 1, name: 'Try again later' })).toBeVisible();
    expect(screen.getByText('Too many tries. Wait 10 minutes and try again.')).toBeVisible();
  });

  it('says so when stopping did not work, and leaves the button', async () => {
    const { replies, sent } = stubBackend({
      'GET auth/me': notSignedIn,
      [LOOK]: seen(false),
      [STOP]: refused(500, 'internal_error', 'Something went wrong. Try again.'),
    });
    const { user } = openLink();

    await user.click(await screen.findByRole('button', { name: 'Stop these emails' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');

    replies[STOP] = seen(true);
    await user.click(screen.getByRole('button', { name: 'Stop these emails' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'These emails are stopped.' }),
    ).toBeVisible();
    await waitFor(() => {
      expect(sent[STOP]).toHaveLength(2);
    });
  });
});
