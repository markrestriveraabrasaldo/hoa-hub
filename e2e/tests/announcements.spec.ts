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

  // It starts off for every HOA, until a Product Owner turns it on.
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
