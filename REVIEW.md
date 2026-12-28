# Review instructions

These tell an automated reviewer what to flag on a hoa-hub pull request. The reviewer is read-only: it comments, and a person decides. The full rules, with reasons and sources, are in `docs/standards/`. Cite a rule's ID, such as `DB-7`, in each finding.

## What Important means here

Reserve Important for findings that would leak or corrupt data, break a requirement, or let the wrong person do something:

- A read or write of HOA data that is not scoped to the caller's HOA.
- A missing or client-side-only permission check.
- A request body copied into a database write, or a database row returned whole.
- A secret, token, password, session ID or resident's personal data in code, logs, test data or an error message.
- SQL built from strings.
- Money handled as anything other than whole centavos.
- A change to history that the proposals say is append-only.
- Behaviour that differs from the change's proposal or spec, or that no proposal asks for.
- A spec scenario with no test, or a test that was skipped, deleted or weakened.
- A migration that was edited after being applied, or that is not safe on a live database.

Style, naming and refactoring suggestions are Nit at most.

## Cap the nits

Report at most five Nits per review.

## Do not report

- Anything the automated checks already enforce: formatting, lint and type errors.
- Lockfiles and generated migration SQL, except for what the Important list names.
- Files under `docs/design/reference/`, `docs/design/source/` and `docs/design/images/`.
- Files under `.beads/`, `.agents/`, `.claude/`, `.codex/` and `.cursor/`.

## Always check

For every pull request:

- It matches one change in `openspec/changes/` and stays inside that change's `tasks.md`. Small fixes are the exception `AGENTS.md` allows.
- It adds nothing a proposal does not ask for.
- Every scenario in the change's spec files has a test, including the failure scenarios (`TEST-1`).
- Requirements that touch resident data or payments have a test proving another member, role and HOA is kept out (`TEST-2`).

For backend and database changes:

- Every query on HOA data filters by the caller's HOA, and a lookup by ID alone is flagged (`DB-7`, `SEC-2`).
- The account, role and HOA come from the session, never from the request (`API-9`).
- Every route declares who may call it (`API-8`).
- Inputs are checked by a schema and unknown fields are rejected (`API-5`, `SEC-3`).
- A change to more than one row is in one transaction, with its audit entry (`API-13`).
- Email, file storage and other outside calls happen after the transaction (`API-15`).
- Scheduled jobs are safe to run twice (`API-14`).
- Schema changes come as generated migration files (`DB-1`, `DB-2`).
- Uploads are checked by content and size, and stored privately (`SEC-10`).
- Sign-in, lockout and reset give the same answer whether or not the account exists (`SEC-8`).

For PWA changes:

- No raw HTML rendering, and nothing secret in browser storage, URLs or the bundle (`WEB-10`, `WEB-11`).
- The service worker does not cache responses that hold personal data (`WEB-12`).
- Every data view handles loading, empty, error and no connection (`WEB-8`).
- Colors and sizes come from the design tokens (`UI-1`).
- Controls are labelled, reachable by keyboard and at least 44 pixels (`UI-4`, `UI-5`, `UI-7`).

## Evidence

A finding about behaviour needs a `file:line` reference in the code. Do not infer behaviour from a name.
