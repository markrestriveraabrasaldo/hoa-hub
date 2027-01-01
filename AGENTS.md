# AGENTS.md

Shared rules for every AI coding agent (Claude Code, Codex, Cursor, Copilot and others) working in **hoa-hub**, the HOA website. Humans on the team follow the same rules. Keep this file short: if a rule can be enforced by a linter, test or hook, put it there instead and link to it here.

## Project

- **What it is:** a website for a homeowners association (announcements, dues, documents, requests).
- **Stack** (chosen Dec 28, 2026; TypeScript on both sides):
  - Frontend: React, TypeScript and Vite, built as an installable PWA (`vite-plugin-pwa`). It calls the backend as an API on the same domain. Pages use React Router, backend data goes through TanStack Query, and styles are CSS Modules that use the Paper pass tokens. The fonts, Archivo and DM Mono, ship inside the app.
  - Backend: NestJS 12 on Node.js, one module per change (auth, payments, map, gate pass).
  - Database: PostgreSQL with PostGIS.
  - Auth: Better Auth, with password hashing set to Argon2id. The lockout rule in `add-auth` is not built in and is ours to write. New passwords are checked against a bundled list of common passwords (`@zxcvbn-ts/language-common`), never an outside service.
  - Scheduled jobs: pg-boss, on the same Postgres.
  - Set by the proposals, not chosen here: MapLibre GL JS, OpenFreeMap tiles and Terra Draw (`add-map`); a free browser QR scanner and generator (`add-gate-pass`).
  - Design: the Paper pass direction, brand color Pine `#173B2D`. Read `docs/design/foundations.md`, then `docs/design/paper-pass.md`, and use `docs/design/tokens/paper-pass.css`.
  - Package manager: pnpm, with one repo holding both the PWA and the backend.
  - Database library: Drizzle ORM, pinned to the stable 0.45 line until 1.0 is stable. Use the SQL-style query builder, not the relational query API (`db.query`), which 1.0 replaces. Change the schema with generated migrations, not `push`. Only points are built in, so lot shapes and roads use one custom PostGIS type in the map module.
  - Email: sent over SMTP with nodemailer, behind the `EmailSender` class in `apps/api/src/email/`, so the provider can be swapped. Locally it goes to a test inbox at http://localhost:8025.
  - Receipt photos, plan images and place photos: private storage over the S3 standard (`@aws-sdk/client-s3`), behind the `FileStorage` class in `apps/api/src/files/`, so the provider can be swapped. Locally it is SeaweedFS, from `compose.yaml`.
  - Password hashing: `@node-rs/argon2` with Argon2id, at the settings in `apps/api/src/auth/password-hashing.ts`.
  - Hosting: the online test version (`openspec/changes/add-test-hosting/`) runs at Render on its free plan, with Cloudflare R2 for files and Resend for email. `render.yaml` sets it up and [docs/HOSTING.md](docs/HOSTING.md) has the steps. _Still to decide: hosting for the real launch._
- **Commands** (run from the repo root; Node.js 22.12 or newer, Docker, and `corepack enable` once per machine for the pinned pnpm):
  - `install`: `pnpm install`
  - `database`: `docker compose up -d`, then `cp apps/api/.env.example apps/api/.env` once, then `pnpm db:migrate`. `pnpm db:seed` adds made-up HOAs and accounts to an empty local database
  - `dev`: `pnpm dev` (backend on port 3000, PWA on port 5173 with `/api` sent to the backend)
  - `test`: `pnpm test` (backend tests need the local database running)
  - `end-to-end test`: `pnpm test:e2e` (once per machine: `pnpm --filter @hoa-hub/e2e exec playwright install chromium`)
  - `lint`: `pnpm lint`
  - `format`: `pnpm format` (`pnpm format:check` only reports)
  - `typecheck`: `pnpm typecheck`
  - `build`: `pnpm build`
  - `new migration`: `pnpm db:generate` after changing a `*.schema.ts` file
  - Before saying a task is done, run `pnpm lint`, `pnpm format:check`, `pnpm typecheck` and `pnpm test`.

## How we work: one change, one folder (OpenSpec)

All non-trivial work goes through [OpenSpec](https://github.com/Fission-AI/OpenSpec). Install the CLI once per machine: `npm install -g @fission-ai/openspec@latest`.

0. **Grill (bigger features).** For anything touching payments, logins, permissions or resident data, run `/grill "<idea>"` first. It questions the idea one point at a time and produces a decision log for the proposal. Optional for small changes.
1. **Propose.** Run `/openspec-propose "<idea>"` (or ask your agent to "openspec propose"). This creates `openspec/changes/<change-name>/` with `proposal.md`, `design.md`, `tasks.md` and spec deltas.
2. **Review.** Open a pull request with only the proposal. A teammate approves it before any code is written, and challenges its "What can go wrong" section. OpenSpec does not enforce this, so we do. (`openspec/config.yaml` makes every proposal include that section and every spec include failure scenarios.)
3. **Apply.** Create beads for the tasks (see below), then run `/openspec-apply-change` to implement them on the same branch.
4. **Archive.** After the code is merged, run `/openspec-archive-change`. This merges the spec deltas into `openspec/specs/` (the source of truth for how the site behaves) and moves the change to `openspec/changes/archive/`.

Small fixes (typos, dependency bumps, one-line bugs) can skip OpenSpec and go straight to a PR.

## Tracking work: OpenSpec plans, beads tracks

We are four people running different agents (Claude Code, Codex, Cursor and others), so live work is tracked in [beads](https://github.com/gastownhall/beads) (`bd`). Install it once per machine: `brew install beads` or `npm install -g @beads/bd`. After cloning, run `git config beads.role maintainer`, `chmod 700 .beads`, `bd bootstrap` and `bd hooks install`. The full walkthrough is in [docs/TEAM-WORKFLOW.md](docs/TEAM-WORKFLOW.md).

- **`tasks.md` is the plan; beads is the source of truth once work starts.** When a proposal is approved and you start applying it, create one epic for the change and one bead per task, e.g. `bd create "dues-payments: add payment form" -t task --parent <epic-id>`. Put the change name in the epic title.
- **From then on, update beads, not `tasks.md`.** Claim with `bd update <id> --claim`, close with `bd close <id>`. Only tick `tasks.md` boxes at the end, so the archived change records what was done.
- **Check before you start.** Run `bd ready` and claim a bead before writing code, so two agents never pick up the same task. Record blockers with `bd dep add`.
- **Sync.** Issues live in a local Dolt database and sync through `refs/dolt/data` on GitHub, not through normal commits. Run `bd dolt pull` when you start a session and `bd dolt push` when you finish.
- The managed Beads sections below are generated by `bd setup`. Where they say "no markdown TODO lists", OpenSpec's `tasks.md` is the exception described here.

## Rules for agents

- **Read before you write.** Start from `openspec/specs/` and the active change folder. Do not invent requirements that are not in a proposal.
- **Stay in your change.** Only edit files your change's `tasks.md` calls for. Never edit another person's change folder.
- **Branches and PRs.** Work on a branch named `<type>/<change-name>` (e.g. `feat/dues-payments`). Never push to `main`. Never merge your own PR.
- **Working base.** Until `main` catches up, `chore/project-start` is our working main. It holds the four proposals, the design docs, the stack and the standards. Create your branch from it and open your pull request into it.
- **Tests.** Every behaviour in a spec delta gets a test. Run tests and lint before saying a task is done, and report real output.
- **Secrets and resident data.** Never commit `.env` files, API keys or real resident data (names, addresses, emails, payment details). Use fake seed data.
- **No third-party memory tools.** Don't send this repo's code or resident data to external memory or indexing services. Project knowledge lives in this repo.
- **Every feature of an HOA has a switch.** A new feature that an HOA could do without gets one (`openspec/changes/add-hoa-features/`), and it starts off for every HOA until a Product Owner turns it on. Add it to `HOA_FEATURES` in `apps/api/src/auth/hoa-features.ts` and in `apps/web/src/lib/hoa-features.ts`, put `@Needs` on its routes, and pause its jobs while it is off.
- **Ask when unsure.** If a requirement is ambiguous, stop and ask in the PR or change folder instead of guessing.

## Code standards

Draft standards are in [`docs/standards/`](docs/standards/README.md). Read the files for the area you are about to change, and cite rule IDs (for example `DB-7`) in reviews. Each app folder has a short `AGENTS.md` with the layout and the rules that apply there.

| You are changing | Read |
| --- | --- |
| Any TypeScript | `typescript.md` |
| The backend | `nestjs.md`, `database.md`, `security.md` |
| The PWA | `react.md`, `styling-and-accessibility.md` |
| Behaviour of any kind | `testing.md` |

[`REVIEW.md`](REVIEW.md) is the short list the pull request reviewer checks.

## Who is calling

- One account can be in several HOAs, one at a time. The HOA that is open belongs to the session, on the server. Nothing that the app sends chooses whose data a request gets.
- What a person may do comes from their role in the open HOA. Whether they need a sign-in code comes from all their HOAs. Do not mix up the two (`openspec/changes/add-second-hoa/design.md`, Decision 6).
- No admin and no Product Owner is ever shown that a person is in another HOA. Never look up a membership by account alone.

## Repo map

- `AGENTS.md`: this file, the shared rules.
- `CLAUDE.md`: imports this file for Claude Code.
- `docs/TEAM-WORKFLOW.md`: the human walkthrough of this setup.
- `apps/api/`: the backend (NestJS). One folder per feature module under `src/`. Has its own `AGENTS.md`.
- `apps/web/`: the PWA (React and Vite). Has its own `AGENTS.md`.
- `e2e/`: end-to-end tests that drive both apps in a real browser (Playwright).
- `compose.yaml`: the local database, test inbox and file storage.
- `render.yaml`: how the hosted test version is set up. The steps are in `docs/HOSTING.md`.
- `docs/standards/`: code standards, one file per area.
- `docs/design/`: app flow, screens and the chosen design direction.
- `REVIEW.md`: what the pull request reviewer flags.
- `openspec/specs/`: current, agreed behaviour of the site.
- `openspec/changes/`: in-flight proposals, one folder per change.
- `openspec/config.yaml`: project context and rules OpenSpec gives every artifact.
- `.beads/`: beads config and git hooks (the issue database itself is not committed).
- `.claude/settings.json`, `.codex/`, `.cursor/`: per-agent hooks that load beads context at session start.
- `.agents/skills/` and `.claude/skills/`: OpenSpec workflow skills (the `.claude` entries link to `.agents`; run `openspec update` after upgrading OpenSpec).

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:1105d646 -->
## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/core-concepts/sync-concepts.md for details and anti-patterns.

## Agent Context Profiles

The managed Beads block is task-tracking guidance, not permission to override repository, user, or orchestrator instructions.

- **Conservative (default)**: Use `bd` for task tracking. Do not run git commits, git pushes, or Dolt remote sync unless explicitly asked. At handoff, report changed files, validation, and suggested next commands.
- **Minimal**: Keep tool instruction files as pointers to `bd prime`; use the same conservative git policy unless active instructions say otherwise.
- **Team-maintainer**: Only when the repository explicitly opts in, agents may close beads, run quality gates, commit, and push as part of session close. A current "do not commit" or "do not push" instruction still wins.

## Session Completion

This protocol applies when ending a Beads implementation workflow. It is subordinate to explicit user, repository, and orchestrator instructions.

1. **File issues for remaining work** - Create beads for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **Handle git/sync by active profile**:
   ```bash
   # Conservative/minimal/default: report status and proposed commands; wait for approval.
   git status

   # Team-maintainer opt-in only, unless current instructions forbid it:
   git pull --rebase
   git push
   git status
   ```
5. **Hand off** - Summarize changes, validation, issue status, and any blocked sync/commit/push step

**Critical rules:**
- Explicit user or orchestrator instructions override this Beads block.
- Do not commit or push without clear authority from the active profile or the current user request.
- If a required sync or push is blocked, stop and report the exact command and error.
<!-- END BEADS INTEGRATION -->

<!-- BEGIN BEADS CODEX SETUP: generated by bd setup codex -->
## Beads Issue Tracker

Use Beads (`bd`) for durable task tracking in repositories that include it. Use the `beads` skill at `.agents/skills/beads/SKILL.md` (project install) or `~/.agents/skills/beads/SKILL.md` (global install) for Beads workflow guidance, then use the `bd` CLI for issue operations.

### Quick Reference

```bash
bd ready                # Find available work
bd show <id>            # View issue details
bd update <id> --claim  # Claim work
bd close <id>           # Complete work
bd prime                # Refresh Beads context
```

### Rules

- Use `bd` for all task tracking; do not create markdown TODO lists.
- Run `bd prime` when Beads context is missing or stale. Codex 0.129.0+ can load Beads context automatically through native hooks; use `/hooks` to inspect or toggle them.
- Keep persistent project memory in Beads via `bd remember`; do not create ad hoc memory files.

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/core-concepts/sync-concepts.md for details and anti-patterns.
<!-- END BEADS CODEX SETUP -->
