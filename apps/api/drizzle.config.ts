import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit runs outside the app, so it loads the local settings itself.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  dialect: 'postgresql',
  // Each module keeps its own tables beside its code (API-1), in `*.schema.ts`.
  schema: './src/**/*.schema.ts',
  out: './drizzle',
  casing: 'snake_case',
  // Leave PostGIS's own tables out of generated migrations.
  extensionsFilters: ['postgis'],
  dbCredentials: {
    // Only `db:migrate` connects. `db:generate` works without a database.
    url: process.env['DATABASE_URL'] ?? '',
  },
});
