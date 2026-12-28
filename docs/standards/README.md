# hoa-hub code standards

**Status: draft, Dec 28, 2026. Not yet reviewed by the team.**

These files say how code in hoa-hub should be written. They are for people and for AI agents, and the pull request reviewer checks against them.

They cover how to write code. They do not say what the app does. That stays in the proposals under `openspec/changes/` and, once archived, in `openspec/specs/`.

## The files

| File | Read it before you touch | Rule prefix |
| --- | --- | --- |
| [typescript.md](typescript.md) | Any `.ts` or `.tsx` file | `TS` |
| [nestjs.md](nestjs.md) | The backend | `API` |
| [database.md](database.md) | Tables, migrations, queries, map shapes | `DB` |
| [react.md](react.md) | The PWA | `WEB` |
| [styling-and-accessibility.md](styling-and-accessibility.md) | Anything a person sees or taps | `UI` |
| [testing.md](testing.md) | Any change in behaviour | `TEST` |
| [security.md](security.md) | Sign-in, permissions, resident data, payments, uploads | `SEC` |

## Where a rule lives

1. **A tool can check it.** Put it in the compiler, linter, formatter or a test, and do not argue about it in review. These rules are marked **Tool** here so people know they exist. The tool's configuration is the real source.
2. **It needs judgment.** It is written here and marked **Review**. A person or the PR reviewer checks it.
3. **It is about what to flag in a pull request.** It goes in [`REVIEW.md`](../../REVIEW.md) at the repo root, which is a short list drawn from these files.

When a Review rule becomes checkable by a tool, move it to the tool and change its mark to Tool.

## How the rules are written

- Every rule has an ID such as `DB-5`. Cite the ID in review comments and commit messages.
- IDs never change and are never reused. A removed rule leaves a gap.
- Each rule is one or two sentences, then one line of why.
- Each file stays near fifteen rules. If a file needs more, the rules are too detailed or belong in a tool.
- Sources are listed at the bottom of each file. Follow the link when a rule is unclear.

## How to change a rule

Open a pull request that edits the file, like any other change. Say what went wrong without the rule, or why the old rule got in the way. One teammate approves it.

## When the standards and something else disagree

1. A proposal's requirement wins over a standard. If a standard makes a requirement impossible, raise it in the pull request.
2. `AGENTS.md` wins over these files on how we work (branches, OpenSpec, beads).
3. These files win over personal habit and over what a framework's starter template happens to generate.

## Tool choices these files assume

The stack in [`AGENTS.md`](../../AGENTS.md) is decided. The tools below are not, and are marked **Proposed** wherever a rule depends on one.

| Need | Proposed | Why | State |
| --- | --- | --- | --- |
| Unit and integration tests | Vitest | NestJS 12 uses it by default for new projects, and Vite uses it on the PWA side, so one runner covers both | Proposed |
| Component tests | Testing Library | Tests the screen the way a person uses it | Proposed |
| End-to-end tests | Playwright | Runs real browsers, including a phone-sized one | Proposed |
| Request and response validation | Zod, through NestJS 12's Standard Schema support | One schema checks the request on the server and types the PWA's API client | Proposed |
| Linter | Not picked | NestJS 12 generates oxlint. ESLint with typescript-eslint is the longer-established choice | Open |
| Formatter | Not picked | Any formatter is fine as long as it is the only one | Open |
| PWA data fetching and caching | Not picked | `WEB-3` needs one, whichever it is | Open |
| PWA styling method | Not picked | `UI-10` applies to any of them | Open |
| Accessibility reference beyond the design docs | WCAG 2.2 level AA | The design docs set a baseline but do not cover everything | Proposed |

## When the app folders exist

Once the PWA and the backend are set up, each app folder gets its own short `AGENTS.md` that points to the files above that apply there. Agents read the `AGENTS.md` nearest to the file they edit, so they load only the rules that apply. Until then, the pointers are in the root `AGENTS.md`.
