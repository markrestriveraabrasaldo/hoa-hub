import { expect, type Page, test } from '@playwright/test';

// The street map is outside our control, so these tests answer in its place (TEST-6).
const STREET_MAP = 'https://tiles.openfreemap.org/**';
const STYLE = {
  version: 8,
  sources: {
    openmaptiles: {
      type: 'vector',
      tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'],
      maxzoom: 14,
      attribution: 'Made-up street map',
    },
  },
  layers: [],
};
// Served in development only. It shows a made-up village.
const TEST_PAGE = '/test-pages/map.html';

const map = (page: Page) => page.getByRole('region', { name: 'Map of the test village' });
const unavailable = (page: Page) => page.getByText('Map details unavailable');

/** How many different colors the map has drawn. A plain background is one. */
async function colorsDrawn(page: Page): Promise<number> {
  const picture = await map(page).screenshot();
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    // The middle of the map, where the lots are and no button is.
    const { data } = context?.getImageData(
      image.width * 0.2,
      image.height * 0.3,
      image.width * 0.6,
      image.height * 0.4,
    ) ?? { data: [] };
    const colors = new Set<string>();
    for (let index = 0; index < data.length; index += 4) {
      colors.add(`${data[index]},${data[index + 1]},${data[index + 2]}`);
    }
    return colors.size;
  }, picture.toString('base64'));
}

test('the lots, places and roads show on a plain background when the street map is blocked', async ({
  page,
}) => {
  await page.route(STREET_MAP, (route) => route.abort());

  await page.goto(TEST_PAGE);

  await expect(unavailable(page)).toBeVisible();
  await expect.poll(() => colorsDrawn(page)).toBeGreaterThan(3);
});

test('the note shows when the street map answers but its tiles do not load', async ({ page }) => {
  await page.route(STREET_MAP, (route) =>
    route.request().url().endsWith('.pbf')
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: STYLE }),
  );

  await page.goto(TEST_PAGE);

  await expect(unavailable(page)).toBeVisible();
  await expect.poll(() => colorsDrawn(page)).toBeGreaterThan(3);
});

test('the street map is credited, and there is no note when it loads', async ({ page }) => {
  let tilesSent = 0;
  await page.route(STREET_MAP, (route) => {
    if (route.request().url().endsWith('.pbf')) {
      tilesSent += 1;
      return route.fulfill({ body: '', contentType: 'application/x-protobuf' });
    }
    return route.fulfill({ json: STYLE });
  });

  await page.goto(TEST_PAGE);

  await expect.poll(() => tilesSent).toBeGreaterThan(0);
  await expect(page.getByText('Made-up street map')).toBeAttached();
  await expect.poll(() => colorsDrawn(page)).toBeGreaterThan(3);
  await expect(unavailable(page)).toBeHidden();
});
