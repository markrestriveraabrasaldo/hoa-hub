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

test('an admin sees the dues of each lot, and who lives in one', async ({ page }) => {
  await openMap(page, 'nora.diaz@hoa-hub.test');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const gate = page.getByRole('button', { name: 'Main Gate' });
  // The map is still once the gate stays in one place.
  let before = await gate.boundingBox();
  await expect(async () => {
    const now = await gate.boundingBox();
    const last = before;
    before = now;
    expect(now).toEqual(last);
  }).toPass();

  await page.getByRole('link', { name: 'Dues view' }).click();
  await expect(page.getByRole('list', { name: 'What the colors mean' })).toContainText('Overdue');
  // The legend moves the map down the page. In the map, nothing moved.
  expect((await gate.boundingBox())?.x).toBe(before?.x);

  await page.getByRole('combobox', { name: 'Go to a lot' }).selectOption('Block 1, Lot 1');
  const panel = page.getByRole('region', { name: 'On the map' });
  await expect(panel.getByText('Paid up')).toBeVisible();
  await expect(panel.getByText('Paolo Reyes')).toBeVisible();
  await expect(panel.getByText('₱0.00')).toBeVisible();

  await panel.getByRole('link', { name: 'Open this lot’s bills' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Block 1, Lot 1' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('list', { name: 'What the colors mean' })).toBeVisible();
});

test('a guard finds a lot, and sees the way from the main gate', async ({ page }) => {
  await openMap(page, 'leo.ramos@hoa-hub.test');
  await page.getByRole('searchbox', { name: 'Find a lot' }).fill('38 22');
  await page.getByRole('button', { name: 'Block 38, Lot 22' }).click();

  const panel = page.getByRole('region', { name: 'On the map' });
  await expect(panel.getByRole('heading', { name: 'Block 38, Lot 22' })).toBeVisible();
  await expect(panel.getByText('Route from Main Gate')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Main Gate' })).toBeInViewport();

  await page.reload();
  await expect(panel.getByText('Route from Main Gate')).toBeVisible();
});

test('a visitor sees the way to one lot, without signing in', async ({ page }) => {
  await page.route(STREET_MAP, (route) => route.abort());
  // Gate passes do not exist yet, so no real link opens this. The answer here is made up.
  const from = [120.735, 15.205];
  const to = [120.737, 15.206];
  await page.route('**/api/visitor-map', (route) =>
    route.fulfill({
      json: {
        map: {
          gate: { name: 'North Gate', shape: { type: 'Point', coordinates: from } },
          lot: { name: 'Block 5, Lot 12', shape: { type: 'Point', coordinates: to } },
          route: {
            kind: 'along_roads',
            line: { type: 'LineString', coordinates: [from, [120.737, 15.205], to] },
          },
        },
      },
    }),
  );
  await page.goto('/visit#token=made-up-token');

  await expect(page.getByRole('heading', { name: 'How to get there' })).toBeVisible();
  await expect(page.getByText('Map details unavailable')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Map of the way' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'North Gate' })).toBeInViewport();
});

test('no visitor link works before gate passes exist', async ({ page }) => {
  await page.goto('/visit#token=made-up-token');

  await expect(page.getByRole('heading', { name: 'This link has expired' })).toBeVisible();
});
