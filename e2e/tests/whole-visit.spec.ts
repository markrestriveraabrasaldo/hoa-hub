import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** This many hours from now, on a clock in Manila. */
const inManila = (hours: number): string =>
  new Date(Date.now() + (8 + hours) * 60 * 60 * 1000).toISOString().slice(0, 16);

/** A pass for two people, for two hours. The page of the new pass stays open. */
async function makePass(
  member: Page,
  visitor: string,
  type: string,
  startsIn: number,
): Promise<void> {
  await member.goto('/passes/new');
  await member.getByLabel('Visitor’s name').fill(visitor);
  await member.getByRole('radio', { name: type }).check();
  await member.getByRole('button', { name: 'One more' }).click();
  await member.getByLabel('Starts').fill(inManila(startsIn));
  await member.getByLabel('Ends').fill(inManila(startsIn + 2));
  await member.getByRole('button', { name: 'Create pass' }).click();
}

async function goOnDuty(guard: Page, email: string, gate: RegExp): Promise<void> {
  await signIn(guard, email);
  await guard.getByLabel(gate).check();
  await guard.getByRole('button', { name: 'Go on duty' }).click();
}

async function checkCode(guard: Page, code: string): Promise<void> {
  await guard.getByLabel('Backup code').fill(code);
  await guard.getByRole('button', { name: 'Check code' }).click();
}

/** Looks at the ID of each of the two people first. */
async function checkIn(guard: Page, code: string, visitor: string): Promise<void> {
  await checkCode(guard, code);
  await expect(guard.getByText('Valid', { exact: true })).toBeVisible();
  await guard.getByLabel('Person 1: ID type').selectOption('Passport');
  await expect(guard.getByRole('button', { name: /check every ID first/ })).toBeVisible();
  await guard.getByLabel('Person 2: ID type').selectOption('Company ID');
  await guard.getByLabel(`The name on the ID is ${visitor}`).check();
  await guard.getByRole('button', { name: 'Check in', exact: true }).click();
  await expect(guard.getByText(/^Checked in \d/)).toBeVisible();
}

async function checkOut(guard: Page, code: string): Promise<void> {
  await guard.getByRole('button', { name: 'Scan next' }).click();
  await checkCode(guard, code);
  await guard.getByRole('button', { name: 'Check out' }).click();
  await expect(guard.getByText(/^Checked out \d/)).toBeVisible();
}

/** The end-to-end check of add-gate-pass: everyone who has a part in one visit, on their own phone. */
test('a visit from the new pass to the way out, and nothing of it for anyone else', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const run = `${testInfo.project.name} ${String(Date.now())}`;
  const crew = `Whole crew ${run}`;
  const guest = `Whole guest ${run}`;
  const { baseURL = '' } = testInfo.project.use;
  const someone = async () => (await browser.newContext({ baseURL })).newPage();

  // Construction work waits for an admin, who has until it starts. A guest needs nobody.
  const member = await someone();
  await signIn(member, 'juan.cruz@hoa-hub.test');
  await expect(member.getByRole('link', { name: 'Passes', exact: true })).toBeVisible();
  await makePass(member, crew, 'Construction', 1);
  await expect(member.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();
  const admin = await someone();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await admin.getByRole('link', { name: 'Gate passes' }).click();
  await admin.getByRole('button', { name: `Approve ${crew}` }).click();
  await expect(admin.getByText(crew, { exact: true })).toBeHidden();
  await member.reload();
  await expect(member.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
  await makePass(member, guest, 'Guest', 0);
  await expect(member.getByRole('heading', { name: `${guest} + 1` })).toBeVisible();
  const passId = new URL(member.url()).pathname.split('/').at(-1) ?? '';
  expect(passId).toMatch(/^\d+$/);

  // The visitor opens the link, and sees the way to the gate of the lot.
  const code = await member.getByText(/^[2-9A-Z]{4} [2-9A-Z]{4}$/).innerText();
  const link = member.getByRole('link', { name: 'Preview what the visitor sees' });
  const address = (await link.getAttribute('href')) ?? '';
  const visitor = await someone();
  await visitor.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  await visitor.goto(address);
  await expect(visitor.getByText(code)).toBeVisible();
  await expect(visitor.getByText('Use North Gate.')).toBeVisible();
  await visitor.getByRole('region', { name: 'Map of the way' }).scrollIntoViewIfNeeded();
  await expect(visitor.getByRole('button', { name: 'North Gate' })).toBeInViewport();

  // In at the gate of the estate, sent away from the wrong gate of the village, and in at the right one.
  const outerGuard = await someone();
  await goOnDuty(outerGuard, 'nilo.garcia@hoa-hub.test', /East Outer Gate/);
  await checkIn(outerGuard, code, guest);
  const wrongGuard = await someone();
  await goOnDuty(wrongGuard, 'rico.santos@hoa-hub.test', /South Gate/);
  await checkCode(wrongGuard, code);
  await expect(wrongGuard.getByText('Wrong gate')).toBeVisible();
  await expect(wrongGuard.getByText('Use North Gate.')).toBeVisible();
  const guard = await someone();
  await goOnDuty(guard, 'rico.santos@hoa-hub.test', /North Gate/);
  await checkIn(guard, code, guest);

  // Out the same way.
  await checkOut(guard, code);
  await checkOut(outerGuard, code);

  // The member was told of every step.
  await member.goto('/notifications');
  const today = member.getByRole('list', { name: 'Today' });
  for (const news of [
    `The pass of ${crew} was approved`,
    `${guest} checked in at East Outer Gate`,
    `${guest} checked in at North Gate`,
    `${guest} checked out at North Gate`,
    `${guest} checked out at East Outer Gate`,
  ]) {
    await expect(today.getByRole('link', { name: news })).toBeVisible();
  }

  // The admin of the HOA sees the whole trip, and the estate only what happened at its own gate.
  await admin.goto('/gate-passes/log');
  const trip = admin.getByRole('listitem').filter({ hasText: guest });
  await expect(trip).toHaveText(
    /In .*East Outer Gate.*In .*North Gate.*Out .*North Gate.*Out .*East Outer Gate/s,
  );
  const estateAdmin = await someone();
  await signIn(estateAdmin, 'rosa.garcia@hoa-hub.test');
  await estateAdmin.getByRole('link', { name: 'Gate log' }).click();
  const outside = estateAdmin.getByRole('listitem').filter({ hasText: guest });
  await expect(outside).toHaveText(/In .*East Outer Gate.*Out .*East Outer Gate/s);
  await expect(outside).not.toHaveText(/North Gate/);

  // Nobody of another lot, HOA or estate finds any of it.
  const neighbour = await someone();
  await signIn(neighbour, 'ana.reyes@hoa-hub.test');
  await expect(neighbour.getByRole('link', { name: 'Passes', exact: true })).toBeVisible();
  await neighbour.goto(`/passes/${passId}`);
  await expect(neighbour.getByText(guest)).toBeHidden();
  const otherAdmin = await someone();
  await signIn(otherAdmin, 'liza.tan@hoa-hub.test');
  await expect(otherAdmin.getByRole('link', { name: 'Gate passes' })).toBeVisible();
  const otherVillage = await someone();
  await signIn(otherVillage, 'nora.diaz@hoa-hub.test');
  await expect(otherVillage.getByRole('link', { name: 'Gate passes' })).toBeVisible();
  for (const stranger of [neighbour, otherAdmin, otherVillage, estateAdmin]) {
    const answer = await stranger.request.get(`/api/passes/${passId}`);
    expect(answer.status()).toBe(404);
    expect(await answer.text()).not.toContain(guest);
    const news = await stranger.request.get('/api/notifications');
    expect(news.status()).toBe(200);
    expect(await news.text()).not.toContain(guest);
  }
  for (const stranger of [otherAdmin, otherVillage]) {
    const log = await stranger.request.get('/api/gate-log');
    expect(log.status()).toBe(200);
    expect(await log.text()).not.toContain(guest);
  }
  // A guard has no log of all gates, and the wrong gate's own page says nothing of the visit.
  expect((await guard.request.get('/api/gate-log')).status()).toBe(403);
  const wrongGate = await wrongGuard.request.get('/api/gate-log/today');
  expect(wrongGate.status()).toBe(200);
  expect(await wrongGate.text()).not.toContain(guest);

  // Frees the place of the crew, because the database is shared.
  await member.goto('/passes');
  await member.getByRole('link', { name: crew }).click();
  await member.getByRole('button', { name: 'Cancel pass' }).click();
  await member.getByRole('button', { name: 'Cancel pass' }).click();
  await expect(member.getByRole('heading', { name: 'Pass cancelled' })).toBeVisible();
});
