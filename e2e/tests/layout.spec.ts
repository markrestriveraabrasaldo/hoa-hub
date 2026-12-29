import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

const isPhone = (name: string) => name === 'phone';

test('a member has tabs on a phone, and a side menu beside every page on a wide screen', async ({
  page,
}, { project }) => {
  await signIn(page, 'juan.cruz@hoa-hub.test');
  const menu = page.getByRole('navigation', { name: 'Main' });
  const main = page.getByRole('main');

  for (const path of ['/bills', '/passes/new', '/bills/pay', '/notifications', '/account']) {
    await page.goto(path);
    await expect(main).toBeVisible();
    if (isPhone(project.name)) {
      // A page reached by Back has no tabs.
      await expect(menu).toBeVisible({ visible: ['/bills', '/account'].includes(path) });
      continue;
    }
    const [side, content] = [await menu.boundingBox(), await main.boundingBox()];
    expect((side?.x ?? 0) + (side?.width ?? 0), path).toBeLessThan(content?.x ?? 0);
    // Most of the 1280px window, and not a phone in the middle of it.
    expect(content?.width, path).toBeGreaterThan(900);
  }
});

test('the menu of an admin shows the page they are at, also on a phone', async ({ page }) => {
  await signIn(page, 'maria.lim@hoa-hub.test');
  await page.goto('/audit-trail');
  const link = page.getByRole('link', { name: 'Audit trail' });
  await expect(link).toHaveAttribute('aria-current', 'page');
  await expect(link).toBeInViewport({ ratio: 0.9 });
});

test('the map keeps its room on a tablet held upright', async ({ page }, { project }) => {
  test.skip(isPhone(project.name), 'The size is the same in both projects.');
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await page.setViewportSize({ width: 800, height: 1000 });
  await page.goto('/map');
  const map = page.getByRole('region', { name: 'HOA map' });
  await expect(map).toBeVisible();
  expect((await map.boundingBox())?.width).toBeGreaterThan(400);
});
