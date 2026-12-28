import { expect, test } from '@playwright/test';

test('the PWA opens and reaches the backend', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'HOA Hub' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Connected to the backend');
});
