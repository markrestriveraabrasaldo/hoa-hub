import { defineConfig, devices } from '@playwright/test';

const IS_CI = process.env['CI'] !== undefined;

/**
 * End-to-end tests: a real browser against both apps running together.
 * Run `pnpm test:e2e` from the repo root, with the local database up.
 */
export default defineConfig({
  testDir: './tests',
  forbidOnly: IS_CI,
  retries: IS_CI ? 1 : 0,
  reporter: IS_CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    // Where the seeded HOAs are. The calendars go by the clock of the device, and CI runs on UTC.
    timezoneId: 'Asia/Manila',
    trace: 'on-first-retry',
    // The browser that the seeded admins have told not to ask for a sign-in code (`SEED_BROWSER`).
    storageState: {
      cookies: [
        {
          name: 'hoa-hub.browser',
          value: 'hoa-hub-local-only-browser',
          domain: 'localhost',
          path: '/api',
          expires: -1,
          httpOnly: true,
          secure: false,
          sameSite: 'Lax',
        },
      ],
      // Notifications are a question on a page of its own, once for each device. Its own test
      // turns them on for a whole HOA, and every other test starts where it was asked before.
      origins: [
        {
          origin: 'http://localhost:5173',
          localStorage: [{ name: 'hoa-hub.notifications-not-now', value: 'yes' }],
        },
      ],
    },
  },
  // The app must work on a phone, so every test runs phone-sized first.
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    // Starts the backend and the PWA, and waits until the PWA can reach the backend.
    command: 'pnpm dev',
    cwd: '..',
    url: 'http://localhost:5173/api/health',
    reuseExistingServer: !IS_CI,
    timeout: 60_000,
  },
});
