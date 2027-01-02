import { expect, type Page, test } from '@playwright/test';
import { cancelPass, finishPass, inManila, pickDate } from './pick-date.js';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('a member makes a pass for a visitor and finds it back in the list', async ({
  page,
}, testInfo) => {
  // Its own name for every run, because the database is shared.
  const visitor = `Visitor ${testInfo.project.name} ${String(Date.now())}`;
  await signIn(page, 'juan.cruz@hoa-hub.test');

  await page.getByRole('link', { name: 'Passes', exact: true }).click();
  await page.getByRole('link', { name: 'New pass' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Enter the name of your visitor.')).toBeVisible();

  await page.getByLabel('Visitor’s name').fill(visitor);
  await page.getByRole('radio', { name: 'Service' }).check();
  await page.getByRole('button', { name: 'One more' }).click();
  await finishPass(page, { hours: 48 });

  await expect(page.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
  const ticket = page.getByRole('region', { name: 'Gate pass' });
  await expect(ticket.getByRole('heading', { name: `${visitor} + 1` })).toBeVisible();
  const code = await ticket.getByText(/^[2-9A-Z]{4} [2-9A-Z]{4}$/).innerText();

  await page.getByRole('link', { name: 'Back to passes' }).click();
  await page.getByRole('link', { name: visitor }).click();
  await expect(ticket.getByText(code)).toBeVisible();
  await cancelPass(page);

  // The same visitor another day: only the day is left to pick.
  await page.getByRole('link', { name: 'Use again' }).click();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();
  await pickDate(page, 'Starts', inManila(7 * 24));
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Create pass' }).click();
  await expect(page.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
  await expect(ticket.getByRole('heading', { name: `${visitor} + 1` })).toBeVisible();
  await cancelPass(page);
});

test('a construction pass waits until an admin approves it', async ({ browser }, testInfo) => {
  const crew = `Crew ${testInfo.project.name} ${String(Date.now())}`;
  const { baseURL } = testInfo.project.use;
  const options = baseURL === undefined ? {} : { baseURL };
  const member = await (await browser.newContext(options)).newPage();
  await signIn(member, 'juan.cruz@hoa-hub.test');
  await member.getByRole('link', { name: 'Passes', exact: true }).click();
  await member.getByRole('link', { name: 'New pass' }).click();
  await member.getByLabel('Visitor’s name').fill(crew);
  await member.getByRole('radio', { name: 'Construction' }).check();
  await finishPass(member);
  await expect(member.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();

  const admin = await (await browser.newContext(options)).newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await admin.getByRole('link', { name: 'Gate passes' }).click();
  await admin.getByRole('button', { name: `Open the pass of ${crew}` }).click();
  await expect(admin.getByRole('region', { name: 'Gate pass' })).toContainText('Phase 2, Lot 14');
  await admin.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByRole('button', { name: `Open the pass of ${crew}` })).toBeHidden();

  await member.reload();
  await expect(member.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
  await cancelPass(member);
});

test('a member changes a pass, and an admin cancels it', async ({ browser }, testInfo) => {
  const visitor = `Changed ${testInfo.project.name} ${String(Date.now())}`;
  const { baseURL } = testInfo.project.use;
  const options = baseURL === undefined ? {} : { baseURL };
  const member = await (await browser.newContext(options)).newPage();
  await signIn(member, 'juan.cruz@hoa-hub.test');
  await member.getByRole('link', { name: 'Passes', exact: true }).click();
  await member.getByRole('link', { name: 'New pass' }).click();
  await member.getByLabel('Visitor’s name').fill(visitor);
  await finishPass(member);

  await member.getByRole('button', { name: 'Change or cancel' }).click();
  await member.getByRole('button', { name: 'Change pass' }).click();
  await member.getByRole('button', { name: 'One more' }).click();
  await member.getByLabel('Note (optional)').fill('Dinner');
  await member.getByRole('button', { name: 'Save' }).click();
  await expect(member.getByRole('heading', { name: `${visitor} + 1` })).toBeVisible();
  await member.getByRole('button', { name: 'The visit' }).click();
  await expect(member.getByText('Dinner')).toBeVisible();

  const admin = await (await browser.newContext(options)).newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await admin.getByRole('link', { name: 'Gate passes' }).click();
  await admin.getByRole('link', { name: 'By lot' }).click();
  await admin.getByLabel('Search lots').fill('Lot 14');
  await admin.getByRole('button', { name: 'Passes of Phase 2, Lot 14' }).click();
  await admin.getByRole('link', { name: `Open the pass of ${visitor}` }).click();
  await cancelPass(admin);

  await member.reload();
  await expect(member.getByRole('heading', { name: 'Pass cancelled' })).toBeVisible();
  await expect(member.getByRole('button', { name: 'Change or cancel' })).toBeHidden();
});

test('a visitor opens the link of a pass, until the pass is cancelled', async ({
  browser,
}, testInfo) => {
  const name = `Linked ${testInfo.project.name} ${String(Date.now())}`;
  const { baseURL } = testInfo.project.use;
  const options = baseURL === undefined ? {} : { baseURL };
  const member = await (await browser.newContext(options)).newPage();
  await signIn(member, 'juan.cruz@hoa-hub.test');
  await member.getByRole('link', { name: 'Passes', exact: true }).click();
  await member.getByRole('link', { name: 'New pass' }).click();
  await member.getByLabel('Visitor’s name').fill(name);
  await finishPass(member);
  const code = await member.getByText(/^[2-9A-Z]{4} [2-9A-Z]{4}$/).innerText();
  await expect(member.getByRole('img', { name: 'QR code of this pass' })).toBeVisible();
  const link = member.getByRole('link', { name: 'See what the visitor sees' });
  const address = (await link.getAttribute('href')) ?? '';

  // Someone else's phone, where nobody is signed in.
  const phone = { ...options, hasTouch: true, viewport: { width: 412, height: 839 } };
  const visitor = await (await browser.newContext(phone)).newPage();
  await visitor.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  await visitor.goto(address);
  await expect(visitor.getByRole('heading', { name: 'Show this at the gate' })).toBeVisible();
  await expect(visitor.getByRole('heading', { name })).toBeVisible();
  await expect(visitor.getByRole('img', { name: 'QR code of this pass' })).toBeInViewport();
  await expect(visitor.getByText(code)).toBeInViewport();
  await expect(visitor.getByText('Use North Gate.')).toBeVisible();
  await visitor.getByRole('region', { name: 'Map of the way' }).scrollIntoViewIfNeeded();
  await expect(visitor.getByRole('button', { name: 'North Gate' })).toBeInViewport();
  await expect(visitor.getByRole('link', { name: 'Directions to North Gate' })).toBeVisible();

  // One finger on the map scrolls the page past it.
  await visitor.evaluate(() => {
    scrollTo(0, 0);
  });
  await visitor.getByRole('button', { name: 'Whole way' }).scrollIntoViewIfNeeded();
  const map = await visitor.getByRole('region', { name: 'Map of the way' }).boundingBox();
  const before = await visitor.evaluate(() => scrollY);
  const touch = await visitor.context().newCDPSession(visitor);
  const x = (map?.x ?? 0) + 150;
  const y = (map?.y ?? 0) + 130;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 10; step += 1) {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y + step * 10 }],
    });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => visitor.evaluate(() => scrollY)).toBeLessThan(before);
  await expect(visitor.getByText('Juan Cruz')).toBeHidden();

  await cancelPass(member);
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: 'This pass has ended' })).toBeVisible();
  await expect(visitor.getByText('Greenfield')).toBeHidden();
});

test('a made-up link opens nothing', async ({ page }) => {
  await page.goto('/visit#token=made-up-token');

  await expect(page.getByRole('heading', { name: 'This pass has ended' })).toBeVisible();
});

test('a member finds in the history when a visitor came in and left', async ({ page }) => {
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await page.getByRole('link', { name: 'Passes', exact: true }).click();
  await page.getByRole('link', { name: 'History' }).click();
  await expect(
    page.getByRole('link', { name: /Aircon cleaner.*No check-out recorded/ }),
  ).toBeVisible();
  await page.getByRole('link', { name: /Lola Remy.*In .*Out / }).click();

  await page.getByRole('button', { name: 'The visit' }).click();
  await expect(page.getByText('In at East Outer Gate')).toBeVisible();
  await expect(page.getByText('In at North Gate')).toBeVisible();
  await expect(page.getByText('Out at North Gate')).toBeVisible();
});
