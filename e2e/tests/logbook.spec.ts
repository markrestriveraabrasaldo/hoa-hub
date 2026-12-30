import { expect, test } from '@playwright/test';
import { openPage } from './open-page.js';
import { dayName, inManila, openMonth, pickDate } from './pick-date.js';

test('an admin copies a visit from the paper logbook', async ({ page }, testInfo) => {
  const visitor = `On paper ${testInfo.project.name} ${String(Date.now())}`;
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('maria.lim@hoa-hub.test');
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Gate passes' }).click();
  await page.getByRole('link', { name: 'Log', exact: true }).click();
  await page.getByRole('link', { name: 'Add logbook visit' }).click();

  await page.getByLabel('Visitor’s name').fill(visitor);
  await page.getByLabel('Gate', { exact: true }).selectOption('South Gate');
  await page.getByLabel('Find the lot').fill('3 22');
  await page.getByLabel(/^Phase 3, Lot 22/).check();
  await page.getByRole('button', { name: 'Next' }).click();
  // Eight days later is too late.
  const tooLate = inManila(-8 * 24).slice(0, 10);
  await openMonth(page, 'Came in', tooLate);
  await expect(page.getByRole('button', { name: dayName(tooLate) })).toBeDisabled();
  await page.keyboard.press('Escape');

  await pickDate(page, 'Came in', inManila(-25));
  await pickDate(page, 'Went out', inManila(-24));
  await page.getByRole('button', { name: 'Add visit' }).click();
  await expect(page.getByText('From logbook', { exact: true })).toBeVisible();
  await expect(page.getByText(visitor)).toBeVisible();

  // It is in the gate log of the day they came.
  await page.getByRole('link', { name: 'Gate passes' }).click();
  await page.getByRole('link', { name: 'Log', exact: true }).click();
  await page.getByRole('button', { name: /pick another day$/ }).click();
  const day = dayName(inManila(-25).slice(0, 10));
  const before = page.getByRole('button', { name: 'Month before' });
  // On the first of a month, the day before is on another page of the calendar.
  if (!(await page.getByRole('dialog').getByRole('button', { name: day }).isVisible())) {
    await before.click();
  }
  await page.getByRole('dialog').getByRole('button', { name: day }).click();
  await expect(page.getByRole('listitem').filter({ hasText: visitor })).toContainText(
    'From logbook',
  );

  await openPage(page, 'Audit trail');
  await expect(
    page.getByText(/^Maria Lim added a logbook visit to Phase 3, Lot 22 at South Gate/).first(),
  ).toBeVisible();
  await expect(page.getByText(visitor)).toBeHidden();
});
