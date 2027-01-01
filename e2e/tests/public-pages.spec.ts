import { expect, type Page, test } from '@playwright/test';
import { openPage } from './open-page.js';

// Made up, like everything these tests type.
const DETAILS = [
  ['App name', 'Maple Grove App'],
  ['Run by', 'Example Homes Software'],
  ['Support email', 'help@example.com'],
  ['Data protection officer', 'Dana Cruz'],
  ['Address', '12 Sample Street, Sample City'],
] as const;

async function signInAsOwner(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('sam.navarro@hoa-hub.test');
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

/**
 * The texts the owner starts from, with the details filled in. These tests put
 * nothing live, so that `/` stays the sign-in form for every other test: a
 * visitor's browser gets this as the answer of the backend instead.
 */
async function pagesOf(page: Page): Promise<object> {
  const answer = await page.request.get('/api/site/draft');
  expect(answer.ok()).toBe(true);
  const body: unknown = await answer.json();
  const content =
    typeof body === 'object' && body !== null && 'content' in body ? body.content : null;
  if (typeof content !== 'object' || content === null) {
    throw new Error('The draft has no content.');
  }
  return {
    ...content,
    details: {
      name: 'Maple Grove App',
      runBy: 'Example Homes Software',
      supportEmail: 'help@example.com',
      officer: 'Dana Cruz',
      address: '12 Sample Street, Sample City',
    },
  };
}

test('the owner fills in the details and sees the draft as the whole page, and nobody else sees it', async ({
  page,
  browser,
}) => {
  await signInAsOwner(page);
  await openPage(page, 'App and pages');
  await expect(page.getByRole('heading', { level: 1, name: 'App and pages' })).toBeVisible();

  for (const [label, text] of DETAILS) {
    await page.getByLabel(label, { exact: true }).fill(text);
  }
  // There is one draft, and the phone and the desktop run may hold it at the same time: each
  // types a company of its own, so there is always something to save.
  await page
    .getByLabel('Run by', { exact: true })
    .fill(`Example Homes Software ${String(Date.now())}`);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('button', { name: 'Draft saved' })).toBeVisible();

  // What was typed is still there on another tab of the screen, and after coming back.
  await page.getByRole('link', { name: 'Privacy policy', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add a part' })).toBeVisible();
  await page.getByRole('link', { name: 'Name and contact' }).click();
  await expect(page.getByLabel('App name', { exact: true })).toHaveValue('Maple Grove App');

  await page.getByRole('button', { name: 'See the whole page' }).click();
  await expect(page).toHaveURL('/app-pages/see/draft/home');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Maple Grove App').first()).toBeVisible();

  const bar = page.getByRole('navigation', { name: 'This preview' });
  await bar.getByRole('link', { name: 'Privacy policy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
  await expect(page.getByText('Not live yet')).toBeVisible();
  await expect(page.getByText('help@example.com').first()).toBeVisible();
  await bar.getByRole('link', { name: 'Back to editing' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'App and pages' })).toBeVisible();

  // A draft is for the owner alone: a visitor still gets the sign-in form.
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const other = await visitor.newPage();
  await other.goto('/');
  await expect(other).toHaveURL('/sign-in');
  await other.goto('/privacy');
  await expect(other.getByRole('heading', { level: 1, name: 'Not ready yet' })).toBeVisible();
  await visitor.close();
});

test.describe('once the pages are live', () => {
  test.beforeEach(async ({ page, context }) => {
    await signInAsOwner(page);
    const content = await pagesOf(page);
    await context.clearCookies();
    await context.route('**/api/site', (route) =>
      route.fulfill({ json: { site: { content, policyAt: '2026-12-15T04:00:00.000Z' } } }),
    );
  });

  test('a visitor reads the home page, goes to a part, reads the policy and goes to sign in', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('Maple Grove App').first()).toBeVisible();
    await expect(page).toHaveTitle('Maple Grove App');

    // The menu floats over the page and leads to a part of it.
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    const menu = page.getByRole('navigation', { name: 'On this page' });
    // On a panel of its own, so its words can be read over a photo.
    await expect(menu).toHaveCSS('border-radius', '22px');
    await menu.getByRole('button', { name: /The map/ }).click();
    await expect(menu).toBeHidden();
    const village = page.locator('[data-part="map"]');
    await expect(village).toBeInViewport({ timeout: 15_000 });
    // In 3D or as a film, and as a flat drawing where the device has no 3D.
    await expect(village.locator('canvas:visible, svg[role="img"]')).toBeVisible();

    // The foot of the page comes in when the page gets there.
    const foot = page.getByRole('contentinfo');
    await foot.scrollIntoViewIfNeeded();
    await foot.getByRole('link', { name: 'Privacy policy' }).click();
    await expect(page).toHaveURL('/privacy');
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
    await expect(page.getByText('In effect from December 15, 2026')).toBeVisible();
    await expect(page.getByText('Dana Cruz').first()).toBeVisible();

    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome home' })).toBeVisible();
    // The form links to the policy and the terms now.
    await expect(page.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
  });

  test('a device that draws 3D slowly gets the village as a film', async ({ page }) => {
    // This browser has no graphics chip, and says so. Here it keeps that to itself, so the page
    // builds the village, times it, and finds out.
    await page.addInitScript(() => {
      // oxlint-disable-next-line typescript/unbound-method -- The stand-in calls it on its own object.
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply: (getContext, canvas, [kind, options]) =>
          Reflect.apply(getContext, canvas, [
            kind,
            { ...options, failIfMajorPerformanceCaveat: false },
          ]),
      });
      const RENDERER_NAME = 0x9246;
      const { prototype } = WebGL2RenderingContext;
      // oxlint-disable-next-line typescript/unbound-method -- The stand-in calls it on its own object.
      prototype.getParameter = new Proxy(prototype.getParameter, {
        apply: (getParameter, gl, [name]) =>
          name === RENDERER_NAME ? 'A graphics chip' : Reflect.apply(getParameter, gl, [name]),
      });
    });
    const refusedByGraphics: string[] = [];
    page.on('console', (message) => {
      if (message.text().includes('GL_INVALID')) {
        refusedByGraphics.push(message.text());
      }
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const picture = page.waitForResponse(/village-film.*\.webp/, { timeout: 45_000 });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'On this page' })
      .getByRole('button', { name: /The map/ })
      .click();
    await picture;
    const village = page.locator('[data-part="map"]');
    await expect(village).toBeInViewport();
    await expect(village.locator('canvas').nth(1)).toBeVisible();
    // A film cannot be turned.
    await expect(village.getByText('Drag to look around')).toBeHidden();
    // What the graphics chip refuses is left out of the picture without a word on the page.
    expect(refusedByGraphics).toEqual([]);
  });

  test('the page looks the same after the menu took it to its last part and back', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const menu = page.getByRole('navigation', { name: 'On this page' });
    const goTo = async (part: RegExp, target: string) => {
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await menu.getByRole('button', { name: part }).click();
      await expect(page.locator(`[data-part="${target}"]`)).toBeInViewport({ timeout: 15_000 });
    };
    // The menu passes the part for officers faster than its photos move.
    await goTo(/How to join/, 'join');
    await goTo(/Who it is for/, 'who');

    // Just above that part its first photo is small again, not left at the size of the screen.
    const officers = page.locator('[data-part="officers"]');
    const photo = officers.locator('img').first();
    await officers.evaluate((part) => {
      // The slides are held in place inside this part, in a box that the scroll library puts around them.
      const top = (part.querySelector('.pin-spacer') ?? part).getBoundingClientRect().top;
      window.scrollTo(0, window.scrollY + top - 300);
    });
    await expect
      .poll(
        async () => {
          const box = await photo.boundingBox();
          const wide = page.viewportSize()?.width ?? 0;
          return box !== null && box.width < wide * 0.6;
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  });

  test('on the way back up, the first photo of the officers does not fill the screen', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const pickInMenu = async (name: RegExp) => {
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await page
        .getByRole('navigation', { name: 'On this page' })
        .getByRole('button', { name })
        .click();
    };
    await expect(page.locator('.pin-spacer').first()).toBeAttached();
    await pickInMenu(/How to join/);
    await expect(page.locator('[data-part="join"]')).toBeInViewport();
    await page.waitForTimeout(1500);
    await pickInMenu(/For officers/);
    // The widest that the photo gets once the page is back above the part, as a share of the window.
    const widest = await page.evaluate(
      () =>
        new Promise<number>((done) => {
          const part = document.querySelector('[data-part="officers"] .pin-spacer');
          const photo = part?.querySelector('[class*="_frame_"]');
          const start = performance.now();
          let most = 0;
          const look = () => {
            if (part && photo && part.getBoundingClientRect().top > 0) {
              most = Math.max(most, photo.getBoundingClientRect().width / window.innerWidth);
            }
            if (performance.now() - start < 3500) {
              requestAnimationFrame(look);
            } else {
              done(most);
            }
          };
          look();
        }),
    );
    expect(widest).toBeGreaterThan(0);
    expect(widest).toBeLessThan(0.6);
  });

  test('one quick swipe moves the officers by one slide, however far the page would glide', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'A glide after a finger is for touch screens.');
    await page.goto('/');
    const part = page.locator('[data-part="officers"] .pin-spacer');
    await expect(part).toBeAttached();
    const scrollInto = (share: number) =>
      part.evaluate((box, into) => {
        const { top, height } = box.getBoundingClientRect();
        window.scrollTo(0, window.scrollY + top + (height - window.innerHeight) * into);
      }, share);
    // The photo is almost as large as the screen.
    await scrollInto(0.17);
    const counter = part.locator('[class*="_officerNumber_"]');
    const shown = async () =>
      (await counter.isVisible()) ? Number(await counter.textContent()) : 0;
    await expect.poll(shown).toBe(0);
    for (const slide of [1, 2]) {
      await page.evaluate(() => {
        document.body.dispatchEvent(new Event('touchstart', { bubbles: true }));
        document.body.dispatchEvent(new Event('touchend', { bubbles: true }));
      });
      // The page glides on toward the end of the part after the finger left.
      await scrollInto(0.8);
      await expect.poll(shown).toBe(slide);
      await page.waitForTimeout(1200);
      expect(await shown()).toBe(slide);
    }
  });

  test('a finger on the screen stops a page that the menu set in motion', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.pin-spacer').first()).toBeAttached();
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'On this page' })
      .getByRole('button', { name: /For officers/ })
      .click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    const moved = await page.evaluate(async () => {
      document.body.dispatchEvent(new Event('touchstart', { bubbles: true }));
      await new Promise((go) => setTimeout(go, 100));
      const from = window.scrollY;
      await new Promise((go) => setTimeout(go, 400));
      return Math.abs(window.scrollY - from);
    });
    expect(moved).toBeLessThan(2);
  });

  test('the menu leads to a part also when it is pressed before the motion of the page arrived', async ({
    page,
  }) => {
    // On a slow connection the code that moves things comes seconds after the page.
    await page.route(/front-motion/, async (route) => {
      await new Promise((resolve) => {
        setTimeout(resolve, 3000);
      });
      await route.continue();
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'On this page' })
      .getByRole('button', { name: /The map/ })
      .click();

    // The parts that are held in place make the page longer once that code is there.
    await expect(page.locator('.pin-spacer').first()).toBeAttached({ timeout: 15_000 });
    await expect(page.locator('[data-part="map"]')).toBeInViewport({ timeout: 15_000 });
  });

  test('the home page is a plain page for someone who asked for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Nothing is pinned or slid in: the page is as long as its parts, and every part can be read.
    await expect(page.getByRole('button', { name: 'Next photo' })).toHaveCount(0);
    const steps = page.locator('[data-part="visitors"]').getByRole('heading', { level: 2 });
    await expect(steps).toHaveCount(3);
    for (const step of await steps.all()) {
      await step.scrollIntoViewIfNeeded();
      await expect(step).toBeVisible();
    }
    await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Terms' })).toBeVisible();
  });

  test('nothing sticks out of the home page sideways', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('contentinfo').scrollIntoViewIfNeeded();

    const [wide, window] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(wide).toBe(window);
  });
});
