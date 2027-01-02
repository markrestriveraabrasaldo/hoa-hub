import { expect, type Locator, type Page, test } from '@playwright/test';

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

  // The map opens on their home, with room around it for what lies on the map.
  const map = page.getByRole('region', { name: 'HOA map' });
  const area = await map.boundingBox();
  const home = await page.locator('.maplibregl-marker', { hasText: 'Your home' }).boundingBox();
  if (area === null || home === null) {
    throw new Error('The home is not on the map.');
  }
  const middle = (home.x + home.width / 2 - area.x) / area.width;
  expect(middle).toBeGreaterThan(0.3);
  expect(middle).toBeLessThan(0.8);
  const park = page.getByRole('button', { name: 'Park' });
  await expect(park).not.toBeInViewport();

  // The label is over the home, so the lots beside it are below and to the right.
  const [x, y] = [home.x + home.width / 2 + 40, home.y + home.height + 12];
  await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await expect(panel.getByRole('heading', { name: /^Block 1, Lot \d+$/ })).not.toHaveText(
    'Block 1, Lot 1',
  );
  await expect(panel.getByText('Your home')).toBeHidden();

  await page.getByRole('button', { name: 'Whole village' }).click();
  await expect(park).toBeInViewport();
  await park.click();
  await expect(panel.getByRole('heading', { name: 'Park' })).toBeVisible();

  await page.getByRole('combobox', { name: 'Go to a lot' }).selectOption('Block 1, Lot 1');
  await panel.getByRole('link', { name: 'View my bills' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();
});

test('an admin sees the dues of each lot, and who lives in one', async ({ page }) => {
  await openMap(page, 'nora.diaz@hoa-hub.test');
  // On a phone + and − are out of sight, and still there for a keyboard or a screen reader.
  await page.getByRole('button', { name: 'Zoom in' }).press('Enter');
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
  // In the map, nothing moved.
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
  await page.getByRole('searchbox', { name: 'Find a lot or a place' }).fill('38 22');
  await page.getByRole('button', { name: 'Block 38, Lot 22' }).click();

  const panel = page.getByRole('region', { name: 'On the map' });
  await expect(panel.getByRole('heading', { name: 'Block 38, Lot 22' })).toBeVisible();
  await expect(panel.getByText('Route from Main Gate')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Main Gate' })).toBeInViewport();

  await page.reload();
  await expect(panel.getByText('Route from Main Gate')).toBeVisible();
});

/** In the made-up village of Two Thousand Lots. */
const AT_THE_VILLAGE = { latitude: 15.18, longitude: 120.742, accuracy: 6 };

/** Waits until something on the map stays in one place. */
async function standsStill(what: Locator) {
  let before = await what.boundingBox();
  await expect(async () => {
    const now = await what.boundingBox();
    const last = before;
    before = now;
    expect(now).not.toBeNull();
    expect(now).toEqual(last);
  }).toPass();
}

test('fingers zoom the map on a phone, and buttons do on a computer', async ({
  page,
  hasTouch,
}) => {
  await openMap(page, 'paolo.reyes@hoa-hub.test');
  const closer = page.getByRole('button', { name: 'Zoom in' });
  const away = page.getByRole('button', { name: 'Zoom out' });
  const park = page.getByRole('button', { name: 'Park', exact: true });
  await expect(park).not.toBeInViewport();

  if (!hasTouch) {
    await closer.click();
    await expect(async () => {
      await away.click();
      await expect(park).toBeInViewport({ timeout: 700 });
    }).toPass();
    return;
  }

  // What is left of them is one dot, and that is cut off.
  await expect(page.locator('div', { has: closer }).last()).toHaveCSS('width', '1px');

  const browser = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number][]) =>
    browser.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const area = await page.getByRole('region', { name: 'HOA map' }).boundingBox();
  if (area === null) {
    throw new Error('The map is not on the page.');
  }
  const [x, y] = [area.x + area.width / 2, area.y + area.height / 2];
  const home = page.locator('.maplibregl-marker', { hasText: 'Your home' });
  /** How far the home is from the middle, which grows as the map comes closer. */
  const reach = async () => {
    const box = await home.boundingBox();
    return box === null ? 0 : Math.hypot(box.x + box.width / 2 - x, box.y + box.height - y);
  };

  // One finger is enough to come closer: two quick taps.
  const before = await reach();
  for (let tap = 0; tap < 2; tap += 1) {
    await touch('touchStart', [x, y]);
    await touch('touchEnd');
  }
  await expect.poll(reach).toBeGreaterThan(before * 1.5);

  // Two fingers that come together lead away from it.
  const near = await reach();
  await touch('touchStart', [x - 150, y], [x + 150, y]);
  for (let step = 1; step <= 12; step += 1) {
    await touch('touchMove', [x - 150 + step * 10, y], [x + 150 - step * 10, y]);
  }
  await touch('touchEnd');
  await expect.poll(reach).toBeLessThan(near / 1.5);
});

test('a member sees the whole village, finds a place, and goes back home', async ({
  page,
  hasTouch,
}) => {
  await openMap(page, 'paolo.reyes@hoa-hub.test');
  const park = page.getByRole('button', { name: 'Park', exact: true });
  const home = page.locator('.maplibregl-marker', { hasText: 'Your home' });
  await expect(park).not.toBeInViewport();

  await page.getByRole('button', { name: 'Whole village' }).click();
  await expect(park).toBeInViewport();

  await page.getByRole('searchbox', { name: 'Find a lot or a place' }).fill('park');
  await page
    .getByRole('list', { name: 'Places found' })
    .getByRole('button', { name: /^Park/ })
    .click();
  const panel = page.getByRole('region', { name: 'On the map' });
  await expect(panel.getByRole('heading', { name: 'Park' })).toBeVisible();
  await expect(park).toHaveAttribute('aria-pressed', 'true');
  await expect(home).not.toBeInViewport();

  await page.getByRole('button', { name: 'My home' }).click();
  await expect(home).toBeInViewport();
  await expect(panel.getByText('Your home')).toBeVisible();
  // Nothing that is pressed lies under something else.
  const zoom = hasTouch ? [] : ['Zoom in', 'Zoom out'];
  for (const name of ['Full screen', ...zoom, 'Where am I', 'Whole village']) {
    await page.getByRole('button', { name }).click({ trial: true });
  }
});

test('the map fills the screen, and Escape or the button makes it small again', async ({
  page,
}) => {
  await openMap(page, 'paolo.reyes@hoa-hub.test');
  const map = page.getByRole('region', { name: 'HOA map' });
  const small = await map.boundingBox();
  const window = page.viewportSize();
  // A phone's pixels are not whole ones.
  const size = async () => {
    const box = await map.boundingBox();
    return box === null ? null : { width: Math.round(box.width), height: Math.round(box.height) };
  };

  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(size).toEqual(window);
  await expect(page.getByRole('searchbox', { name: 'Find a lot or a place' })).toBeInViewport();

  await page.keyboard.press('Escape');
  await expect.poll(() => map.boundingBox()).toEqual(small);
  await page.getByRole('button', { name: 'Full screen' }).click();
  await page.getByRole('button', { name: 'Leave full screen' }).click();
  await expect.poll(() => map.boundingBox()).toEqual(small);
});

test('"Where am I" shows a dot that stays in the browser, and goes away again', async ({
  page,
  context,
}) => {
  await openMap(page, 'leo.ramos@hoa-hub.test');
  const gate = page.getByRole('button', { name: 'Main Gate' });
  await standsStill(gate);
  const sent: string[] = [];
  page.on('request', (request) => {
    sent.push(`${request.url()} ${request.postData() ?? ''}`);
  });
  const button = page.getByRole('button', { name: 'Where am I' });
  const dot = page.locator('.maplibregl-user-location-dot');

  // Manila is not near this village.
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 14.5995, longitude: 120.9842 });
  await button.click();
  await expect(page.getByText(/You are not near the village/)).toBeVisible();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(dot).toBeHidden();

  await context.setGeolocation(AT_THE_VILLAGE);
  await button.click();
  await expect(dot).toBeInViewport();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/You are not near the village/)).toBeHidden();
  expect(sent.filter((request) => /14\.59|120\.98/.test(request))).toEqual([]);

  await button.click();
  await expect(dot).toBeHidden();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('"Where am I" says so when the browser does not allow it', async ({ page }) => {
  await openMap(page, 'leo.ramos@hoa-hub.test');

  await page.getByRole('button', { name: 'Where am I' }).click();

  await expect(page.getByText(/could not get your location/)).toBeVisible();
});
