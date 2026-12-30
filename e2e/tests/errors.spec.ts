import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('juan.cruz@hoa-hub.test');
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
}

// In a browser, because the test page of the unit tests draws sooner than a real one.
test('a form goes to the first field that is wrong', async ({ page }) => {
  await signIn(page);
  await page.goto('/passes/new');
  await page.getByRole('button', { name: 'Create pass' }).click();

  await expect(page.getByLabel('Visitor’s name')).toBeFocused();
  await expect(page.getByText('Enter the name of your visitor.')).toBeInViewport();
});

test('a page says that there is no connection, and loads by itself once there is', async ({
  page,
  context,
}) => {
  await signIn(page);
  await context.setOffline(true);
  await page.getByRole('link', { name: 'Passes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible();
  // The way to another page is still there.
  await expect(page.getByRole('link', { name: 'Bills', exact: true })).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Gate passes' })).toBeVisible();
});
