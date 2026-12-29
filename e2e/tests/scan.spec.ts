import { writeFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** A video of the QR code on the page, for the browser to use as its camera. */
async function filmQrCode(page: Page, file: string): Promise<void> {
  const code = page.getByRole('img', { name: 'QR code of this pass' });
  const side = Number((await code.getAttribute('viewBox'))?.split(' ')[2]);
  const path = (await code.locator('path').getAttribute('d')) ?? '';
  const width = 640;
  const height = 480;
  const dot = 8;
  const left = Math.floor((width - side * dot) / 2);
  const top = Math.floor((height - side * dot) / 2);
  // A plane of light, white where nothing is drawn, and two planes without color.
  const light = new Uint8Array(width * height).fill(235);
  for (const [, x, y] of path.matchAll(/M(\d+) (\d+)/g)) {
    for (let row = 0; row < dot; row += 1) {
      const start = (top + Number(y) * dot + row) * width + left + Number(x) * dot;
      light.fill(16, start, start + dot);
    }
  }
  const frame = [Buffer.from('FRAME\n'), light, new Uint8Array((width * height) / 2).fill(128)];
  await writeFile(
    file,
    Buffer.concat([
      Buffer.from(`YUV4MPEG2 W${String(width)} H${String(height)} F10:1 Ip A1:1 C420\n`),
      ...frame,
      ...frame,
    ]),
  );
}

test('a guard scans the QR code of a visitor with the camera', async ({
  page,
  browser,
  playwright,
}, testInfo) => {
  const visitor = `Scanned ${testInfo.project.name} ${String(Date.now())}`;
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await page.getByRole('link', { name: 'Passes', exact: true }).click();
  await page.getByRole('link', { name: 'New pass' }).click();
  await page.getByLabel('Visitor’s name').fill(visitor);
  const starts = await page.getByLabel('Starts').inputValue();
  const ends = new Date(new Date(`${starts}Z`).getTime() + 2 * 60 * 60 * 1000);
  await page.getByLabel('Ends').fill(ends.toISOString().slice(0, 16));
  await page.getByRole('button', { name: 'Create pass' }).click();
  const code = await page.getByText(/^[2-9A-Z]{4} [2-9A-Z]{4}$/).innerText();
  const film = testInfo.outputPath('camera.y4m');
  await filmQrCode(page, film);

  const { launchOptions, baseURL = '' } = testInfo.project.use;
  const phone = await playwright.chromium.launch({
    ...launchOptions,
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${film}`,
    ],
  });
  try {
    const guard = await (await phone.newContext({ baseURL })).newPage();
    await signIn(guard, 'rico.santos@hoa-hub.test');
    await guard.getByLabel(/North Gate/).check();
    await guard.getByRole('button', { name: 'Go on duty' }).click();
    // The camera sees the code at once. The pass starts a little later.
    await expect(guard.getByText('Not yet valid')).toBeVisible();
    await expect(guard.getByText(visitor)).toBeVisible();
    await expect(guard.getByText('Greenfield Village · Phase 2, Lot 14')).toBeVisible();
    await expect(guard.getByText('Juan Cruz')).toBeHidden();
  } finally {
    await phone.close();
  }

  // Another phone, which has no camera, at a gate that does not cover the lot.
  const guard = await (await browser.newContext({ baseURL })).newPage();
  await signIn(guard, 'rico.santos@hoa-hub.test');
  await guard.getByLabel(/South Gate/).check();
  await guard.getByRole('button', { name: 'Go on duty' }).click();
  await guard.getByLabel('Backup code').fill(code.toLowerCase());
  await guard.getByRole('button', { name: 'Check code' }).click();
  await expect(guard.getByText('Wrong gate')).toBeVisible();
  await expect(guard.getByText('Use North Gate.')).toBeVisible();

  await page.getByRole('button', { name: 'Cancel pass' }).click();
  await page.getByRole('button', { name: 'Cancel pass' }).click();
  await expect(page.getByRole('heading', { name: 'Pass cancelled' })).toBeVisible();
  await guard.getByRole('button', { name: 'Scan next' }).click();
  await guard.getByLabel('Backup code').fill(code);
  await guard.getByRole('button', { name: 'Check code' }).click();
  await expect(guard.getByText('Cancelled', { exact: true })).toBeVisible();
});

/** This many hours from now, on a clock in Manila. */
const inManila = (hours: number): string =>
  new Date(Date.now() + (8 + hours) * 60 * 60 * 1000).toISOString().slice(0, 16);

test('a guard checks the IDs and lets the visitor in, once, and out again', async ({
  page,
  browser,
}, testInfo) => {
  const visitor = `Came in ${testInfo.project.name} ${String(Date.now())}`;
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await page.getByRole('link', { name: 'Passes', exact: true }).click();
  await page.getByRole('link', { name: 'New pass' }).click();
  await page.getByLabel('Visitor’s name').fill(visitor);
  await page.getByRole('button', { name: 'One more' }).click();
  await page.getByLabel('Starts').fill(inManila(0));
  await page.getByLabel('Ends').fill(inManila(2));
  await page.getByRole('button', { name: 'Create pass' }).click();
  const code = await page.getByText(/^[2-9A-Z]{4} [2-9A-Z]{4}$/).innerText();

  const { baseURL = '' } = testInfo.project.use;
  const guard = await (await browser.newContext({ baseURL })).newPage();
  await signIn(guard, 'rico.santos@hoa-hub.test');
  await guard.getByLabel(/North Gate/).check();
  await guard.getByRole('button', { name: 'Go on duty' }).click();
  await guard.getByLabel('Backup code').fill(code);
  await guard.getByRole('button', { name: 'Check code' }).click();
  await expect(guard.getByText('Valid', { exact: true })).toBeVisible();
  // The guard sends them away first. That is no visit, so the pass still works.
  await guard.getByRole('button', { name: 'Refuse entry' }).click();
  await guard.getByLabel('No ID').check();
  await guard.getByRole('button', { name: 'Refuse entry' }).click();
  await expect(guard.getByText('Entry refused')).toBeVisible();
  await guard.getByRole('button', { name: 'Scan next' }).click();
  await guard.getByLabel('Backup code').fill(code);
  await guard.getByRole('button', { name: 'Check code' }).click();
  await guard.getByLabel('Person 1: ID type').selectOption('Passport');
  await expect(guard.getByRole('button', { name: /check every ID first/ })).toBeVisible();
  await guard.getByLabel('Person 2: ID type').selectOption('Company ID');
  await guard.getByLabel(`The name on the ID is ${visitor}`).check();
  await guard.getByRole('button', { name: 'Check in', exact: true }).click();
  await expect(guard.getByText(/^Checked in \d/)).toBeVisible();
  // The way starts at the gate where the visitor stands.
  await expect(guard.getByText('North Gate to Phase 2, Lot 14')).toBeVisible();
  await expect(guard.getByRole('region', { name: 'Map of the way' })).toBeVisible();

  // The same code again, such as a screenshot that someone passed on.
  await guard.getByRole('button', { name: 'Scan next' }).click();
  await guard.getByLabel('Backup code').fill(code);
  await guard.getByRole('button', { name: 'Check code' }).click();
  await expect(guard.getByText('Already used')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Checked in', { exact: true }).first()).toBeVisible();

  // The visitor leaves.
  await expect(guard.getByText(/Checked in at North Gate/)).toBeVisible();
  await guard.getByRole('button', { name: 'Check out' }).click();
  await expect(guard.getByText(/^Checked out \d/)).toBeVisible();
  await page.reload();
  await expect(page.getByText('Checked out', { exact: true }).first()).toBeVisible();

  // Who made the pass was told each time.
  await page.goto('/passes');
  await page.getByRole('link', { name: 'Notifications' }).click();
  const today = page.getByRole('list', { name: 'Today' });
  for (const what of ['checked out', 'checked in', 'was refused']) {
    await expect(
      today.getByRole('link', { name: `${visitor} ${what} at North Gate` }),
    ).toBeVisible();
  }
});
