import { expect, type Page, test } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { openPage } from './open-page.js';

// Made up by `pnpm db:seed`, for local use and CI only.
const PASSWORD = 'hoa-hub-local-only';
const APP_CODE = 'Code from your authenticator app';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** What an authenticator app shows for this key, `ahead` half minutes from now. */
function shown(key: string, ahead = 0): string {
  const bits = Array.from(key, (letter) =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(letter).toString(2).padStart(5, '0'),
  ).join('');
  const bytes = (bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + ahead));
  const mac = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const number = mac.readUInt32BE(mac.readUInt8(19) % 16) % 2 ** 31;
  return String(number % 1_000_000).padStart(6, '0');
}

test('a new admin sets up a sign-in code, and needs it at the next sign-in', async ({
  page,
  browser,
}, testInfo) => {
  const email = `admin.${testInfo.project.name}.${String(Date.now())}@hoa-hub.test`;
  await signIn(page, 'maria.lim@hoa-hub.test');
  await openPage(page, 'Guards and gates');
  await page.getByRole('link', { name: /^Invites/ }).click();
  await page.getByRole('button', { name: 'Invite', exact: true }).click();
  const inviting = page.getByRole('region', { name: 'Invite someone' });
  await inviting.getByLabel('Email').fill(email);
  await inviting.getByRole('radio', { name: 'HOA Admin' }).check();
  await inviting.getByRole('button', { name: 'Send invite' }).click();

  // A browser that no admin has used yet.
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    viewport: page.viewportSize(),
    storageState: { cookies: [], origins: [] },
  });
  const theirs = await context.newPage();
  let link = '';
  await expect(async () => {
    const query = encodeURIComponent(`to:"${email}"`);
    const inbox = await page.request.get(`http://localhost:8025/view/latest.txt?query=${query}`);
    link = /http:\/\/localhost:5173\S+/.exec(await inbox.text())?.[0] ?? '';
    expect(link).not.toBe('');
  }).toPass({ timeout: 10_000 });
  await theirs.goto(link);
  await theirs.getByLabel('Full name').fill('Test Admin');
  await theirs.getByLabel('Password').fill(PASSWORD);
  await theirs.getByRole('button', { name: 'Create account' }).click();
  await expect(theirs.getByText('Account created')).toBeVisible();

  await signIn(theirs, email);
  await expect(theirs.getByRole('heading', { name: 'Set up your sign-in code' })).toBeVisible();
  // On a computer the steps for the QR code are open first.
  await theirs.getByRole('radio', { name: 'Use the key' }).check();
  const letters = await theirs
    .getByRole('region', { name: 'Use the key' })
    .getByText(/^([A-Z2-7]{4} ){7}/)
    .innerText();
  const key = letters.replaceAll(/\s/g, '');
  await theirs.getByRole('button', { name: 'I added it' }).click();
  await theirs.getByLabel(APP_CODE).fill(shown(key));
  await theirs.getByRole('button', { name: 'Check the code' }).click();
  await expect(
    theirs.getByRole('list', { name: 'Backup codes' }).getByRole('listitem'),
  ).toHaveCount(8);
  await theirs.getByRole('button', { name: 'I saved them' }).click();
  await expect(theirs.getByRole('heading', { name: 'Join requests' })).toBeVisible();

  // Signed out and in again: the password alone opens nothing.
  await theirs.goto('/account');
  await theirs.getByRole('button', { name: 'Sign out' }).click();
  await signIn(theirs, email);
  await expect(theirs.getByLabel(APP_CODE)).toBeVisible();
  await theirs.goto('/lots');
  // A code works once, so the one after it.
  await theirs.getByLabel(APP_CODE).fill(shown(key, 1));
  await theirs.getByRole('checkbox', { name: /30 days/ }).check();
  await theirs.getByRole('button', { name: 'Continue' }).click();
  await expect(theirs.getByRole('heading', { name: 'Lots', exact: true })).toBeVisible();

  // Remembered: not asked again here.
  await theirs.goto('/account');
  await theirs.getByRole('button', { name: 'Sign out' }).click();
  await signIn(theirs, email);
  await expect(theirs.getByRole('heading', { name: 'Join requests' })).toBeVisible();
  await context.close();
});
