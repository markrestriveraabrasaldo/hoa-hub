# apps/web: the PWA

React 19 and Vite 8, built as an installable PWA with `vite-plugin-pwa`. Read the root [`AGENTS.md`](../../AGENTS.md) first. This file adds what is specific to the PWA.

## Read before you change anything here

- [`typescript.md`](../../docs/standards/typescript.md), [`react.md`](../../docs/standards/react.md), [`styling-and-accessibility.md`](../../docs/standards/styling-and-accessibility.md) and [`testing.md`](../../docs/standards/testing.md).
- The design: [`foundations.md`](../../docs/design/foundations.md), then [`paper-pass.md`](../../docs/design/paper-pass.md), then the screen's page in `docs/design/reference/paper-pass/`.
- The proposal you are implementing, under [`openspec/changes/`](../../openspec/changes/). Do not add a screen, field or action that is not in a proposal.

## Layout

- `src/main.tsx`: starts the app and loads the design tokens from `docs/design/tokens/paper-pass.css`. The tokens have one home. Do not copy them.
- `src/app.tsx`: the setup page. Real screens replace it.
- `src/lib/`: shared code, including the API client. Components never call `fetch` (WEB-7).
- `src/hooks/`, `src/components/`: shared hooks and components.
- `src/features/<feature>/`: one folder per change, with its own components, hooks and API calls. A feature never imports from another feature (WEB-6).
- `vite.config.ts`: the build, the PWA manifest, the service worker and the test setup.
- `public/icons/`: placeholder app icons.

## Things that are easy to get wrong

- The app must work on a phone. Build phone first, then the wide layout at 760px (UI-9).
- The service worker stores the app's own files only, never an API response (WEB-12).
- In development and preview, `/api` is sent to the backend on port 3000, so the browser sees one address.
- Tests sit beside the code as `*.spec.ts` or `*.spec.tsx`. Find elements by role and name (TEST-7).
- The tools are picked: React Router for pages, TanStack Query for backend data (WEB-3), CSS Modules with the Paper pass tokens for styles (UI-10), and Archivo and DM Mono shipped inside the app. They are installed with the first screens. Ask before adding any other library.
