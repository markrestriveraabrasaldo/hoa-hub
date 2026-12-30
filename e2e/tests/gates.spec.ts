import { expect, type Page, test } from '@playwright/test';
import { goOnDuty } from './at-the-gate.js';
import { openPage } from './open-page.js';

// Made up by `pnpm db:seed`, for local use and CI only.
const PASSWORD = 'hoa-hub-local-only';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('an admin puts a guard at a new gate, and the guard goes on duty there', async ({
  browser,
}, testInfo) => {
  // Its own name for every run, because the database is shared.
  const gate = `Gate ${testInfo.project.name} ${String(Date.now())}`;
  const { baseURL } = testInfo.project.use;
  const options = baseURL === undefined ? {} : { baseURL };
  const admin = await (await browser.newContext(options)).newPage();
  await signIn(admin, 'liza.tan@hoa-hub.test');
  await openPage(admin, 'Guards and gates');
  await admin.getByRole('button', { name: 'Add gate' }).click();
  await admin.getByLabel('Gate name').fill(gate);
  await admin.getByRole('checkbox', { name: 'WC Village 3' }).check();
  await admin.getByRole('checkbox', { name: 'Ben Aquino' }).check();
  await admin.getByRole('button', { name: 'Save gate' }).click();
  await expect(admin.getByRole('list', { name: 'Gates' })).toContainText(gate);

  const guard = await (await browser.newContext(options)).newPage();
  await signIn(guard, 'ben.aquino@hoa-hub.test');
  await expect(guard.getByRole('heading', { name: 'Which gate are you at?' })).toBeVisible();
  await goOnDuty(guard, gate);
  await expect(guard.getByText('On duty', { exact: true })).toBeVisible();
  await expect(guard.getByText(gate)).toBeVisible();

  await admin.reload();
  const card = admin.getByRole('listitem').filter({ hasText: gate });
  await expect(card).toContainText('Ben Aquino is on duty');
  await admin.getByRole('button', { name: `Open ${gate}` }).click();
  await admin.getByRole('button', { name: 'Change this gate' }).click();
  await admin.getByRole('checkbox', { name: 'Ben Aquino' }).uncheck();
  await admin.getByRole('button', { name: 'Save gate' }).click();
  await expect(admin.getByRole('button', { name: `Open ${gate}` })).toBeVisible();
  await expect(card).toContainText('No guards yet');
  await guard.reload();
  await expect(guard.getByText('On duty', { exact: true })).toBeHidden();
  await expect(guard.getByText(gate)).toBeHidden();
});
