import { expect, test } from '@playwright/test';

test('a member makes a pass for a visitor and finds it back in the list', async ({
  page,
}, testInfo) => {
  // Its own name for every run, because the database is shared.
  const visitor = `Visitor ${testInfo.project.name} ${String(Date.now())}`;
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('juan.cruz@hoa-hub.test');
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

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
