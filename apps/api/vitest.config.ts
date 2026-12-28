import { defineConfig } from 'vitest/config';

// Tests always use their own database, never the one you work with.
// Set TEST_DATABASE_URL to point them somewhere else, such as a CI service.
const TEST_DATABASE_URL =
  process.env['TEST_DATABASE_URL'] ??
  'postgres://hoa_hub:hoa_hub_local@localhost:5432/hoa_hub_test';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    env: { DATABASE_URL: TEST_DATABASE_URL },
    // Tests share one real database (TEST-6), so files run one after another.
    fileParallelism: false,
  },
});
