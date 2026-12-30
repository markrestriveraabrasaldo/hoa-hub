# hoa-hub

Website for our homeowners association: announcements, dues, documents and requests for residents and the HOA board.

> **Status:** setting up. The tech stack is chosen (see [AGENTS.md](AGENTS.md)), and the workspace holds a backend and a PWA that start and talk to each other, but no feature is built yet. Until `main` catches up, the working base is the `chore/project-start` branch: branch from it and open pull requests into it. This README describes how the four of us and our AI agents will work together. **Please review it and comment on the PR.**

## How we build with AI agents

Each of us uses a different AI coding agent (Claude Code, Codex, Cursor and others). To keep everyone's agents consistent and avoid stepping on each other, the repo has four parts:

| Part | What it does | Where |
| --- | --- | --- |
| **AGENTS.md** | Shared rules every agent reads first: workflow, branches, tests, no secrets or resident data. `CLAUDE.md` imports it. | [AGENTS.md](AGENTS.md) |
| **OpenSpec** | Planning. Every feature gets its own folder with a proposal, design, task list and spec changes, reviewed before code is written. | [openspec/](openspec/) |
| **/grill** | Stress-tests an idea before it's proposed: failures, permissions, misuse, resident privacy, edge cases. | [.agents/skills/grill/](.agents/skills/grill/SKILL.md) |
| **beads (`bd`)** | Live task tracking: who (or which agent) is working on what, and what is blocked. | `.beads/` + `bd` CLI |

## The workflow

```
 idea ──► /grill ──► proposal ──► review ──► beads tasks ──► build ──► review ──► merge ──► archive
```

0. **Grill** bigger ideas (payments, logins, permissions, resident data): `/grill "Residents can pay dues online"`.
1. **Propose**: `/openspec-propose "<idea>"` writes `openspec/changes/<name>/` (proposal, design, tasks, specs). Every proposal must include a **What can go wrong** section, and every spec a failure scenario.
2. **Review the proposal** in a PR. A teammate approves it before any code is written.
3. **Create beads** for the tasks, then `bd ready` → `bd update <id> --claim` so no two agents take the same task.
4. **Build**: `/openspec-apply-change <name>`. Tests are required, including for failure cases.
5. **Review the code** in a PR. Nobody merges their own PR.
6. **Archive**: `/openspec-archive-change <name>` folds the change into `openspec/specs/`, the agreed description of how the site works.

Small fixes (typos, dependency bumps, one-line bugs) skip steps 0–3.

## Getting started

```sh
# Tools (once per machine)
npm install -g @fission-ai/openspec@latest
brew install beads                  # or: npm install -g @beads/bd

# Repo
git clone git@github.com:markrestriveraabrasaldo/hoa-hub.git
cd hoa-hub
git config beads.role maintainer
chmod 700 .beads
bd bootstrap
bd hooks install
```

Each session: `git pull` and `bd dolt pull` to start, `bd dolt push` to finish.

## Run the app locally

You need Node.js 22.12 or newer and Docker. pnpm comes through Corepack, which ships with Node.js 22 and 24.

```sh
corepack enable                              # once per machine: uses the pnpm version pinned in package.json
pnpm install
docker compose up -d                         # the local database (PostgreSQL with PostGIS), a test inbox for email, and file storage
cp apps/api/.env.example apps/api/.env       # once: local settings, never committed
pnpm db:migrate                              # bring the database up to date
pnpm db:seed                                 # optional, once: made-up HOAs, accounts, bills, maps and passes to try the app with
pnpm dev                                     # backend on http://localhost:3000, PWA on http://localhost:5173
```

Open http://localhost:5173. The PWA sends `/api` to the backend, so the browser sees one address.

- `pnpm test` runs the tests. Backend tests use a real database, `hoa_hub_test`, which the local database creates for you. They refuse to run against any database whose name does not end in `_test`.
- `pnpm test:e2e` runs the end-to-end tests in a real browser, phone-sized and desktop. Once per machine, install the browser first: `pnpm --filter @hoa-hub/e2e exec playwright install chromium`.
- `pnpm lint` checks the code against the rules in `.oxlintrc.json`, and `pnpm format` lays it out with Prettier.
- `pnpm build` builds both apps, and `pnpm typecheck` type checks them.
- `pnpm db:generate` writes a migration file from the table definitions in `apps/api/src/**/*.schema.ts`. Read the SQL, then commit it with the code (DB-1).
- To try the installable version, run `pnpm build`, then `pnpm --filter @hoa-hub/api start` and `pnpm --filter @hoa-hub/web preview` in two terminals, and open http://localhost:4173.
- `pnpm db:seed` fills an empty local database with made-up HOAs, gates and an account for each role. Greenwoods Estate has two outer gates and two villages: Greenfield Village, one HOA with a gate for phases 1 and 2 and another for phase 3, and WC Village 3, where the HOAs WC-3A, WC-3B and WC-3C share a gate. Two Thousand Lots Estate is a village with no estate, for trying a large map. Every account's password is `hoa-hub-local-only`. Sign in as `sam.navarro@hoa-hub.test` (Product Owner), `maria.lim@hoa-hub.test` (HOA Admin), `rico.santos@hoa-hub.test` (Security), `rosa.garcia@hoa-hub.test` (Estate Admin), `nilo.garcia@hoa-hub.test` (Security of the estate), `juan.cruz@hoa-hub.test` (HOA Member) or `ben.santos@hoa-hub.test` (waiting for approval). The seeded admins and Product Owner have a sign-in code. Add the key `HOAHUBLOCALONLYNOTASECRETKEY2345` to an authenticator app once, and it works for all of them. The full list is in `apps/api/src/seed/seed-data.ts`. None of it is real. Because the password is public, the seed refuses any database that is not on your computer, and any database that already has data.
- Emails the app sends locally go to a test inbox, never to a real person. Read them at http://localhost:8025.
- `docker compose down` stops the database, the test inbox and the file storage. Add `-v` to delete the data too.
- If `pnpm dev` says a `STORAGE_` setting is not set, your `apps/api/.env` is older than the file storage. Copy the `STORAGE_` lines from `apps/api/.env.example` into it, and run `docker compose up -d` again.
- If your local database was created before row security was added, recreate it once: `docker compose down -v`, `docker compose up -d`, then `pnpm db:migrate`. The app now connects as an ordinary database user, which an older local database does not have.

The backend is in [apps/api](apps/api) and the PWA is in [apps/web](apps/web).

## Ground rules

- Never push to `main`; never merge your own PR.
- Claim a bead before you start work.
- Every behaviour change gets a test, including failure cases.
- No `.env` files, API keys or real resident data in the repo. Use fake data.
- No third-party memory or indexing tools that send our code or resident data elsewhere.

## More detail

- [docs/TEAM-WORKFLOW.md](docs/TEAM-WORKFLOW.md): the full step-by-step walkthrough, with commands
- [AGENTS.md](AGENTS.md): the rules our agents follow
- [openspec/config.yaml](openspec/config.yaml): the rules OpenSpec applies to every proposal and spec
- [docs/standards/](docs/standards/README.md): draft code standards for TypeScript, the backend, the database, the PWA, styling, testing and security
- [REVIEW.md](REVIEW.md): what the pull request reviewer checks
- [docs/design/](docs/design/README.md): app flow, wireframes and three visual design directions, with fonts, colors and component specs (Paper pass in Pine green is the direction to build)

## Still to decide

- Hosting for the real launch. The online test version is described in [docs/HOSTING.md](docs/HOSTING.md)
- CI checks and the pull request reviewer (added when the project is set up)
