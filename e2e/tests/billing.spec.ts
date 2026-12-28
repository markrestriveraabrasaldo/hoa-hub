import { expect, type Page, test } from '@playwright/test';

// Made up by `pnpm db:seed`, for local use and CI only.
const PASSWORD = 'hoa-hub-local-only';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('an HOA Admin charges a lot, and its member sees the bill', async ({
  page,
  browser,
}, testInfo) => {
  // Its own charge for every run, because the database is shared.
  const description = `Test charge ${testInfo.project.name} ${String(Date.now())}`;
  const adminContext = await browser.newContext(testInfo.project.use);
  const admin = await adminContext.newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await admin.getByRole('link', { name: 'Dues', exact: true }).click();
  await admin.getByLabel('Search lots').fill('Lot 14');
  await admin.getByRole('link', { name: 'Bills of Phase 2, Lot 14' }).click();
  await expect(admin.getByRole('heading', { level: 1, name: 'Phase 2, Lot 14' })).toBeVisible();

  await admin.getByLabel('Description').fill(description);
  await admin.getByLabel('Amount', { exact: true }).fill('200.50');
  await admin.getByLabel('Due date').fill('2099-01-31');
  await admin.getByRole('button', { name: 'Add charge' }).click();
  await admin.getByRole('button', { name: 'Yes, charge' }).click();
  await expect(admin.getByText('on the bills of Phase 2, Lot 14')).toBeVisible();

  await signIn(page, 'juan.cruz@hoa-hub.test');
  await expect(page.getByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();
  const bill = page.getByRole('listitem').filter({ hasText: description });
  await expect(bill).toContainText('one-off · due Jan 31, 2099');
  await expect(bill).toContainText('200.50');

  await admin.getByRole('link', { name: 'Audit trail' }).click();
  await expect(
    admin.getByText(/charged Phase 2, Lot 14 ₱200\.50, due Jan 31, 2099$/).first(),
  ).toBeVisible();
  await adminContext.close();
});
