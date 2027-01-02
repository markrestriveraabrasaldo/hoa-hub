# apps/web: the PWA

React 19 and Vite 8, built as an installable PWA with `vite-plugin-pwa`. Read the root [`AGENTS.md`](../../AGENTS.md) first. This file adds what is specific to the PWA.

## Read before you change anything here

- [`typescript.md`](../../docs/standards/typescript.md), [`react.md`](../../docs/standards/react.md), [`styling-and-accessibility.md`](../../docs/standards/styling-and-accessibility.md) and [`testing.md`](../../docs/standards/testing.md).
- The design: [`foundations.md`](../../docs/design/foundations.md), then [`paper-pass.md`](../../docs/design/paper-pass.md), then the screen's page in `docs/design/reference/paper-pass/`.
- The proposal you are implementing, under [`openspec/changes/`](../../openspec/changes/). Do not add a screen, field or action that is not in a proposal.

## Layout

- `src/main.tsx`: starts the app and loads the fonts, `base.css` and the design tokens from `docs/design/tokens/paper-pass.css`. The tokens have one home. Do not copy them.
- `src/routes.tsx`: every page and its address. A page that needs a session goes under `RequireSignIn`, and a page for one role under `RequireRole`, which also draws the side menu. Add the page to that role's menu in `features/auth/require-role.tsx`. A member's pages sit under `MemberTabs`, which draws the bottom tabs.
- `src/pages/`: pages that belong to no feature. `home-page.tsx` sends each role to its first page, and shows someone without an HOA how their request is doing.
- `src/lib/`: shared code: the API client, forms (`form.ts`), long lists (`paging.ts`), money (`money.ts`) and dates (`dates.ts`). Components never call `fetch` (WEB-7). A failed request throws `ApiError`, whose message can be shown as it is.
- `src/hooks/`, `src/components/`: shared hooks and components. `Screen` is a phone page. `DeskPage`, `Sheet` and `Rows` make the pages of an HOA Admin or a Product Owner. `AskFirst` asks before something that cannot be undone. `Statement` is the torn sheet with a balance. `IndexTabs` switches between parts of one page, `FileField` picks one file, and `PhotoField` also shows it, for a form that sends it later. `CropPhoto` cuts a photo on the device. `PhotoPrint` is a picture that opens over the whole screen. `LeaveQuestion` goes inside a form and asks before someone loses what they typed. `Loaded` shows a query's loading and error states (WEB-8).
- `src/components/support-desk.tsx`: the page around each part of the support view. Give its queries `LOAD_ONCE`, because every load is recorded.
- `src/features/<feature>/`: one folder per change, with its own components, hooks and API calls. A feature never imports from another feature (WEB-6).
- `src/features/map/hoa-map.tsx`: `HoaMap`, the map with what an HOA drew on it. `map-style.ts` holds how it looks, from the design tokens. `lot-labels.ts` reads a lot's block from its name, so "Block 5, Lot 12" shows as "Block 5" once on the block and "12" on the lot. The style in `map-style.ts` names no `glyphs`, so labels use the app's own fonts and survive when the street map is down. `base-map.ts` holds the one setting for the street map, `VITE_MAP_STYLE_URL` at build time, or OpenFreeMap when that is not set.
- `src/features/map/map-view.tsx`: the published map at `/map`, for members, guards and admins, with the search and a panel for the lot or place that was tapped lying on it. It measures what lies there, and `HoaMap` keeps what matters clear of it (`covered`). `map-buttons.tsx` has the buttons on a map, `find-me.ts` the dot of "Where am I", whose position never leaves the browser, and `crowding.ts` says which places are only a dot. `map-pins.ts` has the icons of the places. `dues-view.tsx` is what an admin sees at `/map/dues`: the legend and the panel with members, balance and bills. `map-images.ts` draws the dots, the stripes and the arrow of a route. `find-lot.tsx` is the search for lots and places, and `/map?lot=<key>` shows one lot with the way from the main gate, or from the gate in `&from=<key>`.
- `src/features/map/visitor-page.tsx`: where a visitor's link leads, at `/visit#token=…`. Nobody is signed in there. Every link that does not work gets the same page, which says nothing about an HOA.
- `src/features/map/map-editor.tsx`: the map editor, at `/map/edit` for an HOA Admin and `/hoas/:id/map/edit` for a Product Owner. `draft-session.ts` saves changes by itself and tries again when the connection drops. `editor-canvas.ts` is the only file that uses the drawing library, Terra Draw, which holds only the shape being drawn or moved. `undo.ts` works out how to take back a change, `split-block.ts` cuts a block into numbered lots, `plan-layer.ts` shows the plan image with its handles, and `plan-placement.ts` works out where it lies. Tests put a stand-in for `editor-map.tsx`, because a real map needs a graphics chip.
- `src/features/map/publishing.tsx`: the Publish button and the list of versions. Both save what is waiting first. `map-problems.ts` puts what the backend found into words. The backend does the checking, after each save.
- `src/features/gate-pass/`: the add-gate-pass pages. `pass-times.ts` writes the times of a pass on a clock where the HOA is, wherever the phone is. `ticket.tsx` is the pass as a paper ticket.
- `src/sw.ts`: the service worker. It stores the app's own files, shows phone notifications and opens the app on a tap. What it does is in `lib/phone-news.ts`, where it is tested. Its address `/sw.js` never changes.
- `src/lib/this-device.ts`: the only place that talks to the browser about notifications. The switches and what the server knows are in `features/auth/phone-notifications.tsx` and `push-api.ts`.
- `src/features/auth/ask-after-sign-in.tsx`: the one question in place of the first page after sign-in, to turn notifications on or to put the app on the Home Screen. `src/lib/home-screen.ts` tells which iPhone and browser it is, and keeps the offer of Android for our button. The words on the buttons of an iPhone are in `home-screen-guide.tsx`. Look at them again when a new iOS comes out.
- `src/features/announcements/`: the add-announcements pages. `board.tsx` is the notice board of members and guards: the server says "new" once, and the list keeps the mark while it is open. `stop-emails-page.tsx` is where the link in an Important email leads, at `/stop-emails#<token>`. Nobody is signed in there, and the token goes to the backend in a body, never in an address. `src/pages/announcements-page.tsx` puts the HOA office contact under a post.
- `test-pages/`: pages for the end-to-end tests, served in development only and never built. `map.html` shows a made-up village, or your own `test-pages/map.local.json` if you have one. Git ignores that file. Never commit a real subdivision.
- `src/test/open-app.tsx`: opens the whole app at an address in a test, with `stubBackend` answering for the backend.
- `vite.config.ts`: the build, the PWA manifest, the service worker and the test setup.
- `public/icons/`: placeholder app icons.

## Things that are easy to get wrong

- Do not ask the backend for data on a timer. Every request counts as activity and would keep an idle admin signed in (`add-auth`, session limits).
- `/verify-email`, `/reset-password`, `/invite`, `/requests`, `/bills`, `/dues`, `/announcements/<id>` and `/stop-emails` are in emails, HOAs hand out `/join/<code>`, and `/sign-in?google=` and `/join/<code>?google=` are where the backend sends a failed Google sign-in or sign-up. Phone notifications open `/passes/<id>`, `/gate-passes/<id>`, `/bills/payments/<id>`, `/announcements/<id>`, `/bills`, `/notifications` and `/privacy`. Do not rename them.
- The support view (`/hoas/:id/support`) is recorded in the HOA's audit trail on every load. Its queries never reload by themselves and cannot be cancelled. Keep it so.
- The app must work on a phone. Build phone first, then the wide layout at 760px (UI-9).
- The service worker stores the app's own files only, never an API response (WEB-12). In local storage the app keeps map changes that are not saved yet, for 7 days and for each account on its own (`kept-changes.ts`), and two flags for "Not now" with nothing about the person in them.
- Someone in several HOAs has one open at a time. `lib/page-hoa.ts` holds which one the pages show, and `api-client.ts` says it with every request. `features/auth/open-hoa-pages.tsx` starts the pages over when another one opens. A link that names an HOA has `?hoa=<number>`.
- In development and preview, `/api` is sent to the backend on port 3000, so the browser sees one address.
- Tests sit beside the code as `*.spec.ts` or `*.spec.tsx`. Find elements by role and name (TEST-7).
- The tools are picked: React Router for pages, TanStack Query for backend data (WEB-3), CSS Modules with the Paper pass tokens for styles (UI-10), and Archivo and DM Mono shipped inside the app. MapLibre GL JS draws the map and Terra Draw edits it, as add-map says. Ask before adding any other library.
