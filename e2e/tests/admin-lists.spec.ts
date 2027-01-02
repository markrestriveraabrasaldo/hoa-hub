import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('maria.lim@hoa-hub.test');
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

const stands = (page: Page) => page.waitForFunction(() => document.getAnimations().length === 0);

for (const { path, row, drawer } of [
  { path: '/lots', row: 'Open Phase 2, Lot 14', drawer: 'Phase 2, Lot 14' },
  { path: '/members', row: 'Open Juan Cruz', drawer: 'Juan Cruz' },
  { path: '/guards-and-admins', row: 'Open North Gate', drawer: 'North Gate' },
  { path: '/guards-and-admins/people', row: 'Open Rico Santos', drawer: 'Rico Santos' },
]) {
  test(`${drawer} opens beside the list, and over the page on a phone`, async ({ page }, {
    project,
  }) => {
    await signIn(page);
    await page.goto(path);
    const button = page.getByRole('button', { name: row, exact: true });
    await expect(button).toBeVisible();
    await button.scrollIntoViewIfNeeded();
    await stands(page);
    const before = await button.boundingBox();

    await button.click();
    const opened = page.getByRole('region', { name: drawer, exact: true });
    await expect(opened).toBeInViewport();
    await stands(page);
    const [box, list] = [await opened.boundingBox(), await button.boundingBox()];
    // The list stays where it is.
    expect(list).toEqual(before);
    if (project.name === 'phone') {
      expect(box?.width).toBeGreaterThan((page.viewportSize()?.width ?? 0) - 40);
    } else {
      expect(box?.x).toBeGreaterThan((list?.x ?? 0) + (list?.width ?? 0));
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

    await page.keyboard.press('Escape');
    await expect(opened).toBeHidden();
    await expect(button).toBeFocused();
  });
}

test('an admin finds a resident by a part of their name', async ({ page }) => {
  await signIn(page);
  await page.goto('/members');
  await expect(page.getByRole('button', { name: 'Open Juan Cruz' })).toBeVisible();

  await page.getByLabel('Find a person').fill('cruz ju');
  await expect(page.getByRole('button', { name: /^Open / })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Open Juan Cruz' })).toBeVisible();

  await page.getByLabel('Find a person').fill('nobody by this name');
  await expect(page.getByText('Nobody here matches “nobody by this name”.')).toBeVisible();
});

test('pressing something in what is open does not open it again', async ({ page }) => {
  await signIn(page);
  await page.goto('/lots');
  await page.getByRole('button', { name: 'Open Phase 2, Lot 14' }).click();
  const opened = page.getByRole('region', { name: 'Phase 2, Lot 14', exact: true });
  await stands(page);
  await opened.evaluate((element) => {
    element.dataset['same'] = 'yes';
  });

  await opened.getByRole('radio', { name: 'Phase 3' }).check();
  await opened.getByRole('button', { name: 'Remove lot' }).click();
  await opened.getByRole('button', { name: 'Cancel' }).click();

  await expect(opened).toHaveAttribute('data-same', 'yes');
  await expect(opened.getByRole('radio', { name: 'Phase 3' })).toBeChecked();
});

test('the leaf of a day stays while its entries scroll by', async ({ page }) => {
  await signIn(page);
  await page.route('**/api/audit-trail?*', (route) =>
    route.fulfill({
      json: {
        total: 30,
        items: Array.from({ length: 30 }, (_, index) => ({
          id: 30 - index,
          at: new Date(2026, 10, 3, 12, 30 - index).toISOString(),
          action: 'member_approved',
          actorName: 'Maria Lim',
          actorIsSupport: false,
          personName: 'Ben Santos',
          personErased: false,
          lotName: 'Lot 12',
          invitedEmail: null,
          role: null,
          residency: null,
        })),
      },
    }),
  );
  await page.goto('/audit-trail');
  const entries = page.getByRole('listitem').filter({ hasText: 'approved Ben Santos' });
  await expect(entries).toHaveCount(30);

  await entries.nth(20).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 200);

  await expect(entries.first()).not.toBeInViewport();
  await expect(page.getByRole('heading', { name: /^Nov 3 / })).toBeInViewport({ ratio: 1 });
});
