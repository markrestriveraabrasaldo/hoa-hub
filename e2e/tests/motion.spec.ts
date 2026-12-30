import { expect, type Page, test } from '@playwright/test';
import { openPage } from './open-page.js';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('one light follows the mouse through a list', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone has no mouse.');
  await signIn(page, 'maria.lim@hoa-hub.test');
  await openPage(page, 'Dues');
  const list = page.getByRole('list', { name: 'Balances' });
  const light = () => list.evaluate((element) => getComputedStyle(element, '::before').opacity);
  const top = () =>
    list.evaluate((element) => new DOMMatrix(getComputedStyle(element, '::before').transform).f);
  const topOf = (row: number) =>
    list
      .getByRole('listitem')
      .nth(row)
      .evaluate((element) => (element instanceof HTMLElement ? element.offsetTop : -1));

  await list.getByRole('listitem').nth(0).hover();
  await expect.poll(light).toBe('1');
  expect(await top()).toBeCloseTo(await topOf(0), 0);

  await list.getByRole('listitem').nth(2).hover();
  await expect.poll(async () => (await top()) - (await topOf(2))).toBeCloseTo(0, 0);

  await page.getByRole('heading', { name: 'Dues', exact: true }).hover();
  await expect.poll(light).toBe('0');
});

test('a button that comes up still takes a press at its lowest edge', async ({ page }) => {
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
  await page.goto('/passes/new');
  const button = page.getByRole('button', { name: 'Create pass' });
  await button.scrollIntoViewIfNeeded();
  const { height } = (await button.boundingBox()) ?? { height: 0 };
  await button.click({ position: { x: 40, y: height - 1 } });
  await expect(page.getByText('Enter the name of your visitor.')).toBeVisible();
});

test('a page that slides in does not make the screen wider', async ({ page }) => {
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
  await page.evaluate(() => {
    const widest = { value: 0 };
    Object.assign(window, { widest });
    const look = () => {
      widest.value = Math.max(widest.value, document.documentElement.scrollWidth - innerWidth);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Passes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gate passes' })).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().length === 0);
  expect(await page.evaluate('widest.value')).toBeLessThanOrEqual(0);
});

test('a page comes in from the side of its tab', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Beside a side menu every page comes from below.');
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
  await page.evaluate(() => {
    // How far beside its place each title was when it was first drawn.
    const from: Record<string, number> = {};
    Object.assign(window, { from });
    const look = () => {
      const title = document.querySelector('h1');
      const bar = title?.closest('header');
      if (title && bar && title.textContent !== 'Bills') {
        from[title.textContent] ??= Math.sign(Number.parseFloat(getComputedStyle(bar).translate));
      }
      requestAnimationFrame(look);
    };
    look();
  });

  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Passes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gate passes' })).toBeVisible();

  expect(await page.evaluate('from')).toEqual({ Account: 1, 'Gate passes': -1 });
});

test('a new pass is printed once, and is just there when it is loaded again', async ({
  page,
}, testInfo) => {
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
  await page.goto('/passes/new');
  await page.getByLabel('Visitor’s name').fill(`Printed ${testInfo.project.name}`);
  const starts = await page.getByLabel('Starts').inputValue();
  const ends = new Date(new Date(`${starts}Z`).getTime() + 2 * 60 * 60 * 1000);
  await page.getByLabel('Ends').fill(ends.toISOString().slice(0, 16));
  await page.getByRole('button', { name: 'Create pass' }).click();
  const ticket = page.getByRole('region', { name: 'Gate pass' });
  await expect(page.getByRole('heading', { name: 'Pass ready' })).toBeVisible();
  // The slot it comes out of.
  const slot = () =>
    ticket.evaluate(({ parentElement }) =>
      parentElement === null ? '' : getComputedStyle(parentElement, '::before').height,
    );
  expect(await slot()).toBe('14px');
  await expect(ticket.getByRole('img', { name: 'QR code of this pass' })).toBeInViewport();

  await page.reload();
  await expect(ticket).toBeVisible();
  expect(await slot()).not.toBe('14px');

  // Frees the place, because a member can have 20 active passes and the database is shared.
  await page.getByRole('button', { name: 'Cancel pass' }).click();
  await page.getByRole('button', { name: 'Cancel pass' }).click();
  await expect(page.getByRole('heading', { name: 'Pass cancelled' })).toBeVisible();
});

test.describe('with less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('nothing moves', async ({ page }) => {
    await signIn(page, 'juan.cruz@hoa-hub.test');
    await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
    await page.evaluate(() => {
      const moved: string[] = [];
      Object.assign(window, { moved });
      const look = () => {
        for (const { effect } of document.getAnimations()) {
          const { duration, iterations } = effect?.getTiming() ?? {};
          if (duration !== 0) {
            moved.push(`${String(duration)} ${String(iterations)}`);
          }
        }
        requestAnimationFrame(look);
      };
      look();
    });
    await page.getByRole('link', { name: 'Passes', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Gate passes' })).toBeVisible();
    await page.getByRole('link', { name: 'New pass' }).click();
    await page.getByRole('button', { name: 'Create pass' }).click();
    await expect(page.getByText('Enter the name of your visitor.')).toBeVisible();
    expect(await page.evaluate('moved')).toEqual([]);
  });
});
