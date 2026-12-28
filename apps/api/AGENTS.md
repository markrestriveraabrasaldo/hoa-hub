# apps/api: the backend

NestJS 12 on Node.js, ESM, with Drizzle ORM on PostgreSQL and PostGIS. Read the root [`AGENTS.md`](../../AGENTS.md) first. This file adds what is specific to the backend.

## Read before you change anything here

- [`typescript.md`](../../docs/standards/typescript.md), [`nestjs.md`](../../docs/standards/nestjs.md), [`database.md`](../../docs/standards/database.md), [`security.md`](../../docs/standards/security.md) and [`testing.md`](../../docs/standards/testing.md).
- The proposal you are implementing, under [`openspec/changes/`](../../openspec/changes/).

## Layout

- `src/main.ts`: starts the app. Every route sits under `/api`.
- `src/app.module.ts`: the root module. Add your feature's module to its imports.
- `src/config/`: `AppConfig`, the only place that reads the environment (API-11). Add a setting there, to `.env.example`, and to the tests beside it.
- `src/email/`: `EmailSender`. Inject it to send an email. Tests that only need to see what was sent use the fake sender.
- `src/auth/`: the add-auth module.
- `src/seed/`: made-up HOAs, lots and accounts for local use, loaded by `pnpm db:seed`. Never put a real name, address, email or phone number in it. It only runs against a local, empty database.
- `src/logging/`: `AppLogger`, the only way to write a log line. It hides passwords, tokens and email addresses. Log ids, not people (API-12).
- `src/database/`: the connection pool and the Drizzle database. Inject it with `@Inject(DATABASE) private readonly db: Database`.
- `src/<feature>/`: one folder per change (API-1), holding its module, controllers, services, `<feature>.schema.ts` tables and `*.spec.ts` tests.
- `drizzle/`: generated migrations. Never edit one that has been applied anywhere (DB-1).
- `test/global-setup.ts`: migrates the test database before the tests run.
- `test/test-database.ts`: opens the test database and empties it between tests.
- `test/fake-email-sender.ts`: stands in for the email service in tests, and can pretend it is down.

## Things that are easy to get wrong

- Relative imports end in `.js`, because the project is ESM.
- Import a class you inject as a value, not with `import type`. NestJS needs it at run time.
- NestJS 12 is newer than most examples online. Its documentation index for agents is https://docs.nestjs.com/llms.txt.
- Drizzle is pinned to 0.45. Use the SQL-style builder, not `db.query` (DB-8).
- To change tables: edit the `*.schema.ts` file, run `pnpm db:generate` from the repo root, read the SQL, and commit both.
- Tests use the real `hoa_hub_test` database (TEST-6). Start it with `docker compose up -d`.
