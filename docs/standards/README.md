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

The stack in [`AGENTS.md`](../../AGENTS.md) is decided. The tools marked Confirmed were chosen by Mark on Dec 28, 2026 and set up with the project. The two marked Open are not picked.

| Need | Tool | Why | State |
| --- | --- | --- | --- |
| Unit and integration tests | Vitest | NestJS 12 uses it by default for new projects, and Vite uses it on the PWA side, so one runner covers both | Confirmed, set up |
| Component tests | Testing Library, with jsdom | Tests the screen the way a person uses it | Confirmed, set up |
| End-to-end tests | Playwright | Runs real browsers, including a phone-sized one | Confirmed, set up |
| Linter | oxlint, with type-aware rules | NestJS 12 and Vite 8 both generate it for new projects. Its config is `.oxlintrc.json` at the repo root | Confirmed, set up |
| Formatter | Prettier | NestJS 12 generates it. Its config is `.prettierrc.json` at the repo root | Confirmed, set up |
| Request and response validation | Zod, through NestJS 12's Standard Schema support | One schema checks the request on the server and types the PWA's API client | Confirmed, installed with the first route that takes input |
| PWA data fetching and caching | TanStack Query | `WEB-3` needs one data layer | Confirmed Dec 28, 2026 |
| PWA styling method | CSS Modules with the Paper pass tokens | Styles stay with their component (`UI-10`) and need no extra tool | Confirmed Dec 28, 2026 |
| PWA pages and navigation | React Router | Each route gets its own error boundary (`WEB-8`) and loads on its own (`WEB-13`) | Confirmed Dec 28, 2026 |
| Fonts | Archivo and DM Mono, shipped inside the app | The app opens offline, and residents' phones make no call to a font service | Confirmed Dec 28, 2026 |
| Accessibility reference beyond the design docs | WCAG 2.2 level AA | The design docs set a baseline but do not cover everything | Proposed |

Both apps use TypeScript 6.0, because the NestJS command line tool does not support TypeScript 7 yet. Move both together when it does.

## The app folders

[`apps/api/AGENTS.md`](../../apps/api/AGENTS.md) and [`apps/web/AGENTS.md`](../../apps/web/AGENTS.md) point to the files above that apply in each app. Agents read the `AGENTS.md` nearest to the file they edit, so they load only the rules that apply.
