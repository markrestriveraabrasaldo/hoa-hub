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
      // A page reached by Back has no tabs, and no initials at the top.
      await expect(page.getByRole('link', { name: 'Your account' })).toBeVisible({
        visible: ['/bills', '/account'].includes(path),
      });
      await expect(menu).toBeVisible({ visible: ['/bills', '/account'].includes(path) });
      continue;
    }
    const [side, content] = [await menu.boundingBox(), await main.boundingBox()];
    expect((side?.x ?? 0) + (side?.width ?? 0), path).toBeLessThan(content?.x ?? 0);
    // Most of the 1280px window, and not a phone in the middle of it.
    expect(content?.width, path).toBeGreaterThan(900);
  }
});

test('an admin has tabs with More on a phone, and a side menu that stays on a wide screen', async ({
  page,
}, { project }) => {
  await signIn(page, 'maria.lim@hoa-hub.test');
  await page.goto('/audit-trail');
  const menu = page.getByRole('navigation', { name: 'Main' });
  const link = menu.getByRole('link', { name: 'Audit trail' });
  const signOut = page.getByRole('button', { name: 'Sign out' });
  await expect(page.getByRole('list', { name: /^Audit trail, / }).first()).toBeVisible();
  // To the end of a page longer than the window.
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });

  if (isPhone(project.name)) {
    await expect(menu.getByRole('link', { name: 'Join requests' })).toBeInViewport({ ratio: 1 });
    await expect(signOut).toBeHidden();
    await menu.getByRole('button', { name: 'More' }).click();
  }
  await expect(link).toHaveAttribute('aria-current', 'page');
  await expect(link).toBeInViewport({ ratio: 1 });
  await expect(signOut).toBeInViewport({ ratio: 1 });

  if (isPhone(project.name)) {
    // The page under the sheet does not get the press that closes it.
    await page
      .getByRole('button', { name: 'Close the menu' })
      .click({ position: { x: 20, y: 20 } });
    await expect(link).toBeHidden();
    await expect(page).toHaveURL(/\/audit-trail$/);
  }
});

test('a row opens wherever it is pressed, and the page says how to go back', async ({ page }) => {
  await signIn(page, 'sam.navarro@hoa-hub.test');
  await page.getByRole('link', { name: 'HOAs' }).click();
  // On the name, far from the word "Open" at the end of the row.
  const list = page.getByRole('list', { name: 'HOAs' });
  const row = list.getByRole('listitem').filter({ hasText: 'WC-3A' });
  await row.click({ position: { x: 24, y: 24 } });
  await expect(page.getByRole('region', { name: 'WC-3A' })).toBeVisible();

  await page.getByRole('link', { name: 'Support view' }).click();
  await page.getByRole('link', { name: 'Back to WC-3A' }).click();
  await expect(page.getByRole('region', { name: 'WC-3A' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'WC-3A' })).toBeHidden();
  await expect(page).toHaveURL(/\/hoas$/);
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

test('three tabs fit beside each other on a narrow phone', async ({ page }, { project }) => {
  test.skip(!isPhone(project.name), 'A wide screen has room.');
  await page.setViewportSize({ width: 340, height: 700 });
  await signIn(page, 'maria.lim@hoa-hub.test');
  for (const [path, name, tab] of [
    ['/dues', 'Dues', 'Balances'],
    ['/dues/monthly', 'Dues', 'Monthly dues'],
    ['/dues/charge', 'Dues', 'Charge every lot'],
    ['/guards-and-admins', 'Guards and gates', 'Gates'],
    ['/guards-and-admins/invites', 'Guards and gates', 'Invites'],
  ] as const) {
    await page.goto(path);
    const tabs = page.getByRole('navigation', { name });
    await expect(tabs.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.getByRole('link').last()).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      path,
    ).toBeLessThanOrEqual(0);
  }
});

test('an admin sees who is signed in: initials on a phone, the name on a wide screen', async ({
  page,
}, { project }) => {
  await signIn(page, 'maria.lim@hoa-hub.test');
  const badge = page.getByRole('link', { name: 'Your account' });
  const name = page.getByRole('link', { name: /Maria Lim/ });

  if (isPhone(project.name)) {
    await expect(badge).toHaveText('ML');
    await expect(name).toBeHidden();
    await badge.click();
  } else {
    await expect(name).toContainText('maria.lim@hoa-hub.test');
    await expect(badge).toBeHidden();
    await name.click();
  }

  await expect(page.getByRole('heading', { name: 'Maria Lim' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'How you sign in' })).toContainText('Google');
  await page.getByRole('button', { name: 'Change your password' }).click();
  const drawer = page.getByRole('region', { name: 'Change your password' });
  await expect(drawer.getByRole('button', { name: 'Save new password' })).toBeInViewport({
    ratio: 1,
  });
});
