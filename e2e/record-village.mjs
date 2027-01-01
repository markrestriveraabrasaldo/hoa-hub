/**
 * Draws the film of the 3D village that slow devices get, as pictures in
 * `apps/web/src/features/site/village-film`. Run it again after a change to
 * the village or to its flight, while `pnpm dev` runs:
 *
 *   node e2e/record-village.mjs
 *
 * `SHAPE=wide` or `SHAPE=tall` draws only one of the two.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const SITE = 'http://localhost:5173';
const FOLDER = new URL('../apps/web/src/features/site/village-film/', import.meta.url);
const FRAMES = 128;
const SHAPES = [
  { name: 'wide', width: 1920, height: 1080, scale: 1.5, quality: 0.65 },
  { name: 'tall', width: 540, height: 1080, scale: 2, quality: 0.6 },
];

const browser = await chromium.launch({
  // Another Chromium than the one that Playwright brings.
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

async function record(shape) {
  const { name } = shape;
  await mkdir(new URL(`${name}/`, FOLDER), { recursive: true });
  // Drawn larger and made smaller, so that edges are smooth.
  const page = await browser.newPage({
    viewport: { width: shape.width, height: shape.height },
    deviceScaleFactor: shape.scale,
  });
  await page.route('**/record', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<canvas style="position:fixed;inset:0;width:100vw;height:100vh"></canvas>',
    }),
  );
  await page.goto(`${SITE}/record`);
  await page.evaluate(async ({ width, height, quality }) => {
    const { makeVillageScene } = await import('/src/features/site/village-scene.js');
    const { momentAt } = await import('/src/features/site/village-flight.ts');
    const canvas = document.querySelector('canvas');
    const film = new OffscreenCanvas(width, height);
    const pen = film.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    let drawn = null;
    const scene = await makeVillageScene(canvas, {
      onframe: () => {
        // The sky behind the village, as `.look .village` has it.
        pen.fillStyle = '#0f2a1f';
        pen.fillRect(0, 0, width, height);
        pen.save();
        pen.translate(width / 2, height * 0.38);
        pen.scale(width * 1.2, height * 0.7);
        const sky = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
        sky.addColorStop(0, 'rgb(28, 59, 46)');
        sky.addColorStop(0.7, '#0f2a1f');
        pen.fillStyle = sky;
        pen.fillRect(-2, -2, 4, 4);
        pen.restore();
        pen.drawImage(canvas, 0, 0, width, height);
        drawn?.();
      },
    });
    window.pictureAt = async (time) => {
      const isDrawn = new Promise((done) => {
        drawn = done;
      });
      scene.show(momentAt(time));
      await isDrawn;
      const blob = await film.convertToBlob({ type: 'image/webp', quality });
      return [...new Uint8Array(await blob.arrayBuffer())];
    };
  }, shape);
  const { start, end } = await page.evaluate(async () => {
    const { FLIGHT_START, FLIGHT_END } = await import('/src/features/site/village-flight.ts');
    return { start: FLIGHT_START, end: FLIGHT_END };
  });
  const every = Number(process.env.EVERY ?? 1);
  let size = 0;
  for (let frame = 0; frame < FRAMES; frame += every) {
    const time = start + ((end - start) * frame) / (FRAMES - 1);
    const picture = await page.evaluate(
      (at) => window.pictureAt(at),
      // The very first picture is the same as the one before it: nothing new would be drawn.
      frame === 0 ? time + 0.02 : time,
    );
    size += picture.length;
    await writeFile(
      new URL(`${name}/${String(frame).padStart(3, '0')}.webp`, FOLDER),
      Uint8Array.from(picture),
    );
  }
  process.stdout.write(`${name}: ${FRAMES / every} pictures, ${Math.round(size / 1024)} KB\n`);
}

const only = process.env.SHAPE;
await Promise.all(SHAPES.filter(({ name }) => only === undefined || name === only).map(record));
await browser.close();
