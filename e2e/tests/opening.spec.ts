import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('juan.cruz@hoa-hub.test');
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
}

/** Holds back who is signed in, as a server that sleeps does. Gives back what lets it go. */
async function holdBack(page: Page): Promise<() => void> {
  const release = new AbortController();
  await page.route('**/api/auth/me', async (route) => {
    await new Promise<void>((resolve) => {
      if (release.signal.aborted) {
        resolve();
      }
      release.signal.addEventListener('abort', () => {
        resolve();
      });
    });
    await route.continue();
  });
  return () => {
    release.abort();
  };
}

test('a gate shows while the app loads, says why it takes long, and opens', async ({ page }) => {
  await signIn(page);
  const letGo = await holdBack(page);
  await page.reload();
  const gate = page.locator('#opening');
  const note = page.getByText('Still starting up. This can take a minute.');
  await expect(gate.locator('svg')).toHaveCount(2);
  await expect(gate.locator('svg').first()).toBeVisible();
  await expect(note).toBeHidden();
  await expect(note).toBeVisible({ timeout: 8000 });
  // It covers the screen, in Pine as in the design tokens, and has no name in it.
  expect(await gate.locator('div').first().evaluate(colorsOf)).toEqual(['same', '']);
  expect(await gate.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });

  letGo();
  await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
  await expect(gate).toHaveCount(0);
});

test('the page can be used while the gate is still opening', async ({ page }) => {
  await signIn(page);
  const letGo = await holdBack(page);
  await page.reload();
  await page.waitForTimeout(1000);
  letGo();
  await page.locator('#opening.open').waitFor({ state: 'attached' });
  await page.getByRole('link', { name: 'Account', exact: true }).click({ timeout: 900 });
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
});

test.describe('with less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the gate stands still', async ({ page }) => {
    await signIn(page);
    const letGo = await holdBack(page);
    await page.reload();
    const gate = page.locator('#opening svg').first();
    await expect(gate).toBeVisible();
    expect(await gate.evaluate((element) => element.getAnimations().length)).toBe(0);
    letGo();
    await expect(page.locator('#opening')).toHaveCount(0);
  });
});

test('one message when nothing on a page could load', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('maria.lim@hoa-hub.test');
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Join requests' })).toBeVisible();
  await page.route('**/api/members?*', (route) =>
    route.fulfill({ status: 500, json: { code: 'unexpected', message: 'Something went wrong.' } }),
  );
  await page.goto('/members');
  await expect(page.getByText('This page could not load.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(1);
  await expect(page.getByRole('list', { name: /^Residents, / })).toBeHidden();

  await page.unroute('**/api/members?*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('list', { name: /^Residents, / }).first()).toBeVisible();
});

test('grey stubs stand where the passes will be, until they are there', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('juan.cruz@hoa-hub.test');
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  const waitingFor: (() => void)[] = [];
  const held = new Promise<void>((resolve) => {
    waitingFor.push(resolve);
  });
  await page.route('**/api/passes?*', async (route) => {
    await held;
    // Its own pass, because a new database has none.
    await route.fulfill({
      json: {
        lot: { id: 14, name: 'Phase 2, Lot 14' },
        timeZone: 'Asia/Manila',
        needsApproval: [],
        activeCount: 1,
        activeLimit: 20,
        total: 1,
        items: [
          {
            id: 1,
            visitorName: 'Ben Santos',
            type: 'guest',
            note: null,
            people: 1,
            plateNumber: null,
            multiDay: false,
            startsAt: '2030-01-05T01:00:00.000Z',
            endsAt: '2030-01-05T09:00:00.000Z',
            status: 'active',
            visits: [],
          },
        ],
      },
    });
  });

  await page.goto('/passes');
  const waiting = page.getByRole('status').filter({ hasText: 'Loading…' });
  const stubs = waiting.locator('> span:not(:first-child)');
  await expect(stubs).toHaveCount(4);
  // The page has come in. The shapes themselves go on breathing.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((animation) => animation.effect?.getTiming().iterations === Infinity),
  );
  const place = await stubs.first().boundingBox();

  for (const letGo of waitingFor) {
    letGo();
  }
  // Who comes next is on top, as a ticket under its own small title.
  const pass = page.getByRole('region', { name: 'Next to come' });
  await expect(pass).toBeVisible();
  await expect(waiting).toBeHidden();
  await page.waitForFunction(() => document.getAnimations().length === 0);
  await expect(pass.getByRole('link', { name: /Ben Santos/ })).toBeVisible();
  const box = await pass.boundingBox();
  expect(Math.abs((box?.x ?? 0) - (place?.x ?? 0))).toBeLessThan(2);
  expect(Math.abs((box?.y ?? 0) - (place?.y ?? 0))).toBeLessThan(8);
});

function colorsOf(element: Element): string[] {
  const probe = document.createElement('i');
  probe.style.color = 'var(--color-brand)';
  document.body.append(probe);
  const isSame = getComputedStyle(probe).color === getComputedStyle(element).backgroundColor;
  probe.remove();
  return [isSame ? 'same' : 'different', element.textContent.trim()];
}
