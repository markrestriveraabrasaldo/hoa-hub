import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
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

  await page.getByRole('link', { name: 'Back' }).click();
  await page.getByRole('link', { name: visitor }).click();
  await expect(ticket.getByText(code)).toBeVisible();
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
  await expect(admin.getByText(crew)).toBeHidden();

  await member.reload();
  await expect(member.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
});
