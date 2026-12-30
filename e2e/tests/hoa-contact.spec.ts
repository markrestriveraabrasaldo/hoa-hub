import { expect, type Page, test } from '@playwright/test';
import { openPage } from './open-page.js';

async function signIn(page: Page, name: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(`${name}@hoa-hub.test`);
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('an HOA Admin fills in the contact details, and a resident finds them', async ({
  page,
  browser,
}) => {
  await signIn(page, 'maria.lim');
  await openPage(page, 'Contact details');
  await page.getByLabel('Phone number').fill('0917 555 0100');
  await page.getByLabel('Email (optional)').fill('office@example.com');
  // The phone and the desktop run at the same time, on the same HOA.
  const add = page.getByRole('button', { name: 'Add hours for Mon to Fri' });
  await expect(page.getByText('Mon to Fri', { exact: true }).first()).toBeVisible();
  if (await add.isVisible()) {
    await add.click();
  }
  await page.getByLabel('Mon to Fri, opens').fill('08:30');
  await expect(
    page.getByRole('region', { name: 'What residents see' }).getByText('8:30 AM to 5:00 PM'),
  ).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('The contact details are saved.')).toBeVisible();

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const resident = await context.newPage();
  await signIn(resident, 'juan.cruz');
  await resident.goto('/account');
  await resident.getByRole('button', { name: 'Open the details of the HOA office' }).click();
  const office = resident.getByRole('region', { name: 'HOA office' });
  await expect(office.getByRole('link', { name: 'Call 0917 555 0100' })).toHaveAttribute(
    'href',
    'tel:09175550100',
  );
  await expect(office.getByText('8:30 AM to 5:00 PM')).toBeVisible();
  expect(await overflow(resident)).toBeLessThanOrEqual(0);
  await context.close();
});
