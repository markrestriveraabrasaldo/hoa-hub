import { expect, test } from '@playwright/test';

test('an open village is beside the folders on a wide screen, and over the page on a phone', async ({
  page,
}, { project }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('sam.navarro@hoa-hub.test');
  // Made up by `pnpm db:seed`, for local use and CI only.
  await page.getByLabel('Password').fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Estates and areas' }).click();

  const rows = page.getByRole('button', { name: /^Open / });
  const first = rows.first();
  await expect(first).toBeVisible();
  const name = (await first.getAttribute('aria-label'))?.replace('Open ', '') ?? '';
  const opened = page.getByRole('region', { name, exact: true });
  const folders = page.getByRole('heading', { level: 2 }).first();
  // Until the page has come in.
  await page.waitForFunction(() => document.getAnimations().length === 0);
  const before = await folders.boundingBox();
  await first.click();
  await expect(opened).toBeInViewport();
  await page.waitForFunction(() => document.getAnimations().length === 0);

  const [box, window] = [await opened.boundingBox(), page.viewportSize()];
  if (project.name !== 'phone') {
    const row = await first.boundingBox();
    expect(box?.x).toBeGreaterThan((row?.x ?? 0) + (row?.width ?? 0));
    await rows.nth(1).click();
    await expect(opened).toBeHidden();
    expect(await folders.boundingBox()).toEqual(before);
    return;
  }
  expect(box?.width).toBeGreaterThan((window?.width ?? 0) - 40);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan((window?.height ?? 0) - 40);
  await page.keyboard.press('Escape');
  await expect(opened).toBeHidden();
  await expect(first).toBeFocused();
  await first.click();
  await expect(opened).toBeInViewport();
  // Where a button of the page is, which must not get this press.
  const under = await page.getByRole('button', { name: 'New estate' }).boundingBox();
  await page.mouse.click((under?.x ?? 0) + 20, (under?.y ?? 0) + 20);
  await expect(opened).toBeHidden();
  await expect(page.getByLabel('Estate name')).toBeHidden();
  await expect(first).toBeFocused();
});
