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

/** Signs in the admin whose map this run may change, and opens the editor. */
async function openEditor(page: Page, project: string) {
  await page.route(STREET_MAP, (route) => route.abort());
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(project === 'phone' ? ADMINS.phone : ADMINS.desktop);
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await page.getByRole('link', { name: 'Edit map' }).click();
  // The note about the street map shows once the map itself is up.
  await expect(page.getByText('Map details unavailable')).toBeVisible();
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
  const shapesWithoutALot = page.getByRole('button', { name: /^Shape \d+: pick its lot$/ });
  const saved = page.getByText('All changes are saved.');

  await openEditor(page, project.name);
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

test('an admin splits a block into lots, and undoes it in one step', async ({ page, hasTouch }, {
  project,
}) => {
  await openEditor(page, project.name);
  const notOnMap = page.getByRole('heading', { name: /^Not on map/ });
  const before = await notOnMap.textContent();
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeDisabled();

  await page.getByRole('button', { name: 'Split block' }).click();
  for (const [across, down] of [
    [0.15, 0.72],
    [0.75, 0.72],
    [0.75, 0.85],
    [0.15, 0.85],
    [0.15, 0.85],
  ] as const) {
    await touchMap(page, across, down, hasTouch);
  }
  await page.getByRole('button', { name: 'Add 20 lots' }).click();
  await expect(page.getByText('All changes are saved.')).toBeVisible();
  await expect(undo).toBeEnabled();

  await undo.click();
  await expect(undo).toBeDisabled();
  await expect(notOnMap).toHaveText(before ?? '');
  await expect(page.getByText('All changes are saved.')).toBeVisible();
});

test('an admin publishes the map, and brings the version before it back', async ({ page }, {
  project,
}) => {
  await openEditor(page, project.name);
  const published = page.getByText(/^Members now see version \d+/);

  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(published).toBeVisible();
  const number = Number(/\d+/.exec((await published.textContent()) ?? '')?.[0]);
  await page.getByRole('button', { name: 'Edit the map again' }).click();
  await expect(page.getByText(/Members see this one/)).toBeVisible();

  const earlier = `Restore version ${String(number - 1)}`;
  await page.getByRole('button', { name: earlier, exact: true }).click();
  await page.getByRole('button', { name: 'Publish it again' }).click();
  await expect(published).toContainText(
    `Members now see version ${String(number + 1)}, which is version ${String(number - 1)} again`,
  );
});

test('an admin lines up a plan image, and it is still there after opening it again', async ({
  page,
}, { project }) => {
  const saved = page.getByText('All changes are saved.');
  const opacity = page.getByRole('slider', { name: /Plan opacity/ });
  const middle = page.getByTitle('Move the plan');
  await openEditor(page, project.name);
  await page.getByRole('button', { name: 'Plan image' }).click();
  // The seed has a plan. It goes first, so that what follows is about the new one.
  const takeOff = page.getByRole('button', { name: 'Take off the plan' });
  if (await takeOff.isVisible()) {
    await takeOff.click();
    await page.getByRole('button', { name: 'Take it off' }).click();
  }
  // A picture of the page will do for a plan.
  await page.getByLabel('Add your plan').setInputFiles({
    name: 'plan.png',
    mimeType: 'image/png',
    buffer: await page.screenshot(),
  });
  await expect(opacity).toHaveValue('60');
  await middle.scrollIntoViewIfNeeded();
  const before = await middle.boundingBox();
  if (before === null) {
    throw new Error('The plan has no handle to move it.');
  }

  const [x, y] = [before.x + before.width / 2, before.y + before.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 30, { steps: 4 });
  await page.mouse.up();
  await opacity.fill('30');
  await expect(saved).toBeVisible();
  const moved = await middle.boundingBox();
  expect(moved?.x).toBeCloseTo(before.x + 40, -1);

  await page.reload();
  await page.getByRole('button', { name: 'Plan image' }).click();
  await expect(opacity).toHaveValue('30');
  await expect(middle).toBeVisible();
  await expect(page.getByText('The plan image could not be shown.')).toBeHidden();

  await takeOff.click();
  await page.getByRole('button', { name: 'Take it off' }).click();
  await expect(middle).toBeHidden();
  await expect(saved).toBeVisible();
});

test('the location button moves the map only, and tells hoa-hub nothing', async ({
  page,
  context,
}, { project }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 14.5995, longitude: 120.9842 });
  await openEditor(page, project.name);
  const sent: string[] = [];
  page.on('request', (request) => {
    sent.push(`${request.url()} ${request.postData() ?? ''}`);
  });

  await page.getByRole('button', { name: 'Find my location' }).click();

  await expect(page.locator('.maplibregl-user-location-dot')).toBeInViewport();
  await expect(page.getByText('All changes are saved.')).toBeVisible();
  expect(sent.filter((request) => request.includes('14.59'))).toEqual([]);
});

test('the location button says so when the browser does not allow it', async ({
  page,
  context,
  hasTouch,
}, { project }) => {
  // None are given, so the browser refuses without asking.
  await context.grantPermissions([]);
  await openEditor(page, project.name);
  const button = page.getByRole('button', { name: 'Location not available' });
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  if (box === null) {
    throw new Error('The location button is not on the map.');
  }

  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));

  await expect(page.getByText(/We could not get your location/)).toBeVisible();
});
