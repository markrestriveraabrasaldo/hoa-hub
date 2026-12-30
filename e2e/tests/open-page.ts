import type { Page } from '@playwright/test';

/** Opens a page from the menu of an admin. On a phone it may be under More. */
export async function openPage(page: Page, name: string): Promise<void> {
  const menu = page.getByRole('navigation', { name: 'Main' });
  await menu.waitFor();
  const link = menu.getByRole('link', {
    // With how many things wait there or are new, if any.
    name: new RegExp(`^${name}(, \\d+ (waiting|new))?$`),
  });
  if (!(await link.isVisible())) {
    await menu.getByRole('button', { name: /^More/ }).click();
  }
  await link.click();
}
