# Tasks: add-map

Before any of these start, `add-auth` must be approved and its foundation built, and the team must have picked the tech stack. The dues view (task 4.1) also needs `add-manual-payment`'s billing. Every task that changes behaviour includes its tests, including the negative scenarios from the specs.

## 1. Foundation

- [x] 1.1 Add MapLibre GL JS with an OpenFreeMap style and a custom hoa-hub style (design Decisions 1 and 2); verify the style URL is a single setting and a test page renders with tiles blocked, showing the plain background and the "map details unavailable" note
- [x] 1.2 Create the `MapVersion`, `MapLot`, `MapPlace`, `MapRoad`, `PlanImage` and `MapEditLock` tables with `hoa_id` on each (Decision 3); verify migrations run and tests show at most one draft and one published version per HOA, and a lot linked at most once per version
- [x] 1.3 Add fake seed data: two HOAs with traced lots, places, roads and a fake plan image, plus one HOA with 2,000 lots; verify the seed has no real addresses, plans or resident data

## 2. Editor

- [x] 2.1 Build the draft editor with Terra Draw: trace lot shapes, drop lot pins, link to the lot list, add a street name, add places and roads (Decision 1); verify tests for each, linking a lot from another HOA refused, members and Security refused, and another HOA's admin getting "not found"
- [x] 2.2 Implement plan image upload, PDF first-page conversion, and drag, resize, rotate and opacity (Decision 5); verify tests for JPG, PNG and PDF, a renamed non-image file, a file over 20 MB, a failed upload leaving the draft unchanged, and the image only reachable by signed link
- [x] 2.3 Implement places with type, icon, photo, hours and note (Decisions 4 and 5); verify tests for a missing name, a name over 60 characters, a note over 300, a photo over 5 MB and the main-gate flag
- [x] 2.4 Implement draft autosave with local storage and retry (Decision 11); verify tests that a failed save keeps changes, retries, and offers them back on reopening
- [x] 2.5 Implement the editing lock with heartbeat and 15-minute expiry (Decision 10); verify tests for a second admin seeing "is editing", a Product Owner counting the same, a stale tab's save refused, and taking over an idle lock being audited
- [x] 2.6 Implement the "not on map" list and flags for removed lots; verify tests that untraced lots are listed and a removed lot is flagged and left out of the next publish
- [x] 2.7 Add the "my location" button to the editor (Decision 14); verify tests that it asks only when tapped, that the map moves to the position, that nothing on the map changes, that a refusal shows a note and leaves the map alone, and that no request to hoa-hub carries a position
- [x] 2.8 Implement undo (Decision 14); verify tests for a moved corner, a lot taken off, a lot taken off and drawn again, a split block undone in one step, nothing to undo after opening, an undone change being saved, typing in one field undone at once, no more than 50 steps kept, the published map unchanged, and no steps left once someone else's change is loaded
- [x] 2.9 Implement picking a lot on the "not on map" list and drawing the lots one after another (Decision 14); verify tests that each shape is linked to its lot, the next lot is ready, pins can be dropped the same way, and the select tool and the end of the list stop it
- [x] 2.10 Implement splitting a block into lots with a numbered preview (Decision 14); verify tests for the order and direction of the numbers, lots already on the map skipped, more shapes than lots, neighbours sharing exact corners, one lot of the block moved, relinked and taken off by itself, cancelling, an outline that crosses itself or doesn't have four corners, 0 and 11 rows, 0 and 101 lots in a row, numbers that are not whole, and more than 200 lots
- [x] 2.11 Add an optional name to drawn roads and show it along the road (Decision 1); verify tests that the name is saved, changed, emptied, copied to the next draft and shown to members, that a name over 100 characters is refused, that a road without a name still draws, and that the same name from the street map is left out
- [x] 2.12 Let a split block create its lots by block name and number (Decision 14); verify tests for new lots, lots on the list used and not added twice, lots on the map skipped, sending it twice, a phase that must be picked, someone who is not the editor, another HOA, and an undo that leaves the lots on the list
- [x] 2.13 Show the steps of each tool, and buttons to finish, take back a corner and cancel (Decision 14); verify tests for the marked step of each tool, too few corners, finishing with the button, and a block that ends at its fourth corner

## 3. Publishing and versions

- [x] 3.1 Implement publish checks: valid shapes, no overlaps, one link per lot, place text limits, far-away warning (Decision 4); verify tests for each failure blocking publish and the far-away warning needing confirmation
- [x] 3.2 Implement publish as one transaction and restore as a new version (Decision 3); verify tests that members see the old map until publish, a failure halfway leaves the old map, restore creates a new version, and members and Security can't publish or restore
- [x] 3.3 Write publish, restore, lock takeover and Product Owner edits to the audit trail and show "edited by hoa-hub support" (Decision 12); verify tests for each entry and that entries can't be edited

## 4. Viewing

- [x] 4.1 Implement the role-based map response, "Your home", the bills link and the "coming soon" message (Decision 6); verify tests that members and guards get no names, counts or payment data, "Your home" follows the caller's active lot, a member with no lot gets none, pending or removed accounts and other HOAs get "not found", and the response is cached per version
- [x] 4.2 Implement the tap panels for lots and places, with the bottom sheet on phones and side panel on desktop (Decision 2); verify UI tests for both layouts and keyboard access
- [x] 4.3 Implement the admin dues view and lot panel (Decision 7); verify tests for each of the five statuses against hand-worked ledgers, the pattern or label beside each color, payment data failing, and members, Security and another HOA's admin refused
- [x] 4.4 Implement Security's lot search and the "show this lot" view with routes along drawn roads (Decision 8); verify tests for a route found, several gates and the main-gate default, no roads or disconnected roads showing the dashed line, members refused the search if it reveals more than the map, and another HOA's lot "not found"
- [x] 4.5 Implement the visitor view behind the `MapVisitorAccess` interface with a test-only implementation, switched off by default (Decision 9); verify tests that a valid token shows only the gate, route and lot, an expired or invalid token shows the plain expired page, the rate limit applies, the plan image and other lots are never included, and tokens are not logged

## 5. Quality

- [x] 5.1 Check performance with the 2,000-lot seed on a throttled mobile profile (Decision 13); verify load and pan stay within the agreed budget and labels appear only from zoom 17 (lot numbers from 17.75)
- [x] 5.2 Check logs for personal data and tokens; verify a test that map logs contain no lot owner names, visitor tokens or email addresses
- [x] 5.3 Run an end-to-end check across two seeded HOAs: an admin traces lots over a plan, publishes, a member sees "Your home", Security finds a lot and gets a route, the admin opens the dues view, a Product Owner edit is audited, a version is restored, and every attempt from HOA A to reach HOA B's map fails; verify the full test suite and lint pass and report the real output

## Workflow follow-up

- After the proposal PR is approved, create one beads epic `add-map` and one bead per task above, with dependencies on the `add-auth` foundation beads and, for 4.3, on the `add-manual-payment` billing beads.
- Build with `/openspec-apply-change add-map` in Implementation PRs reviewed by a teammate.
- After the code is merged, archive with `/openspec-archive-change add-map`.
