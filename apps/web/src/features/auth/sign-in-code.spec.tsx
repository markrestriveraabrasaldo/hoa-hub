import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  answer,
  done,
  openApp,
  PEDRO_ACCOUNT,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';

const CODE = 'auth/sign-in-code';
const KEY = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const BACKUPS = ['7KQ2-M9XT', '3FHP-8WNC'];
const APP_CODE = 'Code from your authenticator app';
const WRONG = refused(400, 'invalid_input', 'Check the marked fields.', [
  { field: 'code', message: 'That is not the code.' },
]);
const LOCKED = refused(429, 'sign_in_code_locked', 'Too many wrong codes. Try again later.');

const admin = (codeStep: 'set_up' | 'enter' | null) =>
  answer({
    isProductOwner: false,
    membership: { hoaId: 1, hoaName: 'Greenfield Village', role: 'hoa_admin', features: [] },
    estate: null,
    codeStep,
  });
const button = (name: string) => screen.getByRole('button', { name });
const way = (name: string) => screen.getByRole('radio', { name });
const QR = { name: /QR code/ };
const LINK = `otpauth://totp/app.example.com:b?secret=${KEY}&issuer=app.example.com`;
const startSetup = () =>
  stubBackend({
    'GET auth/me': admin('set_up'),
    [`POST ${CODE}/start`]: answer({ key: KEY, link: LINK }),
    [`POST ${CODE}/finish`]: answer({ backupCodes: BACKUPS }),
  });
const startTyping = (reply = done) =>
  stubBackend({
    'GET auth/me': admin('enter'),
    'GET auth/account': answer(PEDRO_ACCOUNT),
    [`POST ${CODE}/enter`]: reply,
  });
const startAccount = (me = signedInAsAdmin, backupCodesLeft = 7) =>
  stubBackend({
    'GET auth/me': me,
    'GET auth/account': answer(PEDRO_ACCOUNT),
    [`GET ${CODE}`]: answer({ isOn: true, backupCodesLeft }),
  });

const onAComputer = () =>
  vi.spyOn(window, 'matchMedia').mockImplementation((media) =>
    Object.assign(new EventTarget(), {
      media,
      matches: media === '(min-width: 760px)',
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
    }),
  );
const stepsOf = (name: string) =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('listitem')
    .map((step) => step.textContent);

describe('setting up a sign-in code', () => {
  it('comes before every page, and leads on to the one that was asked for', async () => {
    const { sent, replies } = startSetup();
    const { user, address } = openApp('/account');

    expect(await screen.findByRole('heading', { name: 'Set up your sign-in code' })).toBeVisible();
    await user.click(await screen.findByRole('radio', { name: 'Scan the QR code' }));
    expect(screen.getByRole('img', QR)).toBeVisible();
    expect(screen.queryByRole('navigation')).toBeNull();
    await user.click(way('Use the key'));
    await user.click(button('Copy key'));
    expect(await screen.findByText('The key is copied.')).toBeVisible();
    expect(await navigator.clipboard.readText()).toBe(KEY);

    await user.click(button('I added it'));
    await user.type(screen.getByLabelText(APP_CODE), '123456');
    await user.click(button('Check the code'));
    const codes = within(await screen.findByRole('list', { name: 'Backup codes' }));
    expect(codes.getAllByRole('listitem').map((code) => code.textContent)).toEqual(BACKUPS);
    expect(sent[`POST ${CODE}/finish`]).toEqual([{ code: '123456' }]);
    await user.click(button('Copy all'));
    expect(await screen.findByText('The codes are copied.')).toBeVisible();
    expect(await navigator.clipboard.readText()).toBe(BACKUPS.join('\n'));

    replies['GET auth/me'] = admin(null);
    replies['GET auth/account'] = answer(PEDRO_ACCOUNT);
    await user.click(button('I saved them'));
    expect(await screen.findByText('How you sign in')).toBeVisible();
    expect(address()).toBe('/account');
  });

  it('says so when a code is wrong or the key cannot be copied', async () => {
    const { replies } = startSetup();
    replies[`POST ${CODE}/finish`] = WRONG;
    const { user } = openApp('/');

    await screen.findByRole('radio', { name: 'Use the key' });
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Not allowed'));
    await user.click(button('Copy key'));
    expect(await screen.findByText(/could not be copied/)).toBeVisible();
    await user.click(button('I added it'));
    await user.type(screen.getByLabelText(APP_CODE), '000000');
    await user.click(button('Check the code'));
    expect(await screen.findByText('That is not the code.')).toBeVisible();
    await user.click(button('Back'));
    expect(button('Copy key')).toBeVisible();
  });
});

describe('the guide for the authenticator app', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('On a phone: the steps for the key come first, without the QR code', async () => {
    startSetup();
    openApp('/');

    expect(await screen.findByRole('radio', { name: 'Use the key' })).toBeChecked();
    const steps = stepsOf('Use the key');
    expect(steps).toHaveLength(5);
    expect(steps[0]).toContain('JBSW Y3DP EHPK 3PXP');
    expect(steps[2]).toContain('Enter a setup key');
    expect(steps[3]).toContain('one long line');
    expect(button('Copy key')).toBeVisible();
    expect(screen.queryByRole('img', QR)).toBeNull();
  });

  it('On a computer: the steps for the QR code come first, with the QR code', async () => {
    onAComputer();
    startSetup();
    openApp('/');

    expect(await screen.findByRole('radio', { name: 'Scan the QR code' })).toBeChecked();
    const steps = stepsOf('Scan the QR code');
    expect(steps).toHaveLength(4);
    expect(steps[1]).toContain('Scan a QR code');
    expect(screen.getByRole('img', QR)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Copy key' })).toBeNull();
  });

  it('The other way: its steps take the place of the first', async () => {
    startSetup();
    const { user } = openApp('/');

    await user.click(await screen.findByRole('radio', { name: 'Scan the QR code' }));
    expect(screen.getByRole('region', { name: 'Scan the QR code' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Use the key' })).toBeNull();
    expect(button('I added it')).toBeVisible();

    await user.click(way('Use the key'));
    expect(screen.getByRole('region', { name: 'Use the key' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Scan the QR code' })).toBeNull();
  });

  it('From the note: Use the key under the QR code opens the steps for the key', async () => {
    onAComputer();
    startSetup();
    const { user } = openApp('/');

    expect(await screen.findByText(/cannot scan its own screen/)).toBeVisible();
    await user.click(button('Use the key'));
    expect(way('Use the key')).toBeChecked();
    expect(button('Copy key')).toBeVisible();
  });

  it('Back from the code: the way that was picked is still picked', async () => {
    startSetup();
    const { user } = openApp('/');

    await user.click(await screen.findByRole('radio', { name: 'Scan the QR code' }));
    await user.click(button('I added it'));
    await user.click(button('Back'));
    expect(way('Scan the QR code')).toBeChecked();
    expect(screen.getByRole('img', QR)).toBeVisible();
  });

  it('The name from the QR code: the steps and the example say it', async () => {
    startSetup();
    const { user } = openApp('/');

    await user.click(await screen.findByRole('radio', { name: 'Scan the QR code' }));
    expect(stepsOf('Scan the QR code')[3]).toContain('app.example.com');
    await user.click(button('I added it'));
    const example = within(screen.getByRole('region', { name: 'Example' }));
    expect(example.getByText('app.example.com')).toBeVisible();
    expect(example.getByText(/This is an example/)).toBeVisible();
    expect(screen.getByText(/If they change while you type/)).toBeVisible();
  });

  it('Signing in later: no example is shown', async () => {
    startTyping();
    openApp('/account');

    expect(await screen.findByLabelText(APP_CODE)).toBeVisible();
    expect(screen.getByText('The 6 numbers that it shows now.')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Example' })).toBeNull();
  });
});

describe('typing the sign-in code', () => {
  it('opens the page, and is not asked again here when that is ticked', async () => {
    const { sent, replies } = startTyping();
    const { user } = openApp('/account');

    await user.type(await screen.findByLabelText(APP_CODE), '123456');
    await user.click(screen.getByRole('checkbox', { name: 'Don’t ask again here for 30 days' }));
    replies['GET auth/me'] = admin(null);
    await user.click(button('Continue'));

    expect(await screen.findByText('How you sign in')).toBeVisible();
    expect(sent[`POST ${CODE}/enter`]).toEqual([{ code: '123456', remember: true }]);
  });

  it('takes a backup code from someone without their phone, and says who can help', async () => {
    const { sent } = startTyping(WRONG);
    const { user } = openApp('/');

    await user.click(await screen.findByRole('button', { name: 'I don’t have my phone' }));
    expect(screen.getByText(/Ask the Product Owner/)).toBeVisible();
    await user.type(screen.getByLabelText('Backup code'), '7KQ2-M9XT');
    await user.click(button('Continue'));
    expect(await screen.findByText('That is not the code.')).toBeVisible();
    expect(sent[`POST ${CODE}/enter`]).toEqual([{ code: '7KQ2-M9XT', remember: false }]);

    await user.click(button('Use my authenticator app'));
    expect(screen.getByLabelText(APP_CODE)).toHaveValue('');
    expect(screen.queryByText('That is not the code.')).toBeNull();
  });

  it('says that the codes are locked', async () => {
    startTyping(LOCKED);
    const { user } = openApp('/');

    await user.type(await screen.findByLabelText(APP_CODE), '123456');
    await user.click(button('Continue'));
    expect(await screen.findByText('Too many wrong codes. Try again later.')).toBeVisible();
  });

  it('comes back when the server asks for it again', async () => {
    const { replies } = startTyping();
    replies['GET auth/me'] = admin(null);
    replies['GET auth/account'] = () => {
      replies['GET auth/me'] = admin('enter');
      return refused(403, 'sign_in_code_needed', 'Type your sign-in code.')();
    };
    openApp('/account');

    expect(await screen.findByLabelText(APP_CODE)).toBeVisible();
  });
});

describe('the sign-in code on the account page', () => {
  it.each([
    [7, '7 backup codes left'],
    [1, '1 backup code left'],
    [0, 'No backup codes left. Make new ones.'],
  ])('says how many backup codes are left: %i', async (left, text) => {
    startAccount(signedInAsAdmin, left);
    openApp('/account');
    expect(await screen.findByText(text)).toBeVisible();
  });

  it('is not there for a member', async () => {
    const { sent } = startAccount(signedIn);
    openApp('/account');
    expect(await screen.findByText('How you sign in')).toBeVisible();
    expect(screen.queryByText('Sign-in code')).toBeNull();
    expect(screen.queryByText('Help an admin')).toBeNull();
    expect(sent[`GET ${CODE}`]).toBeUndefined();
  });

  it('makes new backup codes after a code', async () => {
    const { sent, replies } = startAccount();
    replies[`POST ${CODE}/backup-codes`] = answer({ backupCodes: BACKUPS });
    const { user } = openApp('/account');

    await user.click(await screen.findByRole('button', { name: 'Change your sign-in code' }));
    await user.click(button('New backup codes'));
    await user.type(screen.getByLabelText('Code'), '123456');
    await user.click(button('Continue'));
    expect(await screen.findByText('7KQ2-M9XT')).toBeVisible();
    expect(sent[`POST ${CODE}/backup-codes`]).toEqual([{ code: '123456' }]);
    await user.click(button('I saved them'));
    expect(await screen.findByText(/Your old backup codes no longer work/)).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByText('7KQ2-M9XT')).toBeNull();
    });
  });

  it('moves to a new phone after a code', async () => {
    const { sent, replies } = startAccount();
    replies[`POST ${CODE}/start`] = WRONG;
    const { user } = openApp('/account');

    await user.click(await screen.findByRole('button', { name: 'Change your sign-in code' }));
    await user.click(button('Use a new phone'));
    await user.type(screen.getByLabelText('Code'), '000000');
    await user.click(button('Continue'));
    expect(await screen.findByText('That is not the code.')).toBeVisible();

    replies[`POST ${CODE}/start`] = answer({ key: KEY, link: `otpauth://totp/a:b?secret=${KEY}` });
    await user.clear(screen.getByLabelText('Code'));
    await user.type(screen.getByLabelText('Code'), '7KQ2-M9XT');
    await user.click(button('Continue'));
    await user.click(await screen.findByRole('radio', { name: 'Scan the QR code' }));
    expect(screen.getByRole('img', QR)).toBeVisible();
    expect(sent[`POST ${CODE}/start`]).toEqual([{ code: '000000' }, { code: '7KQ2-M9XT' }]);
  });

  it('lets a Product Owner turn off the code of an admin who lost their phone', async () => {
    const { sent, replies } = startAccount(signedInAsProductOwner);
    replies[`POST ${CODE}/turn-off`] = refused(400, 'invalid_input', 'Check the marked fields.', [
      { field: 'email', message: 'No admin uses this email.' },
    ]);
    const { user } = openApp('/account');

    await user.click(
      await screen.findByRole('button', { name: 'Turn off the sign-in code of an admin' }),
    );
    await user.type(screen.getByLabelText('Their email'), 'liza@example.com');
    await user.click(button('Turn off their code'));
    expect(await screen.findByText('No admin uses this email.')).toBeVisible();

    replies[`POST ${CODE}/turn-off`] = done;
    await user.click(button('Turn off their code'));
    expect(await screen.findByText(/Their code is off/)).toBeVisible();
    expect(sent[`POST ${CODE}/turn-off`]).toEqual([
      { email: 'liza@example.com' },
      { email: 'liza@example.com' },
    ]);
  });
});
