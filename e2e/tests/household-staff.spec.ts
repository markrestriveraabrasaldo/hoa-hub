import { type Browser, expect, type Page, test } from '@playwright/test';
import { checkCode, goOnDuty, pickId } from './at-the-gate.js';

async function signedIn(browser: Browser, baseURL: string, email: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL })).newPage();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  return page;
}

test('household staff come in on their work days until the resident stops the pass', async ({
  browser,
}, testInfo) => {
  const { baseURL = '' } = testInfo.project.use;
  const name = `Helper ${testInfo.project.name} ${String(Date.now())}`;
  const member = await signedIn(browser, baseURL, 'juan.cruz@hoa-hub.test');
  await member.getByRole('link', { name: 'Passes', exact: true }).click();
  await member.getByRole('link', { name: 'New pass' }).click();
  await member.getByLabel('Visitor’s name').fill(name);
  await member.getByRole('radio', { name: /^Household staff/ }).check();
  await member.getByRole('button', { name: 'Next' }).click();
  // Every day and all day, so that the test works whenever it runs.
  await member.getByRole('checkbox', { name: 'Sun' }).check();
  await member.getByLabel('From').fill('00:00');
  await member.getByLabel('To', { exact: true }).fill('23:59');
  await member.getByRole('button', { name: 'Send for approval' }).click();
  await expect(member.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();

  const admin = await signedIn(browser, baseURL, 'maria.lim@hoa-hub.test');
  await admin.getByRole('link', { name: 'Gate passes' }).click();
  await admin.getByRole('button', { name: `Open the pass of ${name}` }).click();
  await expect(admin.getByRole('region', { name: 'Gate pass' })).toContainText('Every day');
  await admin.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByRole('button', { name: `Open the pass of ${name}` })).toBeHidden();

  await member.reload();
  await expect(member.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
  const code = await member.getByText(/^[2-9A-Z]{4} [2-9A-Z]{4}$/).innerText();
  await member.getByRole('button', { name: 'Pause or stop' }).click();
  await member.getByRole('button', { name: 'Pause pass' }).click();
  await expect(member.getByRole('heading', { name: 'Pass paused' })).toBeVisible();

  const guard = await signedIn(browser, baseURL, 'rico.santos@hoa-hub.test');
  await goOnDuty(guard, 'North Gate');
  await checkCode(guard, code);
  await expect(guard.getByText('The resident paused this pass.')).toBeVisible();
  await guard.getByRole('button', { name: 'Scan next' }).click();

  await member.getByRole('button', { name: 'Pause or stop' }).click();
  await member.getByRole('button', { name: 'Turn on again' }).click();
  await expect(member.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
  await checkCode(guard, code);
  await expect(guard.getByText(/is one of the work days$/)).toBeVisible();
  await pickId(guard, 1, 'National ID');
  await guard.getByRole('checkbox', { name: /name/i }).check();
  await guard.getByRole('button', { name: /^Check in/ }).click();
  await expect(guard.getByText(/^Checked in/).first()).toBeVisible();

  await member.reload();
  await member.getByRole('button', { name: 'Days they came' }).click();
  await expect(member.getByText(/to still in$/)).toBeVisible();
  await member.reload();
  await member.getByRole('button', { name: 'Pause or stop' }).click();
  await member.getByRole('button', { name: 'Stop pass' }).click();
  await member.getByRole('button', { name: 'Stop pass' }).click();
  await expect(member.getByRole('heading', { name: 'Pass cancelled' })).toBeVisible();

  // Whoever is inside can still leave.
  await guard.getByRole('button', { name: 'Scan next' }).click();
  await checkCode(guard, code);
  await guard.getByRole('button', { name: 'Check out' }).click();
  await expect(guard.getByText(/^Checked out/).first()).toBeVisible();
});
