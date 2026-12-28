# PWA standards (React)

Applies to the PWA. Read [typescript.md](typescript.md) and [styling-and-accessibility.md](styling-and-accessibility.md) with it. Status: draft. How these files work: [README.md](README.md).

## Components

**WEB-1 (Tool). Follow the Rules of React.** Function components and hooks only. Rendering is pure: the same props and state give the same output, with no side effects. Never mutate props or state. Call hooks only at the top level of a component or hook. The `recommended` set of `eslint-plugin-react-hooks` checks these.
Why: React assumes these rules. Breaking them causes bugs that only appear sometimes.

**WEB-2 (Review). Effects are for outside systems only.** Use an Effect to sync with something outside React, such as the map, the camera or a timer. Do not use one to compute a value, to react to a click, or to copy props into state. Compute during render. Put event logic in the event handler. Reset a component by giving it a different `key`.
Why: React's own guide lists these as the main source of needless complexity and stale screens.

**WEB-3 (Review). Server data goes through one data layer.** Data from the backend is loaded and cached by one data-fetching library, not by hand-written Effects, and not copied into component state. The library is TanStack Query.
Why: hand-written fetching gets races, double loads and stale data wrong, the same way every time.

**WEB-4 (Review). Keep state small and close.** Store the least state that describes the screen and derive the rest. Keep it in the component that uses it, and lift it only when two components need it.
Why: two copies of one fact will disagree.

**WEB-5 (Review). Small components, composed.** A component does one job. Pass children instead of threading a prop through components that do not use it. Do not add `useMemo` or `useCallback` by default. Measure first.
Why: small parts are easier to test, and memoising everything hides real performance problems.

## Structure

**WEB-6 (Tool). Feature folders, one-way imports.** Code is grouped by feature (`features/auth`, `features/payments`, `features/map`, `features/gate-pass`), each with its own components, hooks and API calls. Shared code lives in `components`, `hooks` and `lib`. Imports go one way: shared code, then features, then the app's routes. A feature never imports from another feature. A lint rule enforces this.
Why: a feature can be changed or removed without reading the others.

**WEB-7 (Review). One typed API client.** Components never call `fetch` or build a URL. They call functions in the feature's API folder, which use the shared client in `lib` and check the response with the schema shared with the backend.
Why: when an endpoint changes, the compiler finds every caller.

## Every screen

**WEB-8 (Review). Handle every state.** A view that loads data shows a state for loading, empty, error and no connection, using the words from the proposals where they give them. Each route has an error boundary.
Why: the proposals spell out many of these states, such as "No connection, call the resident". A blank screen at the gate is a failure.

**WEB-9 (Review). Forms help before they block.** The server decides what is valid. The PWA repeats the same schema to show errors early, beside the field. A submit button cannot be pressed twice while a request is running.
Why: a double tap on a slow phone must not send a payment twice.

## Safety

**WEB-10 (Review). Never render raw HTML.** No `dangerouslySetInnerHTML`. Names, notes and any other text a person typed are rendered as text.
Why: a visitor name or a note is attacker-controlled input shown on an admin's screen.

**WEB-11 (Review). Nothing secret in the browser.** The session is an HTTP-only cookie the PWA cannot read. Never put a token, a key or a session ID in `localStorage`, `sessionStorage`, a URL or the code. Anything in the bundle is public.
Why: add-auth requires cookie sessions, and scripts can read browser storage.

**WEB-12 (Review). The service worker caches the app, not the data.** It caches the app's own files so it installs and opens fast. It never caches API responses that hold personal data. The one stored draft is the map editor's autosave, as add-map describes.
Why: add-gate-pass says nothing about passes is kept on the phone.

## Loading

**WEB-13 (Review). Load heavy parts only where they are used.** The map and the QR scanner are loaded with their routes, not with the first page.
Why: a member opening Bills on mobile data should not download the map engine.

## Sources

- [Rules of React](https://react.dev/reference/rules) and [eslint-plugin-react-hooks](https://react.dev/reference/eslint-plugin-react-hooks): WEB-1.
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect): WEB-2, WEB-4.
- [bulletproof-react, project structure](https://github.com/alan2207/bulletproof-react/): feature folders, one-way imports, no index files.
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html): no tokens in browser storage.
- `openspec/changes/add-auth/`, `add-map/`, `add-gate-pass/`: cookie sessions, the map draft, nothing stored on the guard's phone.
