import { expect, type Page, test } from '@playwright/test';
import { openPage } from './open-page.js';

// Made up by `pnpm db:seed`. No other test signs in with this member.
const ANA = { name: 'Ana Cruz', email: 'ana.cruz@hoa-hub.test' };

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('navigation', { name: 'Main' }).waitFor();
}

const bar = (page: Page) => page.getByRole('button', { name: /Change HOA/ });

/** What an old tab would send. Gives the code of the refusal. */
async function saveFromPageOf(page: Page, hoaId: number): Promise<unknown> {
  return page.evaluate(async (shown) => {
    const response = await fetch('/api/notifications/seen', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-page-hoa': String(shown) },
      body: JSON.stringify({ upToId: 1 }),
    });
    const body: unknown = await response.json();
    return typeof body === 'object' && body !== null && 'code' in body ? body.code : null;
  }, hoaId);
}

test('a resident joins a second HOA, changes between the two, and an old tab is refused', async ({
  page,
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'One member, who can join an HOA once at a time.');
  const adminContext = await browser.newContext(testInfo.project.use);
  const admin = await adminContext.newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await admin.getByRole('button', { name: 'Join link' }).click();
  const joinLink = await admin.getByText(/\/join\/[0-9a-f]{32}$/).innerText();

  await signIn(page, ANA.email);
  await expect(bar(page)).toHaveCount(0);
  await page.goto(joinLink);
  await page.getByLabel('Find your lot').fill('2 14');
  await page.getByRole('radio', { name: 'Phase 2, Lot 14' }).check();
  await page.getByRole('radio', { name: 'Tenant' }).check();
  await page.getByRole('button', { name: 'Ask to join' }).click();
  await expect(page.getByText('Waiting for approval')).toBeVisible();

  await admin.reload();
  await admin.getByRole('button', { name: `Open the request of ${ANA.name}` }).click();
  await admin.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByText(`${ANA.name} is approved`)).toBeVisible();

  await page.goto('/account');
  await expect(bar(page)).toContainText('WC-3A');
  const otherTab = await page.context().newPage();
  await otherTab.goto('/account');
  await bar(page).click();
  await page.getByRole('button', { name: /^Greenfield Village/ }).click();
  await expect(page.getByText('You are in Greenfield Village now, as a resident.')).toBeVisible();
  await expect(bar(page)).toContainText('Phase 2, Lot 14');

  // The other tab hears of it. One that did not hear is refused by the server.
  await expect(otherTab.getByText(/Greenfield Village is open now/)).toBeVisible();
  expect(await saveFromPageOf(page, 2)).toBe('other_hoa_open');
  await otherTab.close();

  await bar(page).click();
  await page.getByRole('button', { name: /^WC-3A/ }).click();
  await expect(page.getByText('You are in WC-3A now, as a resident.')).toBeVisible();

  // Leaves it as it was, and the second HOA goes without touching the first.
  await admin.keyboard.press('Escape');
  await openPage(admin, 'Members');
  await admin.getByRole('button', { name: `Open ${ANA.name}` }).click();
  await admin.getByRole('button', { name: `Remove ${ANA.name}` }).click();
  await admin.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(admin.getByText(`${ANA.name} is removed`)).toBeVisible();
  await page.goto('/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  await adminContext.close();
});
