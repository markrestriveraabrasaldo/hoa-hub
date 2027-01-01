import { expect, type Page, test } from '@playwright/test';
import { shown } from './authenticator.js';
import { openPage } from './open-page.js';

// Made up by `pnpm db:seed`, for local use and CI only.
const PASSWORD = 'hoa-hub-local-only';
const SEED_KEY = 'HOAHUBLOCALONLYNOTASECRETKEY2345';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('a Product Owner invites another one, who joins, and then removes them', async ({
  page,
  browser,
  isMobile,
}) => {
  test.skip(!isMobile, 'Both sizes use the same Product Owner, and each code works once.');
  const email = `owner.${String(Date.now())}@hoa-hub.test`;
  const name = `Ana ${String(Date.now())}`;
  await signIn(page, 'sam.navarro@hoa-hub.test');
  await openPage(page, 'Product owners');
  await page.getByRole('button', { name: 'Invite', exact: true }).click();
  const inviting = page.getByRole('region', { name: 'Invite a product owner' });
  await inviting.getByLabel('Their email').fill(email);
  await inviting.getByLabel('Your sign-in code').fill(shown(SEED_KEY));
  await inviting.getByRole('button', { name: 'Send invite' }).click();
  await expect(inviting.getByText(`We sent an invite to ${email}.`)).toBeVisible();
  await inviting.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('list', { name: 'Waiting for an answer' })).toContainText(email);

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
  await expect(theirs.getByText('Become a Product Owner of HOA Hub')).toBeVisible();
  await theirs.getByLabel('Full name').fill(name);
  await theirs.getByLabel('Password').fill(PASSWORD);
  await theirs.getByRole('button', { name: 'Create account' }).click();
  await expect(theirs.getByText('Account created')).toBeVisible();
  await signIn(theirs, email);
  await expect(theirs.getByRole('heading', { name: 'Set up your sign-in code' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: `Open ${name}` }).click();
  const card = page.getByRole('region', { name });
  await card.getByRole('button', { name: `Remove ${name}` }).click();
  // A code works once, so the one after it.
  await card.getByLabel('Your sign-in code').fill(shown(SEED_KEY, 1));
  await card.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByText(`${name} is removed and signed out everywhere.`)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Product owners' })).not.toContainText(name);
  await expect(page.getByRole('list', { name: 'History' })).toContainText(
    `Sam Navarro removed ${name}`,
  );

  await theirs.reload();
  await expect(theirs.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await context.close();
});
