import { expect, type Page } from '@playwright/test';

const HOUR = 60 * 60 * 1000;

/** This many hours from now, on a clock in Manila. */
export const inManila = (hours: number): string =>
  new Date(Date.now() + (8 + hours) * HOUR).toISOString().slice(0, 16);

/** What the calendar calls a day: `Friday, December 11, 2026`. */
export const dayName = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'full', timeZone: 'UTC' });

/** Opens a date field on the month of a day. */
export async function openMonth(page: Page, field: string, day: string): Promise<void> {
  await page.getByRole('button', { name: new RegExp(`^${field}`) }).click();
  const sheet = page.getByRole('dialog').last();
  const title = sheet.locator('[aria-live]');
  const wanted = Date.parse(`${day.slice(0, 7)}-01T00:00:00Z`);
  for (;;) {
    const shown = Date.parse(`1 ${await title.innerText()} UTC`);
    if (shown === wanted) {
      return;
    }
    await sheet
      .getByRole('button', { name: shown < wanted ? 'Month after' : 'Month before' })
      .click();
  }
}

/** Picks `2026-12-11`, or `2026-12-11T20:00`, as a person does. */
export async function pickDate(page: Page, field: string, moment: string): Promise<void> {
  const [day = '', time] = moment.split('T');
  await openMonth(page, field, day);
  const sheet = page.getByRole('dialog').last();
  await sheet.getByRole('button', { name: dayName(day) }).click();
  if (time !== undefined) {
    await sheet.getByLabel('Time').fill(time);
    await page.keyboard.press('Escape');
  }
  await expect(page.locator('[aria-live]:visible')).toHaveCount(0);
}

/** From the first step of a new pass, with the visitor filled in, to the pass itself. */
export async function finishPass(
  page: Page,
  { startsIn, hours = 2 }: { startsIn?: number; hours?: number } = {},
): Promise<void> {
  await page.getByRole('button', { name: 'Next' }).click();
  if (hours > 24) {
    await page.getByRole('radio', { name: 'Multi-day (up to 7)' }).check();
  }
  if (startsIn !== undefined) {
    // A start in the minute that is over is refused, and there is one more step to go.
    const left = 60_000 - (Date.now() % 60_000);
    if (startsIn === 0 && left < 10_000) {
      await page.waitForTimeout(left);
    }
    await pickDate(page, 'Starts', inManila(startsIn));
  }
  // The form picked a start by itself.
  const start = await page.locator('input[name="startsAt"]').inputValue();
  const end = new Date(Date.parse(`${start}Z`) + hours * HOUR).toISOString().slice(0, 16);
  await pickDate(page, 'Ends', end);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Create pass' }).click();
}

/** Frees the place, because a member can have 20 active passes and the database is shared. */
export async function cancelPass(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Change or cancel' }).click();
  await page.getByRole('button', { name: 'Cancel pass' }).click();
  await page.getByRole('button', { name: 'Cancel pass' }).click();
  await expect(page.getByRole('heading', { name: 'Pass cancelled' })).toBeVisible();
}
