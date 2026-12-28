import { expect, type Page, test } from '@playwright/test';

// Made up by `pnpm db:seed`, for local use and CI only.
const PASSWORD = 'hoa-hub-local-only';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('a Product Owner creates an HOA and invites its first admin', async ({ page }, testInfo) => {
  // Its own name for every run, because the database is shared.
  const name = `Test HOA ${testInfo.project.name} ${String(Date.now())}`;
  await signIn(page, 'sam.navarro@hoa-hub.test');

  await page.getByRole('link', { name: 'Create HOA' }).click();
  await page.getByLabel('HOA name').fill(name);
  await page.getByLabel('Email').fill('new.admin@hoa-hub.test');
  await page.getByRole('button', { name: 'Create HOA and send invite' }).click();

  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByText(/\/join\/[0-9a-f]{32}$/)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Open invites' })).toContainText(
    'new.admin@hoa-hub.test',
  );
});

test('an HOA Admin adds a lot, finds it and removes it', async ({ page }, testInfo) => {
  const lot = `Lot ${testInfo.project.name} ${String(Date.now())}`;
  await signIn(page, 'maria.lim@hoa-hub.test');
  await page.getByRole('link', { name: 'Lots' }).click();
  await expect(page.getByRole('heading', { name: 'Lots', exact: true })).toBeVisible();
  await expect(page.getByText('Phase 2, Lot 14')).toBeVisible();
  // A lot of the other seeded HOA.
  await expect(page.getByText('Lot 9', { exact: true })).toBeHidden();

  await page.getByLabel('Lot name').fill(lot);
  await page.getByRole('button', { name: 'Add lot' }).click();
  await page.getByLabel('Search lots').fill(lot);
  await expect(page.getByText('Phase 2, Lot 14')).toBeHidden();

  await page.getByRole('button', { name: `Edit ${lot}` }).click();
  await page.getByRole('button', { name: 'Remove lot' }).click();
  await expect(page.getByText('No lot matches your search.')).toBeVisible();
});

test('a member cannot open the pages of an admin or a Product Owner', async ({ page }) => {
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();

  for (const address of ['/hoas', '/lots', '/guards-and-admins', '/requests', '/members']) {
    await page.goto(address);
    await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();
  }
});
