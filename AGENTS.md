# AGENTS.md

Shared rules for every AI coding agent (Claude Code, Codex, Cursor, Copilot and others) working in **hoa-hub**, the HOA website. Humans on the team follow the same rules. Keep this file short: if a rule can be enforced by a linter, test or hook, put it there instead and link to it here.

## Project

- **What it is:** a website for a homeowners association (announcements, dues, documents, requests).
- **Stack:** _TBD. Fill in framework, language, database, hosting and package manager once chosen._
- **Commands:** _TBD. Add the exact install, dev, test, lint and build commands here, e.g._
  - `install`: …
  - `dev`: …
  - `test`: …
  - `lint`: …

## How we work: one change, one folder (OpenSpec)

All non-trivial work goes through [OpenSpec](https://github.com/Fission-AI/OpenSpec). Install the CLI once per machine: `npm install -g @fission-ai/openspec@latest`.

1. **Propose.** Run `/openspec-propose "<idea>"` (or ask your agent to "openspec propose"). This creates `openspec/changes/<change-name>/` with `proposal.md`, `design.md`, `tasks.md` and spec deltas.
2. **Review.** Open a pull request with only the proposal. A teammate approves it before any code is written. OpenSpec does not enforce this, so we do.
3. **Apply.** Run `/openspec-apply-change` to implement the tasks on the same branch. Tick tasks off in `tasks.md` as they are done.
4. **Archive.** After the code is merged, run `/openspec-archive-change`. This merges the spec deltas into `openspec/specs/` (the source of truth for how the site behaves) and moves the change to `openspec/changes/archive/`.

Small fixes (typos, dependency bumps, one-line bugs) can skip OpenSpec and go straight to a PR.

## Rules for agents

- **Read before you write.** Start from `openspec/specs/` and the active change folder. Do not invent requirements that are not in a proposal.
- **Stay in your change.** Only edit files your change's `tasks.md` calls for. Never edit another person's change folder.
- **Branches and PRs.** Work on a branch named `<type>/<change-name>` (e.g. `feat/dues-payments`). Never push to `main`. Never merge your own PR.
- **Tests.** Every behaviour in a spec delta gets a test. Run tests and lint before saying a task is done, and report real output.
- **Secrets and resident data.** Never commit `.env` files, API keys or real resident data (names, addresses, emails, payment details). Use fake seed data.
- **No third-party memory tools.** Don't send this repo's code or resident data to external memory or indexing services. Project knowledge lives in this repo.
- **Ask when unsure.** If a requirement is ambiguous, stop and ask in the PR or change folder instead of guessing.

## Repo map

- `AGENTS.md`: this file, the shared rules.
- `CLAUDE.md`: imports this file for Claude Code.
- `openspec/specs/`: current, agreed behaviour of the site.
- `openspec/changes/`: in-flight proposals, one folder per change.
- `openspec/config.yaml`: project context and rules OpenSpec gives every artifact.
- `.agents/skills/` and `.claude/skills/`: OpenSpec workflow skills (the `.claude` entries link to `.agents`; run `openspec update` after upgrading OpenSpec).
