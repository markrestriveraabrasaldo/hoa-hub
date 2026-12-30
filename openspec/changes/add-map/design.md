# Design: add-map

## Context

There is no app code yet and the app's tech stack is not chosen (see `AGENTS.md`). Mark asked for a free map stack, so this design names the map libraries but not the rest of the stack. It builds on `add-auth` (every request knows the user's account, HOA, lot, role and membership status; data access goes through the HOA-scoped layer; the audit trail and audited Product Owner access exist) and on `add-manual-payment` (lot balances and overdue status, private file storage).

See `proposal.md` for why, who it is for and what is out of scope. The behaviour is defined in `specs/map/viewing/spec.md` and `specs/map/editing/spec.md`.

## Goals / Non-Goals

**Goals:**

- A map that looks polished and feels smooth on a mid-range phone, with up to 2,000 lots.
- No paid map services, and no lock-in to one free provider.
- An editor simple enough for an HOA board member with no mapping experience.
- Members never learn who lives where from the map.
- Ready-made views that Gate Pass can open, without this change knowing how passes work.

**Non-Goals:**

- Satellite imagery, turn-by-turn navigation, offline maps, 3D buildings or GIS imports.
- Live updates of dues colors.

## Decisions

### 1. Map stack: MapLibre GL JS, OpenFreeMap and Terra Draw

- **Map engine: MapLibre GL JS.** Free and open source (BSD). It draws with the device's graphics chip (WebGL), so zoom, pan and rotate stay smooth, and it supports custom styles, fills, outlines, icons, labels that appear by zoom level, and animated camera moves.
- **Street map tiles: OpenFreeMap.** Free, no account or key, commercial use allowed, and it serves vector tiles and styles made for MapLibre. The tile style URL is one setting, so we can switch to self-hosted tiles (the same OpenStreetMap-based files in a single PMTiles file on cheap storage) or a paid provider later without code changes.
- **Drawing: Terra Draw.** Free and open source, works with MapLibre, and supports polygons, points, lines, selecting, moving and editing vertices, and snapping.
- **Storage: GeoJSON** geometry in our own database. If the team picks Postgres, PostGIS adds overlap checks and spatial indexes; otherwise the checks run in app code with a geometry library (for example Turf).
- **Why:** Mark asked for free tech because HOAs will pay a monthly fee later and the map must not add a per-view cost.
- **Alternatives considered:** MapTiler (good, but its free plan is non-commercial) and Mapbox (very polished, free up to a usage limit, then paid per map load). Leaflet is free too, but it draws with images rather than WebGL and doesn't look or feel as smooth with thousands of shapes.

### 2. Styling for "beautiful and interactive"

A custom MapLibre style on top of OpenFreeMap's base: muted base colors so HOA content stands out, lots as soft filled shapes with a clear outline, a highlighted "Your home" lot, rounded place icons, and labels that appear by zoom: block names from zoom 17, and all lot numbers together from zoom 17.75, where the numbers of narrow lots fit. The block names then move to the ends of their blocks, so they never cover a number, and hide where there is no room. Tapping a lot or place opens a bottom sheet on phones and a side panel on desktop, with a smooth camera move to it. The style supports light and dark mode. Colors in the dues view always come with a pattern or text label, so they don't rely on color alone.

### 3. Data model: versioned map snapshots

Entities, all carrying `hoa_id`:

- `MapVersion`: one HOA's map at a point in time: a number, a status (`draft`, `published`, `superseded`), who published it and when, and whether a Product Owner made it.
- `MapLot`: in one version, links one `Lot` from the lot list to a shape (polygon) or a pin (point), plus an optional street name.
- `MapPlace`: in one version, a pin with a type (gate, guardhouse, clubhouse, pool, park, court, chapel, playground, parking, other), name, optional photo reference, opening hours text, note, and for gates a "main gate" flag.
- `MapRoad`: in one version, a line for an internal road, plus an optional name of up to 100 characters. The name is drawn along the road, and the same name from the street map is left out so that it doesn't show twice.
- `PlanImage`: in one version, a file reference and its four corner positions on the map, plus an opacity.
- `MapEditLock`: the HOA's current editor and when they were last active.

Each HOA has at most one `draft` and at most one `published` version. Publishing copies nothing: the draft becomes `published` and the previous published version becomes `superseded`, in one transaction. A new draft starts as a copy of the published version. Restoring a superseded version copies it into a new published version, so history only grows. The draft goes with it: what was changed since the last publish is thrown away, after the editor asked, and the next draft starts from the restored version. Otherwise the next publish would bring back the map that the restore was meant to undo.

- **Why:** members must never see a half-traced map, and admins must be able to go back. Whole-version snapshots make both simple and make "what did the map look like on date X" easy to answer.
- **Alternative considered:** editing live rows with a change log. Smaller, but members would see half-finished edits, and undo would mean replaying the log.

### 4. Validation before publishing

The draft can be saved in any state. Publishing runs these checks on the server and refuses with a list of problems if any fail:

- Every lot shape is a valid polygon that doesn't cross itself.
- No two lot shapes overlap (touching edges are fine; up to 1 m² shared is allowed, which absorbs tracing wobble).
- Each map lot links to a lot in this HOA's lot list, and each lot appears at most once.
- Every place has a name of 1 to 60 characters, and notes are at most 300.
- Nothing is more than 2 km from the middle of the HOA's shapes (a warning the admin must confirm, not a hard block).

The middle is the median of the shapes' middles, so one stray pin does not move it.

The editor asks the server for the same checks when it opens and after each save, highlights the problems on the map and lists them in words, so the publish check rarely fails. The checks are in one place, and what the editor says is what publishing goes by. Publish saves what is waiting first, and names the save it is about, so nothing newer or older than what the admin sees is published.

### 5. Plan images and place photos

Uploads use the private file storage from `add-manual-payment`: random file names, the real file type checked from the contents (JPG, PNG or PDF for plans; JPG or PNG for place photos), size limits of 20 MB for plans and 5 MB for photos. A PDF plan's first page is turned into an image on the server. Files are served only through short-lived signed links after the HOA and role checks pass. Plan images are shown only in the editor.

The admin lines up the plan by dragging, resizing and rotating it over the street map. The four corner positions are saved and MapLibre draws it as an image layer at the chosen opacity.

### 6. Role-based map responses

The server builds the map response for each request from the published version and the caller's role:

| Caller | Gets |
| --- | --- |
| Active HOA Member | Lot shapes or pins with lot number and street, places with a link to their photo, roads, and which lot is theirs (from their own membership). |
| Security | Same as a member, without "Your home", plus lot search. |
| HOA Admin | Same as a member, plus the draft for editing, plus the dues view and lot panel on request. |
| Product Owner | Any HOA's map and editor, through the audited support access from `add-auth`. |
| Visitor token | Only the gate, the route line and the destination lot's shape and number (Decision 9). |
| Anyone else | "Not found". |

No response to members, Security or visitors includes member names, member counts or payment status. "Your home" is computed per request and never stored on the map.

The plan image is not part of any of these. It is there to trace over, owners' names may be written on it, and the lots that were traced over it are on the map. What is drawn on a published version never changes, so the server keeps it in memory, and reads only the version, the lot names and the caller's own lot for each request.

Members and guards have the map under a tab, and a guard starts there. Admins have it in their menu, with a link to the editor. Places are buttons with the icon of their type. The lots are also in a list that shows when the keyboard reaches it, because a drawn lot can only be tapped.

### 7. Dues view

A separate admin-only request returns one status per lot, computed from `add-manual-payment`'s ledger when the map is opened or reloaded:

- **Paid up**: balance is zero or in credit.
- **Due**: balance above zero, nothing overdue.
- **Partly paid**: at least one overdue charge has some money allocated to it.
- **Overdue**: at least one overdue charge with nothing allocated.
- **No bills**: the lot has no charges yet.

A lot that has both a partly paid overdue charge and one with nothing allocated is **partly paid**. Money goes to the oldest charge first, so a lot that pays bit by bit would otherwise turn "overdue" as soon as its next bill is late too. A lot that paid ahead and has no charges yet is paid up.

Partly paid lots also have dots and overdue lots have stripes, and a legend gives every color its word. A lot that is still a pin has no room for a pattern, so its word is beside it. A tapped lot keeps its color and gets a thick outline. Switching between the map and the dues view leaves the map where it is.

Tapping a lot in the dues view opens the lot panel: active members (name, owner or tenant), the balance, and a link to the lot's bills. If the payment data can't be loaded, the map shows with neutral colors and a "dues status unavailable" note.

### 8. Routes from the gate

Admins draw internal roads as lines. The roads are turned into a simple graph (road ends, bends and crossings become points) when the first route on a published version is asked for, and it is kept in memory with that version. A road that ends within 5 metres of another one joins it, because few people draw them to the exact point. A gate or a lot that is more than 50 metres from every road is not on a road. The "show this lot" view finds the shortest path from the starting gate to the road point nearest the lot, inside hoa-hub with no outside routing service. The starting gate is the one passed in (Gate Pass will pass the scanning gate) or the main gate. When no gate is marked as main, it is the first one. A map without a gate shows the lot and says that there is no gate to start from. Without roads, or if the roads don't connect, the view shows a straight dashed line with a direction arrow and says "route not available".

The view has its own address, `/map?lot=<key>&from=<gate key>`, for Gate Pass to open. The map shows the whole route, so the guard sees the gate and the lot at once. The search runs in the browser, because the published map already has the number and street of every lot. It shows members nothing they do not have, and they have no search box.

- **Why:** free public routing services don't allow production use and often don't know a subdivision's internal streets. The admin knows them.

### 9. Visitor view: a token interface for Gate Pass

This change defines a small interface: a `MapVisitorAccess` check that takes a token and returns either "invalid" or `{hoa_id, lot_id, gate_id, expires_at}`. `gate_id` is the key of the gate place on the map, which stays the same between versions. Gate Pass will provide the real implementation. This change ships a test-only implementation and keeps the public visitor page switched off until Gate Pass is ready.

The visitor page loads with no sign-in, calls the check, and shows only the published version's gate, route and destination lot on the street map. Expired or invalid tokens get one plain "this link has expired" page with no HOA details. Until Gate Pass is ready, every token counts as invalid. If the pass's gate is not on the published map, the page shows the lot without a route, and never another gate. The endpoint is rate-limited to 30 requests a minute per token and per IP address. Tokens are never logged: the link holds the token after the `#`, and the page sends it in the request's body. Counting needs only hashes, which are kept for a minute.

### 10. One editor at a time

Opening the editor takes the HOA's `MapEditLock` if it is free or if the holder has been idle for 15 minutes. The editor sends a heartbeat every minute. A second admin or Product Owner sees "<name> is editing" and a read-only view of the draft. Every draft save also checks the caller still holds the lock, so a stale tab can't overwrite someone else's work. The lock is released on publish or when the editor is closed.

### 11. Draft saving and offline safety

The editor saves the draft to the server every few seconds after a change. If a save fails, the change stays in the browser's local storage (for up to 7 days) and the editor retries with a visible "not saved yet" note. On reopening, unsaved local changes are offered back to the admin if they still hold the lock.

### 12. Audit trail

Publishing, restoring a version, taking over a stale lock, adding lots with a split block, and any Product Owner edit or publish are written to the HOA's audit trail from `add-auth`, with who, when and the version number. Product Owner changes are also shown to the HOA's admins as "edited by hoa-hub support".

### 13. Performance

The published map is sent as one compact GeoJSON response, cached per HOA and version, and only the small "Your home" or dues data is per user. MapLibre draws lots as one layer, which stays smooth with thousands of shapes. Labels only appear from zoom 17 (block names) and 17.75 (lot numbers). A test checks a seeded HOA with 2,000 lots loads and pans within budget on a throttled mobile profile.

The budget: on a first visit over slow 4G (1.6 Mbit/s, 150 ms) with the processor slowed four times, the map of 2,000 lots shows within 6 seconds. Moving it takes no more than two and a half times as long per picture as moving a map of a few lots on the same device, because computers without a graphics chip draw every map slowly. The backend compresses the map, which makes 535 KB into about 80 KB.

### 14. Quicker drawing

All of this runs in the editor. What it makes is saved like any other change (Decision 11), so the server needs nothing new, except for the new lots of a split block.

- **Splitting a block.** The admin outlines the block with four corners, then gives the number of rows, the lots in each row and the first lot. Rows run along the longer side, and the first lot goes in the corner that was tapped first, so the admin picks where the numbers start. Each lot's corners are found by dividing the outline's opposite sides evenly, so neighbours share their corners exactly and leave no gap or overlap, also when the block is not a perfect rectangle. Numbers run along the first row, then along the next row in the same direction. Turning the numbering around starts every row from its other end, and going around the block reverses every second row. The numbered lots show as a preview, and nothing is saved until the admin adds them.
- **Numbering a new block.** Most HOAs have no lot list when they start on the map, and adding hundreds of lots one by one is slow. So the admin types the block's name and the first number, and the names become "Block 1, Lot 1" and so on. Only when the block is added does the editor ask the server for the lots with those names. The server adds the missing ones in one transaction, for the person who holds the editing lock, and gives back all of them. Sending it again adds nothing. An undo takes the shapes off but leaves the lots on the lot list, because a resident may have picked one by then. Following the lot list stays possible, for lots with other names.
- **Help with the tools.** Each tool shows its steps, with the next one marked. While something is drawn, buttons on the map finish it, take back a corner or cancel it. The tap on the last corner, Enter and Esc still work.
- **Undo.** For each step the editor remembers how the shapes in it were before. Undoing saves them that way again, as a new change. Steps can only be undone newest first, so the draft goes back to a state it was in before, and a lot can't end up on it twice. A step is one shape drawn, moved, edited or taken off, or one block added. Letters typed in one field in one go are one step. The steps are gone when the editor closes, when the lock is lost or a save is refused, and when the latest map is loaded, so undo never reverts someone else's work. The server also refuses a save from someone who lost the lock or whose draft is out of date.
- **Drawing lots in a row.** Picking a lot on the "not on map" list starts tracing, or dropping a pin, for that lot. The new shape is linked to it, and the next lot on the list is ready until the admin stops.
- **My location.** MapLibre's own control asks the browser once, moves the map there and does not follow the device. It is in the editor only.
- **Zooming with two taps.** Two quick taps finish a shape, so they don't zoom the map for someone who is editing. They still do for someone who can only look.

- **Alternative considered for the block:** reading lots from the plan image automatically. It would be less work for the admin, but it is unreliable on scans and photos, and a wrong map is worse than a slow one.

## How each "What can go wrong" item is handled

| Item | How |
| --- | --- |
| Tiles fail to load | MapLibre's style has a plain background layer under the tiles; HOA layers come from our server, so they still draw. A tile error shows the "map details unavailable" note. |
| OpenFreeMap goes away | Decision 1: the style URL is one setting; self-hosted PMTiles is the fallback. Accepted risk. |
| Draft save fails | Decision 11: local storage and retry. |
| Publish fails halfway | Decision 3: one transaction swaps the statuses. |
| Plan upload fails | Decision 5: the draft only points to a file once it's fully stored. |
| Payment data unavailable | Decision 7: neutral colors and a note. |
| Bad files | Decision 5: real type and size checks. |
| Overlaps, self-crossing, duplicate or foreign lots | Decision 4: editor highlights, publish refuses. |
| Long or empty place text | Decision 4. |
| Far-away shapes | Decision 4: warning to confirm. |
| Scraping | Decision 6: signed-in active members only; plan images by signed link. |
| Guessing visitor links | Decision 9: random tokens, expiry, rate limits. |
| Vandalised map | Decisions 3 and 12: versions and audit. Accepted risk. |
| Product Owner edits | Decision 12. |
| Malicious uploads | Decision 5. |
| Cross-HOA access | Decision 6: HOA-scoped data layer; "not found" for other HOAs. |
| Members or guards editing or seeing dues | Decision 6. |
| Inactive accounts | `add-auth` blocks them; Decision 6 returns "not found". |
| Visitor seeing more | Decision 9: the response only has three items. |
| Personal data | Decision 6: no names, counts or status outside the admin lot panel. |
| Tile provider sees IPs | Accepted; no personal data in tile requests. |
| Location refused or unknown | Decision 14: a note, and the map stays put. |
| Block outline not usable, or too many lots | Decision 14: refused with a message before anything is added. |
| More shapes than lots left | Decision 14: extra shapes have no lot, and are flagged like any other. |
| Untraced lots | Editor lists lots from the lot list with no `MapLot`. |
| Two editors | Decision 10. |
| Removed lot | The editor flags `MapLot`s whose lot was removed; the publish response leaves them out. |
| 2,000 lots | Decision 13. |
| Nothing published | "Coming soon" message. |
| No roads, several gates | Decision 8. |
| Member with no lot, sold or vacant lot | Decision 6: "Your home" comes from the caller's active membership. |

## Risks / Trade-offs

- **OpenFreeMap has no uptime guarantee.** Mitigated by the plain-background fallback and the option to self-host.
- **New subdivisions may be missing from street maps.** The plan image and admin-drawn roads cover it.
- **Snapshot versions use more storage** than a change log. At 2,000 lots a version is a few hundred KB, which is fine.
- **The visitor page depends on Gate Pass.** Built and tested now, switched on later.

## Migration Plan

New tables only. No existing data changes. The map can ship behind a per-HOA switch, and the dues view can be hidden if `add-manual-payment` isn't live yet. Rolling back means switching the map off; map data stays.

## Open Questions

- Which tech stack and database the team picks (affects whether PostGIS is used).
- Whether to add an optional satellite layer later, and with which provider.
