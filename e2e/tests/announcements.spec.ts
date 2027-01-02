import { type Browser, expect, type Page, test } from '@playwright/test';
import { openPage } from './open-page.js';

/** Signs someone in on a device of their own. */
async function pageOf(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(`${name}@hoa-hub.test`);
  await page.getByLabel('Password', { exact: true }).fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('navigation', { name: 'Main' }).waitFor();
  return page;
}

/** It starts off for every HOA, until a Product Owner turns it on. */
async function turnOn(browser: Browser): Promise<void> {
  const owner = await pageOf(browser, 'sam.navarro');
  await owner.goto('/hoas');
  await owner.getByRole('button', { name: 'Open WC-3A' }).click();
  await owner.getByRole('button', { name: 'Features' }).click();
  const announcements = owner.getByRole('switch', { name: 'Announcements' });
  await expect(announcements).toBeVisible();
  if (!(await announcements.isChecked())) {
    await announcements.click();
  }
  await expect(announcements).toBeChecked();
  await owner.context().close();
}

async function post(
  admin: Page,
  { title, text, forResidents }: { title: string; text: string; forResidents: boolean },
): Promise<void> {
  await admin.goto('/announcements/new');
  await admin.getByLabel('Title').fill(title);
  await admin.getByLabel('Text').fill(text);
  if (forResidents) {
    await admin.getByRole('radio', { name: /Residents only/ }).check();
  }
  await expect(admin.getByText('Do not name residents.')).toBeVisible();
  await admin.getByRole('button', { name: 'See it first' }).click();
  const preview = admin.getByRole('dialog', { name: 'What residents will see' });
  await expect(preview.getByRole('heading', { name: title })).toBeVisible();
  await preview.getByRole('radio', { name: 'When opened' }).check();
  await expect(preview.getByText(text)).toBeVisible();
  await preview.getByRole('button', { name: 'Close' }).click();
  await admin.getByRole('button', { name: 'Post announcement' }).click();
  await admin.getByRole('button', { name: 'Post now' }).click();
  await expect(admin.getByRole('heading', { level: 2, name: title })).toBeVisible();
  await expect(admin).toHaveURL(/\/announcements\/\d+$/);
}

// add-announcements, task 2.4. Both sizes would share the member whose list marks what is new.
// The unit tests cover the wide pages.
test('an admin posts, a member reads it, and a guard does not see a post for residents', async ({
  browser,
}, { project }) => {
  test.skip(
    project.name !== 'phone',
    'What is new for a member changes when another test reads it.',
  );
  test.slow();
  const stamp = String(Date.now());
  const forAll = `Car stickers are ready, ${stamp}`;
  const forResidents = `General assembly, ${stamp}`;

  await turnOn(browser);

  const admin = await pageOf(browser, 'liza.tan');
  await openPage(admin, 'Announcements');
  await expect(admin.getByRole('heading', { level: 1, name: 'Announcements' })).toBeVisible();
  await post(admin, {
    title: forAll,
    text: 'Get yours at the HOA office. See https://example.test/stickers for what to bring.',
    forResidents: false,
  });
  await post(admin, {
    title: forResidents,
    text: 'All owners are invited to the clubhouse on Sunday at 3 PM.',
    forResidents: true,
  });

  // A member has both, marked as new, and only reads.
  const member = await pageOf(browser, 'maria.lopez');
  const tabs = member.getByRole('navigation', { name: 'Main' });
  await tabs.getByRole('link', { name: /^News/ }).click();
  await expect(member.getByRole('heading', { level: 1, name: 'Announcements' })).toBeVisible();
  const card = member.getByRole('link', { name: new RegExp(forResidents) });
  await expect(card).toContainText('New');
  await expect(member.getByRole('link', { name: new RegExp(forAll) })).toContainText('New');
  await card.click();
  const letter = member.getByRole('article');
  await expect(letter.getByRole('heading', { level: 2, name: forResidents })).toBeVisible();
  await expect(letter.getByText('All owners are invited to the clubhouse')).toBeVisible();
  await expect(member.getByRole('textbox')).toHaveCount(0);
  await expect(member.getByRole('button', { name: /Delete|Edit|End it now/ })).toHaveCount(0);
  // Seen: back in the list, nothing is new.
  await member.getByRole('link', { name: 'Back to announcements' }).click();
  await expect(member.getByRole('link', { name: new RegExp(forAll) })).toBeVisible();
  await expect(member.getByRole('link', { name: new RegExp(forAll) })).not.toContainText('New');
  // The web address is text, not a link.
  await member.getByRole('link', { name: new RegExp(forAll) }).click();
  await expect(letter.getByRole('heading', { level: 2, name: forAll })).toBeVisible();
  await expect(letter.getByText(/See https:\/\/example\.test\/stickers/)).toBeVisible();
  await expect(letter.getByRole('link')).toHaveCount(0);
  // An older post is found by a word in it.
  await member.getByRole('link', { name: 'Back to announcements' }).click();
  await member.getByLabel('Search announcements').fill(`clubhouse ${stamp}`);
  await expect(member.getByRole('link', { name: new RegExp(forResidents) })).toBeVisible();
  await expect(member.getByRole('link', { name: new RegExp(forAll) })).toHaveCount(0);
  await member.context().close();

  // A guard has the one for everyone, and nothing of the one for residents.
  const guard = await pageOf(browser, 'ben.aquino');
  await guard
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: /^News/ })
    .click();
  await expect(guard.getByRole('link', { name: new RegExp(forAll) })).toBeVisible();
  await expect(guard.getByRole('link', { name: new RegExp(forResidents) })).toHaveCount(0);
  await guard.context().close();

  // The admin sees how many have seen it, and takes both away again.
  await admin.goto('/announcements');
  for (const title of [forAll, forResidents]) {
    const row = admin.getByRole('link', { name: new RegExp(title) });
    await expect(row).toContainText(/\d+ of \d+ have seen it/);
    await row.click();
    await expect(admin.getByRole('article').getByRole('heading', { name: title })).toBeVisible();
    await admin.getByRole('button', { name: 'Delete' }).click();
    await admin
      .getByRole('group', { name: 'Delete this announcement?' })
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(admin).toHaveURL(/\/announcements$/);
    await expect(admin.getByRole('link', { name: new RegExp(title) })).toHaveCount(0);
  }
  await admin.context().close();
});

/** Gives a lot of the admin's HOA another name, in the lot list. */
async function renameLot(admin: Page, from: string, to: string): Promise<void> {
  await admin.goto('/lots');
  await admin.getByRole('button', { name: `Open ${from}`, exact: true }).click();
  await admin.getByLabel('Lot name').fill(to);
  await admin.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(admin.getByText(`${to} is saved.`)).toBeVisible();
}

// add-posts-for-phases-and-blocks, task 2.3.
test('an admin posts to one block, and only a member who lives there sees it', async ({ browser }, {
  project,
}) => {
  test.skip(project.name !== 'phone', 'Both sizes would rename the same lot.');
  test.slow();
  const title = `No water in Block 2, ${String(Date.now())}`;
  await turnOn(browser);
  const admin = await pageOf(browser, 'liza.tan');
  await renameLot(admin, 'Lot 2', 'Block 2, Lot 2');
  try {
    await admin.goto('/announcements/new');
    await admin.getByLabel('Title').fill(title);
    await admin.getByLabel('Text').fill('The pipe of your block is repaired on Saturday.');
    await admin.getByRole('radio', { name: /Some (phases or )?blocks/ }).check();
    const toBlocks = admin.getByRole('button', { name: /Show the blocks/ });
    if ((await toBlocks.count()) > 0) {
      await toBlocks.first().click();
    }
    await admin.getByRole('button', { name: 'Block 2', exact: true }).click();
    await expect(admin.getByText('Reaches').locator('..')).toContainText('1 resident');
    await admin.getByRole('button', { name: 'Post announcement' }).click();
    await admin.getByRole('button', { name: 'Post now' }).click();
    await expect(admin.getByRole('heading', { level: 2, name: title })).toBeVisible();
    await expect(admin.getByRole('article')).toContainText(/For .*Block.2/);
    await expect(admin.getByText('Not counted', { exact: true })).toBeVisible();

    const inside = await pageOf(browser, 'ana.cruz');
    await inside.goto('/announcements');
    await inside.getByRole('link', { name: new RegExp(title) }).click();
    await expect(inside.getByRole('article')).toContainText(/For .*Block.2/);
    await inside.context().close();

    const address = new URL(admin.url()).pathname;
    for (const name of ['maria.lopez', 'ben.aquino']) {
      const outside = await pageOf(browser, name);
      await outside.goto('/announcements');
      await expect(outside.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(
        outside.getByText(/From your HOA office|has not posted anything yet/).first(),
      ).toBeVisible();
      await expect(outside.getByRole('link', { name: new RegExp(title) })).toHaveCount(0);
      // Nor by its address.
      await outside.goto(address);
      await expect(outside.getByRole('alert')).toBeVisible();
      await expect(outside.getByText(title)).toHaveCount(0);
      await outside.context().close();
    }

    await admin.getByRole('button', { name: 'Delete' }).click();
    await admin
      .getByRole('group', { name: 'Delete this announcement?' })
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(admin).toHaveURL(/\/announcements$/);
  } finally {
    await renameLot(admin, 'Block 2, Lot 2', 'Lot 2');
    await admin.context().close();
  }
});

// add-photo-preview, task 1.4. A real browser opens, cuts and draws the picture.
test('an admin crops a photo, and only the part in the frame is left', async ({ browser }) => {
  await turnOn(browser);
  const admin = await pageOf(browser, 'liza.tan');
  await admin.goto('/announcements/new');
  const picture = await admin.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1000;
    return canvas.toDataURL('image/png').replace(/^.*,/, '');
  });
  await admin.getByLabel('Add one photo').setInputFiles({
    name: 'pool.png',
    mimeType: 'image/png',
    buffer: Buffer.from(picture, 'base64'),
  });
  const chosen = admin.getByRole('img', { name: 'The one you chose' });
  const size = () =>
    chosen.evaluate((image) =>
      image instanceof HTMLImageElement ? [image.naturalWidth, image.naturalHeight] : [],
    );
  await expect.poll(size).toEqual([800, 1000]);

  await admin.getByRole('button', { name: 'Crop' }).click();
  const crop = admin.getByRole('dialog', { name: 'Crop the photo' });
  await crop.getByText('Wide', { exact: true }).click();
  await crop.getByRole('slider', { name: 'Zoom' }).fill('2');
  await expect(crop.getByRole('button', { name: 'Use this photo' })).toBeInViewport({ ratio: 1 });
  await crop.getByRole('button', { name: 'Use this photo' }).click();
  await expect(crop).toBeHidden();
  await expect(admin.getByText('pool.jpg')).toBeVisible();
  // Half of the width, in the shape of the notice board.
  await expect.poll(size).toEqual([400, 225]);

  await admin.getByRole('button', { name: 'See it larger' }).click();
  await expect(admin.getByRole('dialog', { name: 'pool.jpg' })).toBeVisible();
  await admin.keyboard.press('Escape');
  await expect(admin.getByRole('dialog')).toBeHidden();
  await admin.getByRole('button', { name: 'Remove' }).click();
  await expect(chosen).toBeHidden();
  await admin.context().close();
});
