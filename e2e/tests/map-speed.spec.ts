import { expect, type Page, test } from '@playwright/test';

/** A cheap phone: a quarter of the speed of this computer. */
const SLOWER_CPU = 4;
/** Slow 4G, as the browser's own tools have it: 1.6 megabits a second, and 150 ms there and back. */
const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
/**
 * The budget for a first visit (add-map, design Decision 13). Here the code of the app is already
 * in the browser, because the server for tests does not pack it as small as the real one.
 */
const OPENS_WITHIN = 6000;

/** Opens the map on a slow phone, once the app itself has loaded. */
async function openSlowMap(page: Page, email: string): Promise<number> {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Network.enable');
  // Not `page.route`, which would also keep the code out of the browser's cache.
  await browser.send('Network.setBlockedURLs', { urls: ['https://tiles.openfreemap.org/*'] });
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  // The code of the map is in the browser after this. Loading the page anew forgets the map itself.
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(page.getByText('Your home').first()).toBeVisible();
  await page.goto('/account');
  const map = page.getByRole('link', { name: 'Map', exact: true });
  await expect(map).toBeVisible();

  await browser.send('Network.emulateNetworkConditions', SLOW_4G);
  await browser.send('Emulation.setCPUThrottlingRate', { rate: SLOWER_CPU });
  const start = Date.now();
  await map.click();
  await expect(page.locator('.maplibregl-marker', { hasText: 'Your home' })).toBeVisible({
    timeout: 2 * OPENS_WITHIN,
  });
  return Date.now() - start;
}

/** Drags the map in a circle, and gives back the middle of the times between two pictures. */
async function dragMap(page: Page): Promise<number> {
  // The whole map: every lot is drawn, and nothing is left out for being out of sight.
  for (let step = 0; step < 4; step += 1) {
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await page.waitForTimeout(500);
  }
  const box = await page.getByRole('region', { name: 'HOA map' }).boundingBox();
  if (box === null) {
    throw new Error('The map is not on the page.');
  }
  const times = page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const pictures: number[] = [];
        const next = (now: number) => {
          pictures.push(now);
          if (pictures.length <= 60) {
            requestAnimationFrame(next);
          } else {
            resolve(pictures.slice(1).map((time, index) => time - (pictures[index] ?? time)));
          }
        };
        requestAnimationFrame(next);
      }),
  );
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 0; step < 40; step += 1) {
    await page.mouse.move(x + Math.sin(step / 6) * 90, y + Math.cos(step / 6) * 90);
  }
  await page.mouse.up();
  const sorted = (await times).toSorted((one, other) => one - other);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

test('a map of 2,000 lots opens in time and moves like a small one, on a slow phone', async ({
  browser,
}, { project }) => {
  test.skip(project.name !== 'phone', 'This is about phones.');
  test.slow();
  const small = await (await browser.newContext()).newPage();
  await openSlowMap(small, 'ana.reyes@hoa-hub.test');
  const smallMoves = await dragMap(small);
  await small.close();

  const large = await (await browser.newContext()).newPage();
  expect(await openSlowMap(large, 'paolo.reyes@hoa-hub.test')).toBeLessThan(OPENS_WITHIN);
  // Computers draw at very different speeds, and those without a graphics chip
  // slowly. The same computer with a map of a few lots says what to expect.
  expect(await dragMap(large)).toBeLessThan(smallMoves * 2.5);
});
