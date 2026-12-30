import { expect, test } from '@playwright/test';
import { dayName, inManila } from './pick-date.js';

test('the calendar is in view, also after it grew', async ({ page, isMobile }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('maria.lim@hoa-hub.test');
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await page.goto('/logbook');
  await page.getByLabel('Visitor’s name').fill('Lito Garcia');
  await page.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Next' }).click();
  const field = page.getByRole('button', { name: /^Came in/ });
  await field.click();
  const sheet = page.getByRole('dialog');
  // A time comes under the calendar once there is a day.
  await sheet.getByRole('button', { name: dayName(inManila(0).slice(0, 10)) }).click();
  await expect(sheet.getByLabel('Time')).toBeVisible();

  const height = page.viewportSize()?.height ?? 0;
  await expect
    .poll(async () => {
      const { y, height: tall } = (await sheet.boundingBox()) ?? { y: -1, height: 0 };
      return y >= 0 && y + tall <= height + 0.5;
    })
    .toBe(true);
  if (isMobile) {
    // From below, as wide as the phone.
    expect((await sheet.boundingBox())?.x).toBe(0);
  }
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(field).toBeFocused();
});
