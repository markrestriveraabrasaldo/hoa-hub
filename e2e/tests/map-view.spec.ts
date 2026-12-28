import { expect, type Page, test } from '@playwright/test';

// The street map is outside our control, so these tests answer in its place (TEST-6).
const STREET_MAP = 'https://tiles.openfreemap.org/**';

/** Signs in and opens the map from the menu. This HOA's map is not changed by any test. */
async function openMap(page: Page, email: string) {
  await page.route(STREET_MAP, (route) => route.abort());
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  // The note about the street map shows once the map itself is up.
  await expect(page.getByText('Map details unavailable')).toBeVisible();
}

test('a member sees their home, and what they tap', async ({ page, hasTouch }) => {
  await openMap(page, 'paolo.reyes@hoa-hub.test');
  const panel = page.getByRole('region', { name: 'On the map' });
  await expect(panel.getByRole('heading', { name: 'Block 1, Lot 1', exact: true })).toBeVisible();
  await expect(panel.getByText('Your home')).toBeVisible();
  await expect(panel).toBeInViewport({ ratio: 1 });

  // The map opens on their home, in the middle and with room around it.
  const map = page.getByRole('region', { name: 'HOA map' });
  const area = await map.boundingBox();
  const home = await page.locator('.maplibregl-marker', { hasText: 'Your home' }).boundingBox();
  if (area === null || home === null) {
    throw new Error('The home is not on the map.');
  }
  expect(Math.abs(home.x + home.width / 2 - (area.x + area.width / 2))).toBeLessThan(5);
  const park = page.getByRole('button', { name: 'Park' });
  await expect(park).not.toBeInViewport();

  // The label is over the home, so the lots beside it are below and to the right.
  const [x, y] = [home.x + home.width / 2 + 40, home.y + home.height + 12];
  await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await expect(panel.getByRole('heading', { name: /^Block 1, Lot \d+$/ })).not.toHaveText(
    'Block 1, Lot 1',
  );
  await expect(panel.getByText('Your home')).toBeHidden();

  await expect(async () => {
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await expect(park).toBeInViewport({ timeout: 700 });
  }).toPass();
  await park.click();
  await expect(panel.getByRole('heading', { name: 'Park' })).toBeVisible();

  await page.getByRole('combobox', { name: 'Go to a lot' }).selectOption('Block 1, Lot 1');
  await panel.getByRole('link', { name: 'View my bills' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();
});
