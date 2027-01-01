# apps/api: the backend

NestJS 12 on Node.js, ESM, with Drizzle ORM on PostgreSQL and PostGIS. Read the root [`AGENTS.md`](../../AGENTS.md) first. This file adds what is specific to the backend.

## Read before you change anything here

- [`typescript.md`](../../docs/standards/typescript.md), [`nestjs.md`](../../docs/standards/nestjs.md), [`database.md`](../../docs/standards/database.md), [`security.md`](../../docs/standards/security.md) and [`testing.md`](../../docs/standards/testing.md).
- The proposal you are implementing, under [`openspec/changes/`](../../openspec/changes/).

## Layout

- `src/main.ts`: starts the app. Every route sits under `/api`.
- `src/app.module.ts`: the root module. Add your feature's module to its imports.
- `src/config/`: `AppConfig`, the only place that reads the environment (API-11). Add a setting there, to `.env.example`, and to the tests beside it.
- `src/setup/`: what a hosted app runs before it starts: the migrations, then the first Product Owner if one is named and there is none. That account has no password; its owner sets one with "Forgot password".
- `src/web-app/`: serves the built PWA from the backend when `WEB_APP_FOLDER` is set, as it is on the host.
- `src/email/`: `EmailSender`. Inject it to send an email. Tests that only need to see what was sent use the fake sender.
- `src/files/`: `FileStorage`, private files such as receipt photos and map pictures. `save` takes a key from `newFileKey()`, `linkTo` a download link that works for a minute, `delete` is safe to repeat. Check who is asking before calling `linkTo`, and never log or email the link. `S3FileStorage` works with any provider that speaks the S3 standard.
- `src/files/file-upload.ts`, `file-type.ts`, `render-pdf.ts`: `uploadOf` takes one file from a form with a size limit, `fileTypeOf` tells what it is from its contents and never its name, and `firstPageOf` draws a PDF's first page in a worker thread with a time limit.
- `src/payments/`: the add-manual-payment module.
- `src/payments/money.ts`: money is whole centavos (`Centavos`). Read a typed amount with `amountSchema` and show one with `formatAmount`. Never use a decimal number for money.
- `src/payments/payments.schema.ts`: each lot's ledger. A balance or a credit is always worked out from these rows and never stored. Money of a payment that has a row in `reversals` no longer counts.
- `src/payments/ledger.ts`: what a lot owes and its credit (`moneyOf`, `moneyByLot`), and `applyCredit`, which uses credit to pay the oldest bills. Call `applyCredit` in the transaction that adds a charge, approves money or reverses something. It locks the lots, so the same money is never used twice.
- `src/payments/hoa-calendar.ts`: which day and month it is in an HOA's time zone. Never work out a due date from the server's own clock.
- `src/payments/billing-job.service.ts`: the hourly job that makes the monthly bills on the 1st and sends up to 3 reminders, from 8 AM in the HOA's time zone. It takes the time as an argument. `dues_settings.billed_through` is the last month it finished, so a missed run is caught up.
- `src/payments/payments.service.ts`: what members send for their lot. The checks run before the receipt is stored and again in the transaction that saves the payment.
- `src/payments/reviews.service.ts`: an admin's queue and decisions. Lock the lot before the payment, as everything that touches a lot's money does.
- `src/payments/records.service.ts`, `refunds.service.ts`: payments an admin records, reversals, and credit that goes back. Nothing approved is ever changed. A refund request is open until a refund is recorded or the credit is gone.
- `src/payments/payment-mailer.service.ts`: emails about money. Call `saveNews` in the transaction and `send` after it; the hourly job retries what failed. Never put a reference number or a receipt in one.
- `src/payments/support-payments.service.ts`: how a Product Owner sees payments. Each read writes an audit entry.
- `src/payments/receipt-file.ts`, `visual-fingerprint.ts`: what a receipt really is, and the two codes that find a reused one. The visual code is compared with `similarity`, and `LOOKS_ALIKE` was tuned with `test/receipts.ts`.
- `src/payments/receipts.service.ts`: stores receipts and deletes them. Set `deleteAfter` to have the hourly job delete a file. Its fingerprints stay.
- `src/payments/payment-emails.ts`: the wording of every email about bills.
- `src/payments/payment-audit.ts`: the audit actions about dues and payments. A new one also needs its wording in the PWA's `audit-api.ts` and `audit-text.ts`.
- `src/map/`: the add-map module.
- `src/map/geometry.ts`: `shape<T>()`, the one column type for shapes (DB-13). GeoJSON goes in. Read it back with `asGeoJson(column)`: selecting the column itself throws.
- `src/map/map.schema.ts`: whole versions of an HOA's map, at most one draft and one published. A draft may be saved in any state, and is checked when it is published. A map lot with a `lot_name` and no `lot_id` is one whose lot was removed from the lot list.
- `src/map/map-editor.service.ts`: opening and saving a draft. A save names the `revision` it is based on, and its own id becomes the next one, so the same save can arrive twice and one from an old tab is refused. Shapes keep their `key` in every version.
- `src/map/editing-lock.ts`: one person edits a map at a time, until 15 minutes without a sign of them. Take the lock row before the draft row, everywhere.
- `src/map/map-versions.service.ts`: checking, publishing and restoring. `map-checks.ts` has the checks before publishing. Publishing and restoring name the `revision` they are about, need the editing lock and let go of it. Asking again after a lost answer gives the same version number.
- `src/map/published-map.service.ts`: the map an HOA's own people see. It never says who lives where or what a lot owes. What is drawn on a published version is kept in memory, because it does not change.
- `src/map/road-network.ts`: finds the way from a gate to a lot along the drawn roads. It is made once for each published version, with the first route.
- `src/map/visitor-map.service.ts`: the limited map a visitor's link opens without signing in: one gate, one lot and the way. `map-visitor-access.ts` is what Gate Pass has to provide. Until then `NoVisitorAccess` refuses every link. Never log the token.
- `src/map/dues-view.service.ts`: what an HOA Admin sees of the dues on the map, and who lives in a tapped lot. No one else has a route to it. The statuses come from `LotDuesService` in `src/payments/`, which the payments module exports.
- `src/map/map-pictures.service.ts`: plan images and place photos. A picture is sent first, and a save then points at it. It is drawn anew as a JPG, so where a photo was taken is not kept. `map_files` has a row for each. One that no version of the map uses is deleted after 8 days, a day longer than the PWA keeps unsaved changes.
- `src/auth/`: the add-auth module.
- `src/auth/hoa-scope.ts`: `HoaScope`, the only way to reach a table that belongs to an HOA (DB-7). `scope.run(hoaId, (data) => ...)` is one transaction in which only that HOA's rows exist. Use `data.get(table, id)` to load a row by id, and `data.owns(table)` in every hand-written `where`. `runAcrossHoas` is only for work that is not about one HOA, and never for a request from an admin, a member or a guard.
- **A new table with an `hoa_id` column** needs three things: the `hoaRowSecurity` policy in its table definition, a hand-written migration line `ALTER TABLE ... FORCE ROW LEVEL SECURITY`, and its name in the list in `hoa-scope.spec.ts`. That test fails until all three are there.
- `src/auth/access.ts`: who may call a route. Every route needs `@Allow('hoa_admin', ...)` or `@Public()`. A route with neither is refused for everyone (API-8). Take the caller with `@CurrentCaller() caller: Caller`, and open their HOA with `scope.runFor(caller, (data) => ...)`. The caller comes from the session and the database, never from the request (API-9). A route of a feature that a Product Owner can turn off for an HOA also has `@Needs('dues')`, `@Needs('gate_passes')` or `@Needs('map')`. Jobs and public links have no caller: they look with `src/auth/hoa-features.ts`.
- `src/auth/sign-in-lockout.ts`: counts wrong passwords and blocks password sign-in for 15 minutes after five in a row. Any new way to check a password must go through it: `begin` before the check, then `passwordWasRight` or `passwordWasWrong`. A locked-out account gets the same answer as a wrong password.
- `src/auth/link-tokens.ts`: `LinkTokens`, the secret tokens in emailed links. `issue` makes one (and enforces one email a minute), `redeem` uses it up together with the link's work in one transaction. Never store or log a token yourself (SEC-7). Put the token after `#` in the link, so it never reaches a server log.
- `src/auth/auth-emails.ts`: the wording of every email add-auth sends. Add a function there, not a string in a service.
- `src/auth/session-limits.ts`: every session ends 30 days after sign-in, and an admin's also after 12 idle hours. The guard applies it. Any signed-in request counts as activity, so the PWA must not poll in the background.
- `src/auth/google-sign-in.service.ts`: Google sign-in. It signs in to an account that exists. Only a trip that began on a join page makes one, through `requestToJoin`, before the library looks for the account. A failure goes back to `/sign-in?google=<word>`; the words are listed in that file. Tests answer in Google's place. In `account_credentials` the owner is `ownerAccountId` in code: calling it `accountId` makes the auth library confuse it with Google's id.
- `src/auth/invites.service.ts`: invitations for HOA Admins and guards. Inviting the same email again replaces the link and sends it again. `prepare` stores an invite inside a transaction, and `deliver` emails it after the commit. The role comes from the stored invite, never from the person who accepts.
- `src/auth/lots.service.ts`: the HOA's lot list. A sign-up checks its lot with `lotForSignUp`, which refuses another HOA's lot and an HOA with no lots.
- `src/auth/join-links.service.ts`: what someone with a join link sees before they have an account. The link's code is all that names the HOA.
- `src/auth/join-request.ts`: `requestToJoin`, the one place that signs a resident up, for a password and for Google. It checks the link, the lot and the limit of 10 an hour, and decides what happens when the email is already known. Only the HOA that removed a person can take them back.
- `src/auth/member-sign-up.service.ts`: the sign-up form. The answer never says that an email has an account: only an email to its owner does (SEC-8).
- `src/auth/member-requests.service.ts`: who is waiting, and an admin's answer. An admin sees a request once its email is verified.
- `src/auth/people.ts`: the one query that reads someone's name, email and phone, for `members.service.ts` and `support.service.ts`. Do not write another.
- `src/auth/members.service.ts`: who may see what about a person, by role, and marking a resident as owner or tenant. A guard gets a name and a lot. A member gets only themselves.
- `src/auth/leaving.service.ts`: removing someone (their sessions go in the same transaction, and the last admin stays) and erasing a removed person's details. A new table or column that holds a name, an email or a phone must be cleared in `eraseIn` too.
- `src/auth/since-joined.ts`: what a member may see of the past. Use it for every list of payments or passes a member gets.
- `src/auth/support.service.ts`: the Product Owner's read-only view of an HOA's people. It writes to the HOA's audit trail in the transaction that reads.
- `src/auth/request-deadlines.service.ts`: the hourly job that reminds after 3 days and expires after 30. It takes the time as an argument, so tests can set it.
- `src/jobs/`: `ScheduledJobs`. Inject it and call `everyHour` in `onModuleInit`. It runs on pg-boss, which keeps its own tables in a schema named `pgboss`. Those are not in our migrations.
- `src/auth/audit-trail.service.ts`: what an HOA Admin sees of the audit trail. The database refuses to change or delete an entry. An entry holds ids and never a name, an email or a phone.
- `src/auth/audit.ts`: the audit action names (a new one also needs its wording in the PWA's `audit-text.ts`), and `recordAccountEvent` for something that happened to an account. Write the entry in the same transaction as the change it records.
- `src/gate-pass/`: the add-gate-pass module.
- `src/gate-pass/gate-coverage.ts`: `checkGate` says whether a pass for a lot is valid at a gate, and `gatesForLot` which gates cover a lot. Both need a transaction across all HOAs.
- `src/gate-pass/pass-codes.ts`: the link token and the backup code of a pass. They are worked out from a random seed and the server's secret, so the database alone never holds a working code. Never store or log either.
- `src/gate-pass/passes.service.ts`: creating and reading passes. `statusAt` says what a pass is at a moment: its times count, whatever is stored. Never log a visitor's name, note or plate number.
- `src/gate-pass/pass-settings.service.ts`: which types of pass wait for an admin. Construction always does. `pass-approvals.service.ts` is where admins decide.
- `src/push/`: the add-phone-notifications module. Every new row of the bell is also sent to the phones of its person. `push-text.ts` has the one sentence of each kind of news: a new kind does not build without one, and it never holds a name, an amount or a reason. `push-address.ts` has the only addresses from a user that the server may call (the exception to SEC-11). `web-push-sender.ts` is the only place that calls them, and tests use `test/fake-push-sender.ts`. Never log the address of a device, its keys or what a notification says.
- `src/announcements/`: the add-announcements module. `readers.ts` is the one place that says who may see a post, for the list, one post, its photo, the bell and the emails. Who sees a post and Important are set when it goes out, and the edit schema refuses both. Never log a title, a text, an email address or a link that stops the emails.
- `src/announcements/stop-links.ts`: the token in the link that stops the emails of Important posts. It is worked out from the membership and the server's secret, and never stored or logged. The one-click route for email programs is the only route with `@FromAnySite()`, which the guard honours on a `@Public()` route only.
- `src/errors/`: the errors a service throws on purpose, the one filter that turns them into responses (API-10), and the pipe that checks input (API-5). A failed request answers with a status and `{ "code": "...", "message": "..." }`. A row of another HOA is `NotFoundError`, never "forbidden". To add an error, extend `AppError` with a status, a code and a plain sentence.
- **Input.** Give every body, query and path value a Zod schema: `@Body({ schema: signInSchema }) body: SignInInput`. Use `z.strictObject` so unknown fields are refused. The exceptions are accepting an invite and signing up, where the membership spec says extra fields are ignored. Lists take `pageSchema` and answer with `Page<T>`.
- **Requests that change data** (anything but GET) must carry an `Origin` header equal to `APP_URL`, or the guard refuses them (SEC-6). Browsers send it by themselves. Tests must set it.
- `src/seed/`: made-up HOAs, lots, accounts, bills, payments and maps for local use, loaded by `pnpm db:seed`. Never put a real name, address, email or phone number in it. The maps are in a national park, where there are no homes. It only runs against a local, empty database, with the file storage up.
- `src/logging/`: `AppLogger`, the only way to write a log line. It hides passwords, tokens and email addresses. Log ids, not people (API-12).
- `src/database/columns.ts`: the columns and the row security policy every module's tables share.
- `src/database/`: the connection pool and the Drizzle database. Inject it with `@Inject(DATABASE) private readonly db: Database`. Outside `HoaScope`, a query on an HOA-owned table sees no rows. The app refuses to start as a database superuser, because row security does not apply to one.
- `src/<feature>/`: one folder per change (API-1), holding its module, controllers, services, `<feature>.schema.ts` tables and `*.spec.ts` tests.
- `drizzle/`: generated migrations. Never edit one that has been applied anywhere (DB-1).
- `test/global-setup.ts`: migrates the test database before the tests run.
- `test/test-database.ts`: opens the test database and empties it between tests.
- `test/test-app.ts`: `startTestApp()` runs the backend over HTTP with the fake email sender and a log you can read. Use it for route tests.
- `test/hoas.ts`: `createHoa`, `signedInAs` and `requestedBy`, for tests that need an HOA, someone signed in to it, or someone waiting to join.
- `test/google.ts`: answers in Google's place.
- `test/payments.ts`: puts charges, approved payments, refunds and reversals in the ledger. `test/forms.ts` builds a form with a receipt. `test/receipts.ts` draws made-up receipts. `testApp.files` holds the stored files and `testApp.cleanUpReceipts(date)` deletes those that are due. `testApp.runBilling(date)` runs the billing job as if it were that moment.
- `test/fake-jobs.module.ts`: stands in for `JobsModule`. Every test that loads `AuthModule` needs it. `testApp.hourlyJobs` gives a job to run by hand.
- `test/fake-file-storage.ts`: stands in for the file storage in tests, and can pretend it is down.
- `test/fake-email-sender.ts`: stands in for the email service in tests, and can pretend it is down.

## Things that are easy to get wrong

- Relative imports end in `.js`, because the project is ESM.
- Import a class you inject as a value, not with `import type`. NestJS needs it at run time.
- NestJS 12 is newer than most examples online. Its documentation index for agents is https://docs.nestjs.com/llms.txt.
- Drizzle is pinned to 0.45. Use the SQL-style builder, not `db.query` (DB-8).
- To change tables: edit the `*.schema.ts` file, run `pnpm db:generate` from the repo root, read the SQL, and commit both.
- Tests use the real `hoa_hub_test` database (TEST-6). Start it with `docker compose up -d`.
