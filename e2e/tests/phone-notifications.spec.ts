import { type Browser, expect, type Page, test } from '@playwright/test';

/**
 * Stands in for what the phone and its carrying service do, which a test
 * browser cannot: the phone says yes, and gives an address. Its key is no real
 * key, so our server keeps the device and never calls anyone for it.
 */
function fakePhone(endpoint: string): void {
  let permission = 'default';
  let current: object | null = null;
  const subscription = {
    endpoint,
    options: { applicationServerKey: null },
    toJSON: () => ({
      endpoint,
      keys: { p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22) },
    }),
    unsubscribe: () => {
      current = null;
      return Promise.resolve(true);
    },
  };
  const registration = {
    pushManager: {
      getSubscription: () => Promise.resolve(current),
      subscribe: () => {
        current = subscription;
        return Promise.resolve(subscription);
      },
    },
  };
  Object.defineProperty(navigator, 'serviceWorker', {
    value: Object.assign(new EventTarget(), {
      // `waiting` is a new version of the app, and there is none.
      ready: Promise.resolve(Object.assign(new EventTarget(), registration, { waiting: null })),
      getRegistration: () => Promise.resolve(registration),
      register: () => Promise.resolve(registration),
      startMessages: () => undefined,
    }),
  });
  Object.defineProperty(window, 'Notification', {
    value: {
      get permission() {
        return permission;
      },
      requestPermission: () => {
        permission = 'granted';
        return Promise.resolve(permission);
      },
    },
  });
}

async function signIn(page: Page, name: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(`${name}@hoa-hub.test`);
  await page.getByLabel('Password', { exact: true }).fill('hoa-hub-local-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('navigation', { name: 'Main' }).waitFor();
}

/** It starts off for every HOA, until a Product Owner turns it on. */
async function turnOnForHoa(browser: Browser): Promise<void> {
  const owner = await (await browser.newContext()).newPage();
  await signIn(owner, 'sam.navarro');
  await owner.goto('/hoas');
  await owner.getByRole('button', { name: 'Open WC-3A' }).click();
  await owner.getByRole('button', { name: 'Features' }).click();
  const phones = owner.getByRole('switch', { name: 'Phone notifications' });
  await expect(phones).toBeVisible();
  if (!(await phones.isChecked())) {
    await phones.click();
  }
  await expect(phones).toBeChecked();
  await owner.context().close();
}

// add-phone-notifications, task 2.6. Both sizes would share the choices of the one member.
test('a member turns notifications on, turns a group off, and signs out', async ({ browser }, {
  project,
}) => {
  test.skip(project.name !== 'phone', 'The choices of a member count for all their devices.');
  await turnOnForHoa(browser);

  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(
    fakePhone,
    `https://hoa-hub-test.notify.windows.com/${String(Date.now())}`,
  );
  await signIn(page, 'maria.lopez');
  await expect(page.getByRole('heading', { name: 'Notifications on this phone' })).toBeVisible();
  await page.getByRole('button', { name: 'Turn on notifications' }).click();
  await expect(page.getByText(/Notifications are on for this phone/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Notifications on this phone' })).toBeHidden();

  // Within the app, because the stand-in forgets everything when a page loads again.
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  const phone = page.getByRole('switch', { name: 'Notifications on this phone' });
  await expect(phone).toBeChecked();
  const bills = page.getByRole('switch', { name: 'Payments and bills' });
  await expect(bills).toBeChecked();
  await bills.click();
  await expect(bills).not.toBeChecked();
  await expect(page.getByText('Off on all your devices')).toBeVisible();
  // As it was, for the next run.
  await bills.click();
  await expect(bills).toBeChecked();

  const told = page.waitForRequest(/\/api\/auth\/sign-out$/);
  await page.getByRole('button', { name: 'Sign out' }).click();
  const signOut = await told;
  // With the address of this device, which gets nothing of any HOA any more.
  expect(signOut.postData()).toContain('hoa-hub-test.notify.windows.com');
  expect((await signOut.response())?.status()).toBe(204);
  await expect(page).toHaveURL(/\/sign-in$/);
});
