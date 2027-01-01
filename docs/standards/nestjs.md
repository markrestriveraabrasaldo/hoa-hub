# Backend standards (NestJS)

Applies to the backend. Read [typescript.md](typescript.md), [database.md](database.md) and [security.md](security.md) with it. Status: draft. How these files work: [README.md](README.md).

## Structure

**API-1 (Review). One module per feature.** Each change in `openspec/changes/` maps to one module: auth, payments, map, gate pass. A module's folder holds its controllers, services, database access, schemas and tests. There is no top-level `controllers/` or `services/` folder.
Why: a feature can be read, changed and reviewed in one place, and four people can work without colliding.

**API-2 (Review). Modules talk through exported services.** A module uses another module only through what that module exports. It never reads or writes another module's tables. Do not use `forwardRef()`. If two modules need each other, move the shared part out.
Why: a circular import means the boundary is in the wrong place, and it gets worse with every feature.

**API-3 (Review). Thin controllers.** A controller reads the request, calls one service method and shapes the response. Rules live in services. Database access lives in the module's own data provider.
Why: rules in a service can be tested without HTTP and reused by scheduled jobs.

**API-4 (Review). Use dependency injection.** Never create a provider with `new`. Keep the default singleton scope. No module-level mutable state.
Why: injected providers can be replaced in tests, and shared mutable state leaks between requests.

## Requests and responses

**API-5 (Review). Check every input at the edge.** Body, query and path values go through a schema in a global validation pipe before a controller sees them. Unknown fields are rejected, not ignored. Proposed: Zod through NestJS 12's Standard Schema support, shared with the PWA.
Why: a field the server did not expect is how one user changes another user's data.

**API-6 (Review). Never return a database row.** Map to a response type that lists the fields this role may see.
Why: the proposals limit what each role sees. A row returned whole leaks the next column someone adds.

**API-7 (Review). Lists are paged.** Every endpoint that returns a list takes a page size with a maximum and returns results in a fixed order.
Why: the proposals expect HOAs with thousands of lots.

## Permissions

**API-8 (Review). Closed by default.** A global guard refuses every route unless the route declares who may call it. Public routes are marked as public by name.
Why: a forgotten check should fail safe.

**API-9 (Review). Who and which HOA come from the session.** The account, role and HOA are read from the server-side session. They are never taken from the body, the query or a header the client sets. There are two exceptions. `PUT auth/open-hoa` takes the HOA to open, and the server checks that the person is an active member of it. The header `x-page-hoa` says which HOA a page shows. It is only compared with the open one, to refuse an old tab, and never chooses anything (add-second-hoa).
Why: anything the client sends can be changed by the client.

## Errors, config and logs

**API-10 (Review). One place shapes errors.** Services throw typed errors. One global filter turns them into responses. A response never carries a stack trace, SQL or an internal ID. Something that belongs to another HOA is reported as not found, as add-auth requires.
Why: consistent errors are easier for the PWA to handle and tell an attacker nothing.

**API-11 (Review). Config is read once and checked at startup.** Environment variables are read in one typed config module that fails on a missing or malformed value. No other file reads `process.env`.
Why: a wrong setting should stop the deploy, not fail the first payment.

**API-12 (Review). Structured logs through the shared logger.** No `console.log`. Use the log helper from add-auth that masks emails, passwords and tokens.
Why: logs are read by people who should not see resident data.

## Data changes and jobs

**API-13 (Review). One action, one transaction.** A service method that changes more than one row does it in one transaction. The audit entry for the action is written in that same transaction. When two people can decide the same thing, check the row's version and let the first decision win.
Why: the payment proposal requires first-decision-wins, and a change without its audit entry breaks the trail.

**API-14 (Review). Scheduled jobs are safe to run twice.** A job handler (pg-boss) produces the same result if it runs again or runs late. It calls the same service methods as a request would, one HOA at a time.
Why: jobs get retried. A bill created twice or a reminder sent twice is a real cost to a resident.

**API-15 (Review). Outside calls stay outside transactions.** Send email, write to file storage and call other services after the transaction commits, not inside it.
Why: a slow email server should not hold database locks, and a rollback cannot unsend an email.

## Sources

- [NestJS 12.0.0 release notes](https://newreleases.io/project/github/nestjs/nest/release/v12.0.0): Standard Schema validation, Vitest and ESM defaults.
- [NestJS project structure best practices](https://encore.dev/articles/nestjs-project-structure-best-practices): feature modules, thin controllers, no `forwardRef()`, config checked at startup.
- [OWASP API Security Top 10](https://owasp.org/projects/api-security-project): object, property and function level authorization.
- `openspec/changes/add-auth/` and `openspec/changes/add-manual-payment/`: not found for other HOAs, log masking, first decision wins.
