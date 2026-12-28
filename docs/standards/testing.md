# Testing standards

Applies to every change in behaviour. Status: draft. How these files work: [README.md](README.md).

Proposed tools: Vitest for unit and integration tests, Testing Library for components, Playwright for end-to-end tests.

## What must be tested

**TEST-1 (Review). Every scenario in a spec has a test.** Each scenario in the change's spec files, including the failure scenarios, has a test whose name says which scenario it covers.
Why: `AGENTS.md` requires it, and a named test lets a reviewer tick the spec off line by line.

**TEST-2 (Review). Prove the wall between people.** Every requirement that touches resident data or payments has a test showing that another member, another role and another HOA cannot see or change it.
Why: `openspec/config.yaml` requires this for every spec, and it is the failure that would hurt residents most.

**TEST-3 (Review). A bug fix starts with a failing test.** Write the test that shows the bug, then fix it.
Why: it proves the fix and stops the bug coming back.

## How to test

**TEST-4 (Review). Test behaviour, not the inside.** A test calls what a caller would call (an endpoint, a service's public method, a screen) and checks what a caller would see. It does not check private functions, call counts or internal state.
Why: such tests keep passing through a refactor and fail only when behaviour changes.

**TEST-5 (Review). Pick the smallest level that can prove it.**
- Unit: rules with no input or output, such as payment allocation, due dates and pass states.
- Integration: an endpoint with the real database.
- Component: one screen or form in a simulated browser.
- End-to-end: a few whole journeys from the app flow, at phone size.

Why: small tests are fast and point at the cause. End-to-end tests are slow, so keep them for what only they can prove.

**TEST-6 (Review). Use a real PostgreSQL with PostGIS for database tests.** Do not mock the database or swap in a different one. Fake only what is outside our control: email, Google sign-in, file storage and map tiles.
Why: constraints, transactions and PostGIS checks are where the rules live, and a mock has none of them.

**TEST-7 (Review). Find things on screen the way a person does.** Query by role and name first, then by label, then by text. Use a test ID only when nothing else fits.
Why: this is Testing Library's own order, and it tests accessibility at the same time.

**TEST-8 (Review). End-to-end tests wait for the page, not the clock.** Use user-facing locators and assertions that retry. No fixed sleeps. Do not load third-party sites: fake their responses.
Why: this is Playwright's own guidance, and it removes most flaky tests.

## Keeping tests trustworthy

**TEST-9 (Review). Each test stands alone.** A test creates its own data, can run in any order or in parallel, and leaves nothing behind that another test relies on.
Why: tests that depend on each other fail for reasons that have nothing to do with the change.

**TEST-10 (Review). Control the clock.** Rules that depend on time (bills on the 1st, due on the 15th, links that expire, reminders) are tested with a fake clock set by the test, in the HOA's time zone.
Why: a test that only passes on some days of the month is not a test.

**TEST-11 (Review). Never switch a test off to get green.** Do not skip, delete or weaken a failing test to make a check pass. Fix the code or fix the test, and say which in the pull request.
Why: a skipped test hides the one thing it was written to catch.

**TEST-12 (Review). Made-up data only.** Use invented names such as Greenfield Village and Lot 14. Never copy real resident data into a test or a fixture.
Why: `AGENTS.md` forbids real resident data in the repo.

**TEST-13 (Review). Run it and report what happened.** Run the tests and the linter before calling a task done, and paste the real result.
Why: `AGENTS.md` requires real output, and "should pass" is not a result.

## Sources

- `AGENTS.md` and `openspec/config.yaml`: a test for every behaviour, negative scenarios, and proof that other users are kept out.
- [Testing Library: about queries](https://testing-library.com/docs/api-queries): the guiding principle and the query order.
- [Playwright best practices](https://playwright.dev/docs/best-practices): isolation, user-facing locators, retrying assertions, no third-party sites.
- [NestJS 12.0.0 release notes](https://newreleases.io/project/github/nestjs/nest/release/v12.0.0): Vitest as the default runner.
