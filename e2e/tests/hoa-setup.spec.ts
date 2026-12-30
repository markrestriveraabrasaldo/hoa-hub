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

test('a Product Owner sets up a village, creates its HOA and invites its first admin', async ({
  page,
}, testInfo) => {
  // Its own name for every run, because the database is shared.
  const name = `Test HOA ${testInfo.project.name} ${String(Date.now())}`;
  await signIn(page, 'sam.navarro@hoa-hub.test');

  const village = `Village ${testInfo.project.name} ${String(Date.now())}`;
  await page.getByRole('link', { name: 'Estates and areas' }).click();
  await page.getByRole('button', { name: 'New village' }).click();
  await page.getByLabel('Village name').fill(village);
  await page.getByRole('button', { name: 'Create village' }).click();
  await page.getByRole('button', { name: `Open ${village}` }).click();
  await page.getByRole('button', { name: `Add phase to ${village}` }).click();
  await page.getByLabel('Phase name').fill('Phase 1');
  await page.getByRole('button', { name: 'Create phase' }).click();
  await expect(page.getByRole('list', { name: `Phases of ${village}` })).toContainText('Phase 1');
  // On a phone the open village lies over the tabs.
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'HOAs' }).click();
  await page.getByRole('link', { name: 'Create HOA' }).click();
  await page.getByLabel('HOA name').fill(name);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Find a village or phase').fill(village);
  await page.getByLabel(village, { exact: true }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Email of the first HOA Admin').fill('new.admin@hoa-hub.test');
  await page.getByRole('button', { name: 'Create HOA and send invite' }).click();

  const opened = page.getByRole('region', { name });
  await expect(opened.getByRole('list', { name: 'Open invites' })).toContainText(
    'new.admin@hoa-hub.test',
  );
  await opened.getByRole('button', { name: 'Areas it owns' }).click();
  await expect(page.getByRole('list', { name: 'Areas it owns' })).toContainText(village);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Join link' }).click();
  await expect(page.getByText(/\/join\/[0-9a-f]{32}$/)).toBeVisible();
});

test('an HOA Admin adds a lot, finds it and removes it', async ({ page }, testInfo) => {
  const lot = `Lot ${testInfo.project.name} ${String(Date.now())}`;
  await signIn(page, 'maria.lim@hoa-hub.test');
  await openPage(page, 'Lots');
  await expect(page.getByRole('heading', { name: 'Lots', exact: true })).toBeVisible();
  const lot14 = page.getByRole('button', { name: 'Open Phase 2, Lot 14' });
  await expect(lot14).toBeVisible();
  // A lot of the other seeded HOA.
  await expect(page.getByRole('button', { name: 'Open Lot 9', exact: true })).toBeHidden();

  await page.getByRole('button', { name: 'Add lot' }).click();
  const adding = page.getByRole('region', { name: 'Add a lot' });
  await adding.getByLabel('Lot name').fill(lot);
  await adding.getByRole('radio', { name: 'Phase 2' }).check();
  await adding.getByRole('button', { name: 'Add lot' }).click();
  await expect(adding.getByText(`${lot} is on the list.`)).toBeVisible();
  // On a phone it lies over the page.
  await page.keyboard.press('Escape');
  await page.getByLabel('Search lots').fill(lot);
  await expect(lot14).toBeHidden();

  await page.getByRole('button', { name: `Open ${lot}` }).click();
  await page.getByRole('button', { name: 'Remove lot' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByText('No lot matches your search.')).toBeVisible();
});

test('a member cannot open the pages of an admin or a Product Owner', async ({ page }) => {
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();

  for (const address of [
    '/hoas',
    '/estates',
    '/lots',
    '/guards-and-admins',
    '/requests',
    '/members',
    '/members/removed',
    '/guards-and-admins/people',
  ]) {
    await page.goto(address);
    await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();
  }
});
