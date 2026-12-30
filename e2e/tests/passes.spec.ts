import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** Frees the place, because a member can have 20 active passes and the database is shared. */
async function cancelPass(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Cancel pass' }).click();
  await page.getByRole('button', { name: 'Cancel pass' }).click();
  await expect(page.getByRole('heading', { name: 'Pass cancelled' })).toBeVisible();
}

/** Two hours after a time in a form. */
function twoHoursAfter(time: string): string {
  return new Date(new Date(`${time}Z`).getTime() + 2 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

test('a member makes a pass for a visitor and finds it back in the list', async ({
  page,
}, testInfo) => {
  // Its own name for every run, because the database is shared.
  const visitor = `Visitor ${testInfo.project.name} ${String(Date.now())}`;
  await signIn(page, 'juan.cruz@hoa-hub.test');

  await page.getByRole('link', { name: 'Passes', exact: true }).click();
  await page.getByRole('link', { name: 'New pass' }).click();
  await page.getByRole('button', { name: 'Create pass' }).click();
  await expect(page.getByText('Enter the name of your visitor.')).toBeVisible();

  await page.getByLabel('Visitor’s name').fill(visitor);
  await page.getByRole('radio', { name: 'Service' }).check();
  await page.getByRole('button', { name: 'One more' }).click();
  await page.getByRole('radio', { name: 'Multi-day (up to 7)' }).check();
  // Two days after the start that the form picked.
  const starts = await page.getByLabel('Starts').inputValue();
  const ends = new Date(new Date(`${starts}Z`).getTime() + 2 * 24 * 60 * 60 * 1000);
  await page.getByLabel('Ends').fill(ends.toISOString().slice(0, 16));
  await page.getByRole('button', { name: 'Create pass' }).click();

  await expect(page.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
  const ticket = page.getByRole('region', { name: 'Gate pass' });
  await expect(ticket.getByRole('heading', { name: `${visitor} + 1` })).toBeVisible();
  const code = await ticket.getByText(/^[2-9A-Z]{4} [2-9A-Z]{4}$/).innerText();

  await page.getByRole('link', { name: 'Back to passes' }).click();
  await page.getByRole('link', { name: visitor }).click();
  await expect(ticket.getByText(code)).toBeVisible();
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
  const starts = await member.getByLabel('Starts').inputValue();
  await member.getByLabel('Ends').fill(twoHoursAfter(starts));
  await member.getByRole('button', { name: 'Create pass' }).click();
  await expect(member.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();

  const admin = await (await browser.newContext(options)).newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await admin.getByRole('link', { name: 'Gate passes' }).click();
  await admin.getByRole('button', { name: `Approve ${crew}` }).click();
  await expect(admin.getByText(crew, { exact: true })).toBeHidden();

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
  const starts = await member.getByLabel('Starts').inputValue();
  await member.getByLabel('Ends').fill(twoHoursAfter(starts));
  await member.getByRole('button', { name: 'Create pass' }).click();

  await member.getByRole('button', { name: 'Change pass' }).click();
  await member.getByRole('button', { name: 'One more' }).click();
  await member.getByLabel('Note (optional)').fill('Dinner');
  await member.getByRole('button', { name: 'Save' }).click();
  await expect(member.getByRole('heading', { name: `${visitor} + 1` })).toBeVisible();
  await expect(member.getByText('Dinner')).toBeVisible();

  const admin = await (await browser.newContext(options)).newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await admin.getByRole('link', { name: 'Gate passes' }).click();
  await admin.getByLabel('Search lots').fill('Lot 14');
  await admin.getByRole('link', { name: 'Passes of Phase 2, Lot 14' }).click();
  await admin.getByRole('link', { name: `Open the pass of ${visitor}` }).click();
  await cancelPass(admin);

  await member.reload();
  await expect(member.getByRole('heading', { name: 'Pass cancelled' })).toBeVisible();
  await expect(member.getByRole('button', { name: 'Change pass' })).toBeHidden();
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
  const starts = await member.getByLabel('Starts').inputValue();
  await member.getByLabel('Ends').fill(twoHoursAfter(starts));
  await member.getByRole('button', { name: 'Create pass' }).click();
  const code = await member.getByText(/^[2-9A-Z]{4} [2-9A-Z]{4}$/).innerText();
  await expect(member.getByRole('img', { name: 'QR code of this pass' })).toBeVisible();
  const link = member.getByRole('link', { name: 'Preview what the visitor sees' });
  const address = (await link.getAttribute('href')) ?? '';

  // Someone else's phone, where nobody is signed in.
  const visitor = await (await browser.newContext(options)).newPage();
  await visitor.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  await visitor.goto(address);
  await expect(visitor.getByRole('heading', { name: 'Show this at the gate' })).toBeVisible();
  await expect(visitor.getByRole('heading', { name })).toBeVisible();
  await expect(visitor.getByRole('img', { name: 'QR code of this pass' })).toBeInViewport();
  await expect(visitor.getByText(code)).toBeInViewport();
  await expect(visitor.getByText('Use North Gate.')).toBeVisible();
  await visitor.getByRole('region', { name: 'Map of the way' }).scrollIntoViewIfNeeded();
  await expect(visitor.getByRole('button', { name: 'North Gate' })).toBeInViewport();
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

  await expect(page.getByText('In at East Outer Gate')).toBeVisible();
  await expect(page.getByText('In at North Gate')).toBeVisible();
  await expect(page.getByText('Out at North Gate')).toBeVisible();
});
