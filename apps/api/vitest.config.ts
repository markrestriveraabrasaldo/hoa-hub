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
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      // The test inbox from compose.yaml. Tests that only need to see what was
      // sent use the fake sender instead.
      SMTP_URL: process.env['TEST_SMTP_URL'] ?? 'smtp://localhost:1025',
      MAIL_FROM: 'HOA Hub <no-reply@hoa-hub.test>',
      APP_URL: 'http://localhost:5173',
      AUTH_SECRET: 'test-only-not-a-real-secret-000000000000',
      // The storage from compose.yaml, in a bucket only tests use.
      STORAGE_ENDPOINT: process.env['TEST_STORAGE_ENDPOINT'] ?? 'http://localhost:8333',
      STORAGE_REGION: 'us-east-1',
      STORAGE_BUCKET: 'hoa-hub-test',
      STORAGE_ACCESS_KEY_ID: 'hoa_hub_local',
      STORAGE_SECRET_ACCESS_KEY: 'hoa_hub_local_only',
      // Made up. Tests answer in Google's place and never call it.
      GOOGLE_CLIENT_ID: 'test-only-client-id',
      GOOGLE_CLIENT_SECRET: 'test-only-client-secret',
    },
    // Tests share one real database (TEST-6), so files run one after another.
    fileParallelism: false,
  },
});
