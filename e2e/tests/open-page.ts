import type { Page } from '@playwright/test';

/** Opens a page from the menu of an admin. On a phone it may be under More. */
export async function openPage(page: Page, name: string): Promise<void> {
  const menu = page.getByRole('navigation', { name: 'Main' });
  await menu.waitFor();
  const link = menu.getByRole('link', { name, exact: true });
  if (!(await link.isVisible())) {
    await menu.getByRole('button', { name: 'More' }).click();
  }
  await link.click();
}
