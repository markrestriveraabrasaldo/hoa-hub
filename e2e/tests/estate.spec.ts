import { expect, type Page, test } from '@playwright/test';

// Made up by `pnpm db:seed`, for local use and CI only.
const PASSWORD = 'hoa-hub-local-only';

test('a Product Owner sets up an estate and invites its first Estate Admin', async ({
  page,
}, testInfo) => {
  // Its own name for every run, because the database is shared.
  const run = `${testInfo.project.name} ${String(Date.now())}`;
  const estate = `Estate ${run}`;
  await signIn(page, 'sam.navarro@hoa-hub.test');
  await page.getByRole('link', { name: 'Estates and areas' }).click();
  await page.getByRole('button', { name: 'New estate' }).click();
  await page.getByLabel('Estate name').fill(estate);
  await page.getByRole('button', { name: 'Create estate' }).click();
  await page.getByRole('button', { name: `Add village to ${estate}` }).click();
  await page.getByLabel('Village name').fill(`Aspen ${run}`);
  await page.getByRole('button', { name: 'Create village' }).click();
  await expect(page.getByRole('list', { name: `Villages, ${estate}` })).toContainText('Aspen');

  const email = `rosa.${String(Date.now())}@hoa-hub.test`;
  await page.getByRole('button', { name: `Invite an Estate Admin to ${estate}` }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send invite' }).click();

  await expect(page.getByLabel('Email')).toBeHidden();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
});

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
