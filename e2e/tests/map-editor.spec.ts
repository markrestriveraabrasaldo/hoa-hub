import { expect, type Page, test } from '@playwright/test';

// The street map is outside our control, so this test answers in its place (TEST-6).
const STREET_MAP = 'https://tiles.openfreemap.org/**';

// The phone and the desktop run side by side, and one person edits a map at a
// time, so each has its own HOA.
const ADMINS = { phone: 'maria.lim@hoa-hub.test', desktop: 'liza.tan@hoa-hub.test' };

/** Taps or clicks the map, at a part of its width and height. */
async function touchMap(page: Page, across: number, down: number, hasTouch: boolean) {
  const map = page.getByRole('region', { name: 'Map draft' });
  await map.evaluate((element) => {
    element.scrollIntoView({ block: 'center' });
  });
  const box = await map.boundingBox();
  if (box === null) {
    throw new Error('The map is not on the page.');
  }
  const x = box.x + box.width * across;
  const y = box.y + box.height * down;
  await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
}

async function takeOffTheMap(page: Page) {
  await page.getByRole('button', { name: 'Take off the map' }).click();
  await page.getByRole('button', { name: 'Take it off' }).click();
  await expect(page.getByRole('button', { name: 'Take off the map' })).toBeHidden();
}

test('an admin draws on the map, and it is still there after opening it again', async ({
  page,
  hasTouch,
}, { project }) => {
  await page.route(STREET_MAP, (route) => route.abort());
  const shapesWithoutALot = page.getByRole('button', { name: /^Shape \d+: pick its lot$/ });
  const saved = page.getByText('All changes are saved.');

  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(project.name === 'phone' ? ADMINS.phone : ADMINS.desktop);
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  // The note about the street map shows once the map itself is up.
  await expect(page.getByText('Map details unavailable')).toBeVisible();
  const before = await shapesWithoutALot.count();

  await page.getByRole('button', { name: 'Trace lot' }).click();
  for (const [across, down] of [
    [0.55, 0.7],
    [0.75, 0.7],
    [0.75, 0.82],
    [0.55, 0.82],
    [0.55, 0.82],
  ] as const) {
    await touchMap(page, across, down, hasTouch);
  }
  await expect(shapesWithoutALot).toHaveCount(before + 1);

  await page.getByRole('button', { name: 'Add place' }).click();
  await touchMap(page, 0.25, 0.75, hasTouch);
  await page.getByLabel('Name', { exact: true }).fill('Garden');
  await expect(saved).toBeVisible();
  await takeOffTheMap(page);
  await expect(saved).toBeVisible();

  await page.reload();
  await expect(shapesWithoutALot).toHaveCount(before + 1);

  // Taking it off leaves the map as it was, for the next run.
  await shapesWithoutALot.last().click();
  await takeOffTheMap(page);
  await expect(shapesWithoutALot).toHaveCount(before);
  await expect(saved).toBeVisible();
});
