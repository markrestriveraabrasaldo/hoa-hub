import { expect, type Page, test } from '@playwright/test';
import { openPage } from './open-page.js';
import { inManila, pickDate } from './pick-date.js';

// Made up by `pnpm db:seed`, for local use and CI only.
const PASSWORD = 'hoa-hub-local-only';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** A picture of several MB, as a phone makes them: dots of any color, which do not get small in a PNG. */
async function largePhoto(page: Page): Promise<Buffer> {
  const address = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1000;
    const pen = canvas.getContext('2d');
    const dots = new ImageData(canvas.width, canvas.height);
    dots.data.forEach((_, at) => {
      dots.data[at] = at % 4 === 3 ? 255 : Math.random() * 255;
    });
    pen?.putImageData(dots, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(address.split(',')[1] ?? '', 'base64');
}

test('an HOA Admin charges a lot, and its member sees the bill', async ({
  page,
  browser,
}, testInfo) => {
  // Its own charge for every run, because the database is shared.
  const description = `Test charge ${testInfo.project.name} ${String(Date.now())}`;
  const adminContext = await browser.newContext(testInfo.project.use);
  const admin = await adminContext.newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await openPage(admin, 'Dues');
  await admin.getByLabel('Search lots').fill('Lot 14');
  await admin.getByRole('link', { name: 'Bills of Phase 2, Lot 14' }).click();
  await expect(admin.getByRole('heading', { level: 1, name: 'Phase 2, Lot 14' })).toBeVisible();

  await admin.getByLabel('Description').fill(description);
  await admin.getByLabel('Amount', { exact: true }).fill('200.50');
  // More than a month away, so that the calendar has to turn.
  const dueOn = inManila(40 * 24).slice(0, 10);
  const due = new Date(dueOn).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
  await pickDate(admin, 'Due date', dueOn);
  await admin.getByRole('button', { name: 'Add charge' }).click();
  await admin.getByRole('button', { name: 'Yes, charge' }).click();
  await expect(admin.getByText('on the bills of Phase 2, Lot 14')).toBeVisible();

  await signIn(page, 'juan.cruz@hoa-hub.test');
  await expect(page.getByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();
  const bill = page.getByRole('listitem').filter({ hasText: description });
  await expect(bill).toContainText(`one-off · due ${due}`);
  await expect(bill).toContainText('200.50');

  await openPage(admin, 'Audit trail');
  await expect(
    admin.getByText(`charged Phase 2, Lot 14 ₱200.50, due ${due}`).first(),
  ).toBeVisible();
  await adminContext.close();
});

test('a member sends a payment with a photo, corrects it and takes it back', async ({
  page,
  browser,
}, testInfo) => {
  const reference = `GC ${testInfo.project.name} ${String(Date.now())}`;
  const adminContext = await browser.newContext(testInfo.project.use);
  const admin = await adminContext.newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  await openPage(admin, 'Dues');
  await admin.getByRole('link', { name: 'Monthly dues' }).click();
  await admin.getByRole('button', { name: 'Change the monthly dues' }).click();
  await admin.getByLabel('Where members pay').fill('GCash: 0917 000 0000');
  await admin.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(admin.getByText('The monthly dues are saved.')).toBeVisible();
  await adminContext.close();

  await signIn(page, 'juan.cruz@hoa-hub.test');
  await page.getByRole('link', { name: 'Submit a payment' }).click();
  // The browser without a window, as on CI, has nobody to ask and refuses to copy by itself.
  await page.context().grantPermissions(['clipboard-write']);
  await page.getByRole('button', { name: 'Copy 0917 000 0000' }).click();
  await expect(page.getByText('Copied', { exact: true })).toBeVisible();
  await page.getByLabel('Amount paid').fill('10000000');
  // Leaving by accident keeps what was typed.
  await page.getByRole('link', { name: 'Back to bills' }).click();
  await page.getByRole('button', { name: 'Stay here' }).click();
  await expect(page.getByLabel('Amount paid')).toHaveValue('10000000');
  await pickDate(page, 'Date paid', inManila(-24).slice(0, 10));
  await page.getByLabel('Reference number').fill(reference);
  await page.getByLabel('Add receipt photo').setInputFiles({
    name: 'receipt.png',
    mimeType: 'image/png',
    buffer: await largePhoto(page),
  });
  await expect(page.getByText(/^Made smaller for you/)).toBeVisible();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sent for review' })).toBeVisible();

  // The member sees what they sent, and can look at it closely.
  await page.getByRole('button', { name: 'See it larger' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Amount paid').fill('9000000');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('9,000,000.00')).toBeVisible();

  await page.getByRole('button', { name: 'Cancel payment' }).click();
  await page.getByRole('button', { name: 'Yes, cancel it' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Payment cancelled' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to your payments' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: reference })).toContainText(
    'Cancelled',
  );
});

test('an HOA Admin approves what a member paid, and reverses it when the money comes back', async ({
  page,
  browser,
}, testInfo) => {
  // A different amount for every run, to find it in the shared list.
  const amount = `1${String((Date.now() % 900) + 100)}.${testInfo.project.name === 'phone' ? '11' : '22'}`;
  await signIn(page, 'juan.cruz@hoa-hub.test');
  await page.getByRole('link', { name: 'Submit a payment' }).click();
  await page.getByLabel('Amount paid').fill(amount);
  await pickDate(page, 'Date paid', inManila(-24).slice(0, 10));
  await page.getByLabel('Add receipt photo').setInputFiles({
    name: 'receipt.png',
    mimeType: 'image/png',
    buffer: await page.screenshot(),
  });
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sent for review' })).toBeVisible();
  await page.goto('/bills');
  await expect(page.getByText('No need to pay it again.')).toBeVisible();
  await page.goBack();
  const typed = Number(amount).toLocaleString('en', { minimumFractionDigits: 2 });

  const adminContext = await browser.newContext(testInfo.project.use);
  const admin = await adminContext.newPage();
  await signIn(admin, 'maria.lim@hoa-hub.test');
  // The number says that there is something to do.
  await admin.getByRole('link', { name: /^Payments, \d+ waiting$/ }).click();
  await admin.getByRole('button', { name: `Review ₱${typed} from Phase 2, Lot 14` }).click();
  const receipt = admin.getByRole('img', { name: 'Receipt from the member' });
  // The photo itself came from the storage, and not only its link.
  await expect
    .poll(() => receipt.evaluate((img) => (img instanceof HTMLImageElement ? img.naturalWidth : 0)))
    .toBeGreaterThan(0);
  await admin.getByRole('button', { name: 'See it larger' }).click();
  const large = admin.getByRole('dialog', { name: /^Receipt from / });
  await expect(large.getByText(`₱${typed}`)).toBeVisible();
  await large.getByRole('button', { name: 'Zoom in' }).click();
  await large.getByRole('button', { name: 'Zoom out' }).click();
  await large.getByRole('button', { name: 'Close' }).click();
  await admin.getByLabel('Reference number').fill(`E2E ${String(Date.now())}`);
  await admin.getByRole('button', { name: 'Approve' }).click();
  const stamp = admin.getByText('Approved', { exact: true });
  await expect(stamp).toBeVisible();
  // The large one, in its own space under the last amount.
  await expect(stamp).toHaveCSS('font-size', '24px');
  await admin.waitForFunction(() => document.getAnimations().length === 0);
  const lastAmount = await admin.getByText('Lot owes now').boundingBox();
  const stamped = await stamp.boundingBox();
  expect(stamped?.y).toBeGreaterThan((lastAmount?.y ?? Infinity) + (lastAmount?.height ?? 0));
  await expect(receipt).toBeHidden();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Payment approved' })).toBeVisible();
  const story = page.getByRole('list', { name: 'What happened' });
  await expect(story).toContainText(`All ₱${typed} was received`);

  // It turns out the money was returned.
  await admin.getByRole('button', { name: 'Reverse' }).click();
  await admin.getByLabel('Reason').fill('Bank transfer was returned');
  await admin.getByRole('button', { name: 'Reverse payment' }).click();
  await expect(admin.getByText('Reversed', { exact: true })).toBeVisible();

  // The report has it.
  await admin.keyboard.press('Escape');
  const [report] = await Promise.all([
    admin.waitForEvent('download'),
    admin.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  expect(report.suggestedFilename()).toBe('payments.csv');
  await adminContext.close();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Payment reversed' })).toBeVisible();
  await expect(page.getByText('Bank transfer was returned')).toBeVisible();
});

test('an HOA Admin goes from what all lots owe to the late ones, and comes back to them', async ({
  page,
}) => {
  await signIn(page, 'maria.lim@hoa-hub.test');
  await openPage(page, 'Dues');
  const lots = page.getByRole('list', { name: 'Balances' });

  await page.getByRole('button', { name: /^Overdue/ }).click();
  await expect(page.getByRole('heading', { name: 'Overdue lots, longest first' })).toBeVisible();
  await expect(lots.getByRole('listitem').first()).toContainText('Overdue since');
  await expect(lots.getByText('Paid up')).toHaveCount(0);
  await lots.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/dues\/lots\/\d+$/);

  await page.goBack();
  await expect(page.getByRole('button', { name: /^Overdue/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByRole('heading', { name: 'Balance of each lot' })).toBeVisible();
});
