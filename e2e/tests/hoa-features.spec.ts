import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('navigation', { name: 'Main' }).waitFor();
}

// Both sizes would switch the same HOA at once. The unit tests cover the wide page.
test('a feature that a Product Owner turns off is gone for a member, and comes back', async ({
  page,
  browser,
}, { project }) => {
  test.skip(project.name !== 'phone', 'It changes an HOA for everyone in it.');
  const member = await browser.newPage();
  // No other test opens the dues of this HOA.
  await signIn(member, 'maria.lopez@hoa-hub.test');
  const tabs = member.getByRole('navigation', { name: 'Main' });
  await expect(tabs.getByRole('link', { name: 'Bills' })).toBeVisible();

  await signIn(page, 'sam.navarro@hoa-hub.test');
  await page.goto('/hoas');
  await page.getByRole('button', { name: 'Open WC-3A' }).click();
  await page.getByRole('button', { name: 'Features' }).click();
  const dues = page.getByRole('switch', { name: 'Dues and payments' });
  await dues.click();
  await expect(page.getByText('Still open now')).toBeVisible();
  await page.getByRole('button', { name: 'Turn off' }).click();
  await expect(dues).not.toBeChecked();
  await expect(page.getByText('Dues and payments turned off').first()).toBeVisible();

  await member.reload();
  await expect(member).toHaveURL('/passes');
  await expect(tabs.getByRole('link', { name: 'Passes' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Bills' })).toHaveCount(0);

  await dues.click();
  await expect(dues).toBeChecked();
  await member.goto('/bills');
  await expect(tabs.getByRole('link', { name: 'Bills' })).toBeVisible();
  await expect(member.getByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();
  await member.close();
});
