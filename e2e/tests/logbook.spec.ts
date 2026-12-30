import { expect, test } from '@playwright/test';
import { openPage } from './open-page.js';

/** This many hours ago, on a clock in Manila. */
const inManila = (ago: number): string =>
  new Date(Date.now() + (8 - ago) * 60 * 60 * 1000).toISOString().slice(0, 16);

test('an admin copies a visit from the paper logbook', async ({ page }, testInfo) => {
  const visitor = `On paper ${testInfo.project.name} ${String(Date.now())}`;
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('maria.lim@hoa-hub.test');
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Gate passes' }).click();
  await page.getByRole('link', { name: 'Gate log' }).click();
  await page.getByRole('link', { name: 'Add logbook visit' }).click();

  await page.getByLabel('Visitor’s name').fill(visitor);
  await page.getByLabel('Gate', { exact: true }).selectOption('South Gate');
  await page.getByLabel('Find the lot').fill('3 22');
  await page.getByLabel(/^Phase 3, Lot 22/).check();
  await page.getByLabel('Came in').fill(inManila(8 * 24));
  await page.getByRole('button', { name: 'Add visit' }).click();
  await expect(page.getByText('Visits can be added up to 7 days later.')).toBeVisible();

  await page.getByLabel('Came in').fill(inManila(25));
  await page.getByLabel('Left (optional)').fill(inManila(24));
  await page.getByRole('button', { name: 'Add visit' }).click();
  await expect(page.getByText('From logbook', { exact: true })).toBeVisible();
  await expect(page.getByText(visitor)).toBeVisible();

  // It is in the gate log of the day they came.
  await page.getByRole('link', { name: 'Gate passes' }).click();
  await page.getByRole('link', { name: 'Gate log' }).click();
  await page.getByLabel(/^Day/).fill(inManila(25).slice(0, 10));
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: visitor })).toContainText(
    'From logbook',
  );

  await openPage(page, 'Audit trail');
  await expect(
    page.getByText(/^Maria Lim added a logbook visit to Phase 3, Lot 22 at South Gate/).first(),
  ).toBeVisible();
  await expect(page.getByText(visitor)).toBeHidden();
});
