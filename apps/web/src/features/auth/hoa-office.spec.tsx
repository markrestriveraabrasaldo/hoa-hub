import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  openApp,
  PEDRO_ACCOUNT,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  stubBackend,
} from '../../test/open-app.tsx';

const CONTACT = 'GET hoa-contact';
const SAVE = 'PUT hoa-contact';
const FULL = {
  phone: '09175550100',
  email: 'office@example.com',
  place: 'Clubhouse, ground floor',
  weekdays: { open: '08:00', close: '17:00' },
  saturday: { open: '08:00', close: '12:00' },
  sunday: null,
};
const NOTHING = {
  phone: null,
  email: null,
  place: null,
  weekdays: null,
  saturday: null,
  sunday: null,
};
const said = (contact: object | null) => answer({ contact });
const account = { 'GET auth/account': answer(PEDRO_ACCOUNT) };
const OPEN = 'Open the details of the HOA office';
const office = () => within(screen.getByRole('region', { name: 'HOA office' }));
const preview = () => within(screen.getByRole('region', { name: 'What residents see' }));

describe('the HOA office', () => {
  it.each([
    ['a member', signedIn],
    ['a guard', signedInAsGuard],
  ])('tells %s how to reach their HOA', async (_, me) => {
    stubBackend({ 'GET auth/me': me, ...account, [CONTACT]: said(FULL) });
    const { user } = openApp('/account');
    await user.click(await screen.findByRole('button', { name: OPEN }));

    expect(office().getByRole('link', { name: 'Call 0917 555 0100' })).toHaveAttribute(
      'href',
      'tel:09175550100',
    );
    expect(office().getByRole('link', { name: 'Email office@example.com' })).toHaveAttribute(
      'href',
      'mailto:office@example.com',
    );
    const hours = office().getByRole('region', { name: 'Office hours' });
    expect(hours).toHaveTextContent(
      /Mon to Fri\s*8:00 AM to 5:00 PM\s*Saturday\s*8:00 AM to 12:00 PM\s*Sunday\s*Closed/,
    );
    expect(office().getByText('Clubhouse, ground floor')).toBeVisible();
  });

  it('copies the number and the address, and says so when it can’t', async () => {
    stubBackend({ 'GET auth/me': signedIn, ...account, [CONTACT]: said(FULL) });
    const { user } = openApp('/account');
    await user.click(await screen.findByRole('button', { name: OPEN }));

    await user.click(office().getByRole('button', { name: 'Copy the number' }));
    expect(await office().findByText('The number is copied.')).toBeVisible();
    expect(await navigator.clipboard.readText()).toBe('0917 555 0100');

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Not allowed'));
    await user.click(office().getByRole('button', { name: 'Copy the email address' }));
    expect(await office().findByRole('alert')).toHaveTextContent('could not be copied');
  });

  it('leaves out what the HOA has not filled in', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      ...account,
      [CONTACT]: said({ ...NOTHING, email: FULL.email }),
    });
    const { user } = openApp('/account');
    await user.click(await screen.findByRole('button', { name: OPEN }));
    expect(office().getAllByRole('link')).toHaveLength(1);
    expect(office().queryByText('Office hours')).toBeNull();
    expect(office().queryByText('Where')).toBeNull();
  });

  it.each([
    ['said nothing', null],
    ['emptied everything', NOTHING],
  ])('is not there when the HOA has %s', async (_, contact) => {
    const { sent } = stubBackend({ 'GET auth/me': signedIn, ...account, [CONTACT]: said(contact) });
    openApp('/account');
    expect(await screen.findByText('How you sign in')).toBeVisible();
    await waitFor(() => {
      expect(sent[CONTACT]).toBeDefined();
    });
    expect(screen.queryByText('Need help?')).toBeNull();
  });

  it('can be tried again when it does not load', async () => {
    const backend = stubBackend({
      'GET auth/me': signedIn,
      ...account,
      [CONTACT]: refused(500, 'server_error', 'Something went wrong.'),
    });
    const { user } = openApp('/account');
    const again = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByText('How you sign in')).toBeVisible();
    backend.replies[CONTACT] = said(FULL);
    await user.click(again);
    expect(await screen.findByRole('button', { name: OPEN })).toBeVisible();
  });

  it.each([
    ['pending', 'Taking too long?'],
    ['rejected', 'Need help?'],
    ['expired', 'Need help?'],
  ])('is there for someone whose request is %s', async (status, title) => {
    stubBackend({
      'GET auth/me': answer({ isProductOwner: false, membership: null, estate: null }),
      'GET member-requests/own': answer({
        request: {
          hoaName: 'Greenfield Village',
          lotName: 'Lot 12',
          residency: 'tenant',
          requestedAt: '2026-12-28T02:00:00.000Z',
          status,
        },
      }),
      [CONTACT]: said(FULL),
    });
    const { user } = openApp('/');
    expect(await screen.findByRole('heading', { name: title })).toBeVisible();
    await user.click(screen.getByRole('button', { name: OPEN }));
    expect(office().getByRole('link', { name: 'Call 0917 555 0100' })).toBeVisible();
  });
});

describe('the contact details', () => {
  it('are filled in by an HOA Admin, who sees what residents will see', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [CONTACT]: said(null),
      [SAVE]: done,
    });
    const { user } = openApp('/contact-details');
    expect(await screen.findByText(/^Nothing yet/)).toBeVisible();

    await user.type(screen.getByLabelText('Phone number'), '0917 555 0100');
    await user.type(screen.getByLabelText('Where the office is (optional)'), 'Clubhouse');
    await user.click(screen.getByRole('button', { name: 'Add hours for Mon to Fri' }));
    fireEvent.change(screen.getByLabelText('Mon to Fri, closes'), { target: { value: '16:30' } });
    await user.click(screen.getByRole('button', { name: 'Add hours for Sunday' }));
    await user.click(screen.getByRole('button', { name: 'Closed on Sunday' }));

    expect(preview().getByRole('link', { name: 'Call 0917 555 0100' })).toBeVisible();
    expect(preview().getByText('8:00 AM to 4:30 PM')).toBeVisible();
    expect(preview().getAllByText('Closed')).toHaveLength(2);
    expect(preview().getByText('Clubhouse')).toBeVisible();
    expect(sent[SAVE]).toBeUndefined();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/^The contact details are saved/)).toBeVisible();
    expect(sent[SAVE]).toEqual([
      {
        phone: '0917 555 0100',
        email: '',
        place: 'Clubhouse',
        weekdays: { open: '08:00', close: '16:30' },
        saturday: null,
        sunday: null,
      },
    ]);
  });

  it('say beside the day or the field what is wrong', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [CONTACT]: said(FULL),
      [SAVE]: refused(400, 'invalid_input', 'Check the form.', [
        { field: 'weekdays', message: 'The office has to close after it opens.' },
        { field: 'phone', message: 'Enter a valid phone number.' },
      ]),
    });
    const { user } = openApp('/contact-details');
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('The office has to close after it opens.')).toBeVisible();
    expect(screen.getByLabelText('Mon to Fri, opens')).toBeInvalid();
    expect(screen.getByLabelText('Saturday, opens')).toBeValid();
    expect(screen.getByLabelText('Phone number')).toBeInvalid();
    expect(screen.queryByText('Check the form.')).toBeNull();
  });

  it('are not a page for a member', async () => {
    stubBackend({ 'GET auth/me': signedIn });
    const { address } = openApp('/contact-details');
    await waitFor(() => {
      expect(address()).toBe('/bills');
    });
  });
});
