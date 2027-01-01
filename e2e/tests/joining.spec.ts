import { expect, type Page, test } from '@playwright/test';
import { openPage } from './open-page.js';

// Made up by `pnpm db:seed`, for local use and CI only.
const PASSWORD = 'hoa-hub-local-only';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** The link in the newest email to this address, from the local test inbox. */
async function emailedLink(page: Page, email: string): Promise<string> {
  const query = encodeURIComponent(`to:"${email}"`);
  let link: string | undefined;
  await expect(async () => {
    const response = await page.request.get(`http://localhost:8025/view/latest.txt?query=${query}`);
    link = /http:\/\/localhost:5173\S+/.exec(await response.text())?.[0];
    expect(link).toBeDefined();
  }).toPass({ timeout: 10_000 });
  return link ?? '';
}

test('a resident signs up, waits, gets in once approved, and is out at once when removed', async ({
  page,
  browser,
}, testInfo) => {
  // Its own person for every run, because the database is shared.
  const run = `${testInfo.project.name} ${String(Date.now())}`;
  const name = `Test Resident ${run}`;
  const email = `resident.${run.replace(' ', '.')}@hoa-hub.test`;
  const adminContext = await browser.newContext(testInfo.project.use);
  const admin = await adminContext.newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await admin.getByRole('button', { name: 'Join link' }).click();
  const joinLink = await admin.getByText(/\/join\/[0-9a-f]{32}$/).innerText();

  await page.goto(joinLink);
  await expect(page.getByRole('heading', { name: 'Join Greenfield Village' })).toBeVisible();
  await page.getByLabel('Find your lot').fill('2 14');
  await page.getByRole('radio', { name: 'Phase 2, Lot 14' }).check();
  await page.getByRole('radio', { name: 'Tenant' }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Full name').fill(name);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Ask to join' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  await page.goto(await emailedLink(page, email));
  await expect(page.getByText('Email verified')).toBeVisible();
  await signIn(page, email);
  await expect(page.getByText('Waiting for your HOA to approve you')).toBeVisible();

  await admin.reload();
  const request = admin.getByRole('listitem').filter({ hasText: name });
  await expect(request).toContainText(/Phase 2, Lot 14 · Tenant.*today/);
  await admin.getByRole('button', { name: `Open the request of ${name}` }).click();
  await expect(admin.getByRole('region', { name })).toContainText(/Lot already has \d+ members?/);
  await admin.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByText(`${name} is approved`)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  // On the card of who is signed in. The line about Google names the email too.
  await expect(page.getByText(email, { exact: true })).toBeVisible();

  await openPage(admin, 'Members');
  await admin.getByRole('button', { name: `Open ${name}` }).click();
  await admin.getByRole('button', { name: `Remove ${name}` }).click();
  await admin.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(admin.getByText(`${name} is removed and signed out everywhere`)).toBeVisible();

  // The page they still had open leads to the sign-in page, and that is as far as they get.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome home' })).toBeVisible();
  await signIn(page, email);
  await expect(page.getByRole('alert')).toContainText('Your access has ended');

  await admin.getByRole('link', { name: 'Removed' }).click();
  await admin.getByRole('button', { name: `Open ${name}` }).click();
  await admin.getByRole('button', { name: `Erase details of ${name}` }).click();
  await admin.getByRole('button', { name: 'Erase', exact: true }).click();
  await expect(admin.getByText('The name, email and phone are erased.')).toBeVisible();
  await expect(
    admin.getByRole('region', { name: 'Former resident of Phase 2, Lot 14' }),
  ).toBeVisible();
  await expect(admin.getByText(name)).toHaveCount(0);

  // The audit trail has it all, and no longer knows their name either. Other
  // tests write to the same HOA's trail, so the entry need not be the newest.
  await admin.keyboard.press('Escape');
  await openPage(admin, 'Audit trail');
  await expect(
    admin
      .getByText('erased the name, email and phone of a former resident of Phase 2, Lot 14')
      .first(),
  ).toBeVisible();
  await expect(
    admin.getByText('approved a former resident of Phase 2, Lot 14').first(),
  ).toBeVisible();
  await expect(admin.getByText(name)).toHaveCount(0);
  await adminContext.close();
});

test('a join link that does not exist offers no form', async ({ page }) => {
  await page.goto('/join/no-such-link');

  await expect(page.getByRole('alert')).toContainText('This join link is not valid');
  await expect(page.getByRole('button', { name: 'Next' })).toBeHidden();
});
