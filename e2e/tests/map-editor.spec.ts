import { type Browser, expect, type Page, test } from '@playwright/test';

// The street map is outside our control, so this test answers in its place (TEST-6).
const STREET_MAP = 'https://tiles.openfreemap.org/**';

// The phone and the desktop run side by side, and one person edits a map at a
// time, so each has its own HOA.
const ADMINS = { phone: 'maria.lim@hoa-hub.test', desktop: 'liza.tan@hoa-hub.test' };

/** Taps or clicks the map, at a part of its width and height. */
async function touchMap(page: Page, across: number, down: number, hasTouch: boolean) {
  const box = await page.getByRole('region', { name: 'Map draft' }).boundingBox();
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

  // They are in the list that opens from the button on the map, which is there while there are any.
  const toFix = page.getByRole('button', { name: /^\d+ to fix$/ });
  const countToFix = async () => {
    await expect(page.getByRole('button', { name: /^Lots/ })).toBeVisible();
    return (await toFix.isVisible()) ? Number.parseInt(await toFix.innerText(), 10) : 0;
  };

  await openEditor(page, project.name);
  const before = await countToFix();

  await page.getByRole('button', { name: 'Trace lot' }).click();
  for (const [across, down] of [
    [0.55, 0.7],
    [0.75, 0.7],
    [0.75, 0.82],
    [0.55, 0.82],
    [0.35, 0.9],
  ] as const) {
    await touchMap(page, across, down, hasTouch);
  }
  await expect(page.getByText('5 corners')).toBeVisible();
  await page.getByRole('button', { name: 'Undo corner' }).click();
  await expect(page.getByText('4 corners')).toBeVisible();
  await page.getByRole('button', { name: 'Finish lot' }).click();
  await expect(toFix).toHaveText(`${String(before + 1)} to fix`);
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Add place' }).click();
  await touchMap(page, 0.25, 0.75, hasTouch);
  await page.getByLabel('Name', { exact: true }).fill('Garden');
  await expect(saved).toBeVisible();
  await takeOffTheMap(page);
  await expect(saved).toBeVisible();

  await page.reload();
  await expect(toFix).toHaveText(`${String(before + 1)} to fix`);
  await toFix.click();

  // Taking it off leaves the map as it was, for the next run.
  await shapesWithoutALot.last().click();
  await takeOffTheMap(page);
  await expect.poll(countToFix).toBe(before);
  await expect(saved).toBeVisible();
});

test('an admin splits a block into lots, and undoes it in one step', async ({ page, hasTouch }, {
  project,
}) => {
  await openEditor(page, project.name);
  // Such as "2 of 14 lots on the map.", on a phone as well as on a computer.
  const count = page.getByText(/^\d+ of \d+ lots on the map\.$/);
  const numbers = async () => (await count.innerText()).match(/\d+/g)?.map(Number) ?? [];
  const [onMap = 0, listed = 0] = await numbers();
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeDisabled();

  await page.getByRole('button', { name: 'Split block' }).click();
  for (const [across, down] of [
    [0.15, 0.72],
    [0.75, 0.72],
    [0.75, 0.85],
    [0.15, 0.85],
  ] as const) {
    await touchMap(page, across, down, hasTouch);
  }
  await expect(page.getByLabel('Lots in each row')).toBeVisible();
  // It asks how to number them only while the lot list has lots that are not on the map.
  const numbering = page.getByLabel('Number the lots');
  if (await numbering.isVisible()) {
    await numbering.selectOption('By block and lot number');
  }
  await page.getByLabel('Block', { exact: true }).fill('Block 99');
  await page.getByLabel('First lot number').fill('1');
  await page.getByRole('radio', { name: 'Odd and even' }).check();
  await expect(page.getByText(/^From Block 99, Lot 1 to Block 99, Lot 20\./)).toBeVisible();
  const add = page.getByRole('button', { name: 'Add 20 lots' });
  await expect(add).toBeVisible();
  // An HOA with phases is asked which one the lots are in, only while they are new.
  const area = page.getByLabel('Village or phase of the new lots');
  if (await area.isVisible()) {
    await area.selectOption({ index: 1 });
  }
  await add.click();
  await expect(page.getByText('All changes are saved.')).toBeVisible();
  await expect(undo).toBeEnabled();

  await undo.click();
  await expect(undo).toBeDisabled();
  // The new lots stay on the lot list. When this runs again, they are there from the start.
  const [onMapAgain = 0, listedAgain = 0] = await numbers();
  expect(onMapAgain).toBe(onMap);
  expect([listed, listed + 20]).toContain(listedAgain);
  await expect(page.getByText('All changes are saved.')).toBeVisible();
});

test('an admin copies a lot to its side, again and again, and undoes it', async ({
  page,
  hasTouch,
}, { project }) => {
  await openEditor(page, project.name);
  const undo = page.getByRole('button', { name: 'Undo' });
  await page.getByRole('button', { name: 'Trace lot' }).click();
  for (const [across, down] of [
    [0.45, 0.7],
    [0.55, 0.7],
    [0.55, 0.8],
    [0.45, 0.8],
  ] as const) {
    await touchMap(page, across, down, hasTouch);
  }
  await page.getByRole('button', { name: 'Finish lot' }).click();
  await page.getByRole('button', { name: 'Copy this lot' }).click();
  const next = page.getByLabel('The next copy is');
  const count = page.getByText(/^\d+ of \d+ lots on the map\.$/);
  const before = Number.parseInt(await count.innerText(), 10);

  const east = page.getByRole('button', { name: 'Put the copy on the east side' });
  const west = page.getByRole('button', { name: 'Put the copy on the west side' });
  await expect(west).toBeVisible();
  await next.selectOption({ index: 0 });
  await east.click();
  // The lot it came from is on that side now.
  await expect(west).toBeHidden();
  await expect(count).toHaveText(new RegExp(`^${String(before + 1)} of`));
  await next.selectOption({ index: 0 });
  await east.press('Enter');
  await expect(count).toHaveText(new RegExp(`^${String(before + 2)} of`));
  // The same button moved on, so the keyboard can press it again.
  await expect(east).toBeFocused();
  await expect(page.getByText('All changes are saved.')).toBeVisible();

  await undo.click();
  await undo.click();
  await expect(count).toHaveText(new RegExp(`^${String(before)} of`));
  await page.getByRole('button', { name: 'Done copying' }).click();
  await takeOffTheMap(page);
  await expect(page.getByText('All changes are saved.')).toBeVisible();
});

test('the map fills the page and keeps its size, whatever is open', async ({ page }, {
  project,
}) => {
  await openEditor(page, project.name);
  const map = page.getByRole('region', { name: 'Map draft' });
  const tools = page.getByRole('group', { name: 'Tools' });
  const card = page.getByRole('button', { name: 'Close', exact: true }).locator('../..');
  // The page slides in, and stands still after that.
  let size = await map.boundingBox();
  await expect(async () => {
    const before = size;
    size = await map.boundingBox();
    expect(size).toEqual(before);
  }).toPass({ intervals: [200] });
  const window = page.viewportSize();
  if (size === null || window === null) {
    throw new Error('The map is not on the page.');
  }
  expect(size.width * size.height).toBeGreaterThan(window.width * window.height * 0.45);
  // Nothing to scroll to: the map, the tools and the bar are all in view.
  await expect(tools).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(() => [
      document.documentElement.scrollHeight - innerHeight,
      document.documentElement.scrollWidth - innerWidth,
    ]),
  ).toEqual([0, 0]);

  // Another tool moves the mark, and brings nothing in again.
  await tools.evaluate((element) => {
    element.addEventListener('animationstart', () => {
      element.dataset['came'] = 'again';
    });
  });
  for (const name of ['Drop pin', 'Draw road', 'Trace lot']) {
    await tools.getByRole('button', { name }).click();
    await expect(tools.getByRole('button', { pressed: true })).toHaveText(name);
    expect(await map.boundingBox()).toEqual(size);
  }
  await expect(tools).not.toHaveAttribute('data-came');

  await tools.getByRole('button', { name: /^Lots/ }).click();
  await expect(card).toBeInViewport({ ratio: 1 });
  expect(await map.boundingBox()).toEqual(size);
});

test('a lot that was just drawn is not hidden by its own form', async ({ page, hasTouch }, {
  project,
}) => {
  await openEditor(page, project.name);
  await page.getByRole('button', { name: 'Drop pin' }).click();
  // Low on the map, where the form comes up on a phone.
  await touchMap(page, 0.6, 0.8, hasTouch);
  const form = page.getByRole('combobox', { name: 'Lot' });
  await expect(form).toBeVisible();
  if (project.name === 'phone') {
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Select' }).click();
    // The map moved the lot up, out from under the form, so this place is empty now.
    await touchMap(page, 0.6, 0.8, hasTouch);
    await expect(page.getByText('Tap a lot, a place or a road.')).toBeVisible();
  }
  await expect(form).toBeVisible({ visible: project.name !== 'phone' });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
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
  await page.getByRole('button', { name: 'Versions' }).click();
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

// The people of the two HOAs whose maps this file may change.
const PEOPLE = {
  phone: { member: 'juan.cruz@hoa-hub.test', guard: 'rico.santos@hoa-hub.test' },
  desktop: { member: 'maria.lopez@hoa-hub.test', guard: 'ben.aquino@hoa-hub.test' },
};

/** Signs someone in on a device of their own. */
async function pageOf(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.route(STREET_MAP, (route) => route.abort());
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeHidden();
  return page;
}

async function hoaIdOf(page: Page): Promise<number> {
  const me = await (await page.request.get('/api/auth/me')).text();
  const hoaId = /"hoaId":(\d+)/.exec(me)?.[1];
  if (hoaId === undefined) {
    throw new Error('This person has no HOA.');
  }
  return Number(hoaId);
}

test('a map from its first new lot to the people who use it, and nothing of it for another HOA', async ({
  browser,
  hasTouch,
}, { project }) => {
  test.slow();
  const isPhone = project.name === 'phone';
  const people = isPhone ? PEOPLE.phone : PEOPLE.desktop;
  const lot = `Lot ${project.name} ${String(Date.now())}`;
  const admin = await pageOf(browser, isPhone ? ADMINS.phone : ADMINS.desktop);
  const hoaId = await hoaIdOf(admin);
  const saved = admin.getByText('All changes are saved.');
  const published = admin.getByText(/^Members now see version \d+/);

  await admin.goto('/lots');
  await admin.getByRole('button', { name: 'Add lot' }).click();
  const adding = admin.getByRole('region', { name: 'Add a lot' });
  await adding.getByLabel('Lot name').fill(lot);
  if (isPhone) {
    // Only this HOA's village has phases.
    await adding.getByRole('radio', { name: 'Phase 2' }).check();
  }
  await adding.getByRole('button', { name: 'Add lot' }).click();
  await expect(admin.getByRole('button', { name: `Open ${lot}` })).toBeVisible();

  // The admin traces the lot, and publishes.
  await admin.goto('/map/edit');
  await expect(admin.getByText('Map details unavailable')).toBeVisible();
  // What a run that was cut short left on the map would be in the way.
  await admin.getByRole('button', { name: 'Versions' }).click();
  await expect(admin.getByText(/Members see this one/)).toBeVisible();
  const seeded = admin.getByRole('button', { name: 'Restore version 1', exact: true });
  if (await seeded.isVisible()) {
    await seeded.click();
    await admin.getByRole('button', { name: 'Publish it again' }).click();
    await expect(published).toBeVisible();
    await admin.getByRole('button', { name: 'Edit the map again' }).click();
    await expect(admin.getByText('Map details unavailable')).toBeVisible();
  }
  await admin.getByRole('button', { name: 'Trace lot' }).click();
  for (const [across, down] of [
    [0.55, 0.82],
    [0.75, 0.82],
    [0.75, 0.92],
    [0.55, 0.92],
    [0.55, 0.92],
  ] as const) {
    await touchMap(admin, across, down, hasTouch);
  }
  await admin.getByRole('combobox', { name: 'Lot', exact: true }).selectOption(lot);
  await expect(saved).toBeVisible();
  await admin.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(published).toBeVisible();
  const version = Number(/\d+/.exec((await published.textContent()) ?? '')?.[0]);

  // The member sees their own home, and the new lot.
  const member = await pageOf(browser, people.member);
  await member.goto('/map');
  const memberPanel = member.getByRole('region', { name: 'On the map' });
  await expect(memberPanel.getByText('Your home')).toBeVisible();
  await member.getByRole('combobox', { name: 'Go to a lot' }).selectOption(lot);
  await expect(memberPanel.getByRole('heading', { name: lot })).toBeVisible();

  // The guard finds it, and sees the way.
  const guard = await pageOf(browser, people.guard);
  await guard.goto('/map');
  await guard.getByRole('searchbox', { name: 'Find a lot or a place' }).fill(lot);
  await guard.getByRole('button', { name: lot }).click();
  const guardPanel = guard.getByRole('region', { name: 'On the map' });
  // A phone's map reaches further south, so there the lot is too far from the road for more than the direction.
  await expect(guardPanel.getByText(/(Route|direction) from (North|Main) Gate/)).toBeVisible();

  // The admin sees what it owes.
  await admin.goto('/map/dues');
  await admin.getByRole('combobox', { name: 'Go to a lot' }).selectOption(lot);
  const adminPanel = admin.getByRole('region', { name: 'On the map' });
  await expect(adminPanel.getByRole('link', { name: 'Open this lot’s bills' })).toBeVisible();

  // Someone from hoa-hub changes the map, and the admin can see that they did.
  const support = await pageOf(browser, 'sam.navarro@hoa-hub.test');
  await support.goto(`/hoas/${String(hoaId)}/map/edit`);
  await expect(support.getByText('Map details unavailable')).toBeVisible();
  await support.getByRole('button', { name: 'Add place' }).click();
  await touchMap(support, 0.25, 0.9, hasTouch);
  await support.getByLabel('Name', { exact: true }).fill('Garden');
  await expect(support.getByText('All changes are saved.')).toBeVisible();
  await support.getByRole('link', { name: /^Back to / }).click();
  await admin.goto('/audit-trail');
  // Not always the newest line: other tests write to the same trail.
  await expect(
    admin
      .getByRole('list', { name: 'Audit trail' })
      .getByRole('listitem')
      .filter({ hasText: 'edited the map' })
      .first(),
  ).toBeVisible();

  // The admin brings back the map from before the new lot.
  await admin.goto('/map/edit');
  await admin.getByRole('button', { name: 'Versions' }).click();
  await admin
    .getByRole('button', { name: `Restore version ${String(version - 1)}`, exact: true })
    .click();
  await admin.getByRole('button', { name: 'Publish it again' }).click();
  await expect(published).toBeVisible();
  await member.reload();
  await expect(memberPanel.getByText('Your home')).toBeVisible();
  await expect(member.getByRole('option', { name: lot })).toHaveCount(0);

  // To everyone in another HOA, whatever their role, there is no such map.
  const map = `/api/hoas/${String(hoaId)}/map`;
  const origin = new URL(admin.url()).origin;
  for (const name of ['nora.diaz', 'leo.ramos', 'paolo.reyes']) {
    const { request } = await pageOf(browser, `${name}@hoa-hub.test`);
    const answers = await Promise.all([
      request.get(map),
      request.get(`${map}/dues`),
      request.get(`${map}/lots/${crypto.randomUUID()}/route`),
      request.get(`${map}-editor/versions`),
      request.post(`${map}-editor`, { headers: { origin } }),
    ]);
    // "Not allowed" is for a role that could not do this in its own HOA either.
    const refusals = answers.map((answer) => answer.status());
    expect(refusals[0]).toBe(404);
    expect(refusals.filter((status) => status !== 404 && status !== 403)).toEqual([]);
  }
});
