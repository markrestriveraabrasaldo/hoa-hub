# Database standards (PostgreSQL, PostGIS, Drizzle)

Applies to tables, migrations, queries and map shapes. Status: draft. How these files work: [README.md](README.md).

## Schema changes

**DB-1 (Review). Change the schema only through migration files.** Generate a migration from the Drizzle schema, read the SQL, and commit both in the same pull request. Never use `push`. Never edit a migration that has been applied anywhere.
Why: a migration file is the only form of a schema change a teammate can review.

**DB-2 (Review). Migrations must be safe to run on a live database.** Add a column as nullable or with a default, fill it, then add the constraint in a later migration. Do not rename or drop something the running code still uses.
Why: the old code keeps running while the migration runs.

## Tables and columns

**DB-3 (Tool). Names.** Tables and columns are `lower_snake_case`. Tables are plural (`lots`, `payments`). The primary key is `id`. A foreign key is the singular table name plus `_id` (`lot_id`).
Why: PostgreSQL folds unquoted names to lower case, and one pattern means nobody guesses.

**DB-4 (Review). Use the right types.**
- A point in time is `timestamptz`, never `timestamp`.
- Text is `text`, with a `CHECK` for any length limit. Not `varchar(n)` or `char(n)`.
- Generated keys are identity columns, not `serial`.
- Money is whole centavos in a `bigint` column. Never `money`, `real` or `double precision`.

Why: these are the PostgreSQL project's own "don't do this" list, plus the centavo rule from the payment proposal.

**DB-5 (Review). The database enforces the rules too.** Columns are `NOT NULL` unless empty is a real state. Every reference is a foreign key. Use `UNIQUE` and `CHECK` for what the proposals call unique or limited, such as a payment reference per HOA or a status value.
Why: application checks miss cases under concurrency. A constraint does not.

**DB-6 (Review). Index what you filter and join on.** Every foreign key has an index. Every column used to filter or sort a list has one. Indexes on HOA-owned tables start with `hoa_id`. Geometry columns have a GiST index.
Why: an unindexed list is fast in a demo and slow in a village with 2,000 lots.

## Queries

**DB-7 (Review). Every query on HOA data is scoped to the caller's HOA.** Each table that belongs to an HOA has `hoa_id`, and every read and write filters by it through the scoped data layer from add-auth. A lookup by `id` alone is a bug.
Why: this is the rule that keeps one HOA from seeing another's residents and payments.

**DB-8 (Review). No SQL built from strings.** Use the Drizzle query builder. Where SQL must be written by hand, such as PostGIS functions, use the `sql` tagged template so values are passed as parameters. Use the SQL-style builder, not `db.query`, as `AGENTS.md` says.
Why: parameters are what stops SQL injection.

**DB-9 (Review). Ask for what you need, once.** Select only the columns used. Never run a query inside a loop over rows. Use a join or one `IN` query.
Why: a query per row is the most common cause of slow pages.

**DB-10 (Review). Avoid the known traps.** Use `NOT EXISTS`, not `NOT IN`. For a time range use `>=` the start and `<` the end, not `BETWEEN`.
Why: `NOT IN` gives wrong answers when a null is present, and `BETWEEN` counts the end instant twice.

## Changes

**DB-11 (Review). Transactions for anything that touches more than one row.** Keep them short. When two people can act on the same row, lock it or check its version column. The rest is in `API-13` and `API-15`.
Why: a half-applied payment is worse than a failed one.

**DB-12 (Review). History is only ever added to.** Audit entries, payment allocations, reversals and refunds are never updated or deleted by application code. A correction is a new row. The only deletions are the ones the proposals schedule, such as old receipt photos and expired visitor details, and those are done by the scheduled job.
Why: the payment and auth proposals require an append-only record.

## Map shapes

**DB-13 (Review). One way to store shapes.** Geometry columns use SRID 4326. The API takes and returns GeoJSON. Shapes go through the one custom PostGIS column type in the map module. Self-crossing and overlap checks run in SQL with PostGIS functions before a map version is published.
Why: mixed coordinate systems fail without an error, and the publish checks in add-map must give the same answer for every editor.

## Data

**DB-14 (Review). Store only what a proposal lists.** Tokens for links are stored hashed. Seed and test data is made up.
Why: `AGENTS.md` forbids real resident data in the repo, and data that was never stored cannot leak.

## Sources

- [PostgreSQL wiki: Don't Do This](https://wiki.postgresql.org/wiki/Don't_Do_This): types, `NOT IN`, `BETWEEN`, naming.
- [Drizzle migrations](https://orm.drizzle.team/docs/migrations): generate and migrate against push.
- [Drizzle PostGIS support](https://orm.drizzle.team/docs/extensions/pg): geometry columns and GiST indexes.
- [OWASP API Security Top 10](https://owasp.org/projects/api-security-project): object level authorization.
- `openspec/changes/add-auth/`, `add-manual-payment/`, `add-map/`: HOA scoping, append-only records, centavos, publish checks.
