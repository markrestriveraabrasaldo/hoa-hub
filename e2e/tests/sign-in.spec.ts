import { expect, test } from '@playwright/test';

// Made up by `pnpm db:seed`, for local use and CI only.
const EMAIL = 'juan.cruz@hoa-hub.test';
const PASSWORD = 'hoa-hub-local-only';

test('a member signs in, stays signed in, and signs out', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome home' })).toBeVisible();

  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();

  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome home' })).toBeVisible();
  await page.goto('/');
  await expect(page).toHaveURL('/sign-in');
});

test('an unknown email is refused without saying so', async ({ page }) => {
  await page.goto('/sign-in');

  await page.getByLabel('Email').fill('nobody@hoa-hub.test');
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page.getByRole('alert')).toContainText('Wrong email or password');
});
