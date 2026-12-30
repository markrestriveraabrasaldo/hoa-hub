# Proposal: Add an interactive HOA map (add-map)

## Why

Residents, guards and visitors in a subdivision often don't know where a lot or the clubhouse is, and HOA Admins have no quick way to see which parts of the subdivision are behind on dues. Today they rely on a printed plan on the guardhouse wall, if there is one. This change gives each HOA a polished, interactive map of its own subdivision: every lot, the gate and the amenities, easy to zoom and tap on a phone. Admins get a dues view on the same map, and the map is ready for the Gate Pass feature to point guards and visitors to a destination lot.

This change builds on `add-auth` ([PR 5](https://github.com/markrestriveraabrasaldo/hoa-hub/pull/5)) for roles, one HOA per account, HOA data isolation, the lot list, the audit trail and the audited Product Owner support access, and on `add-manual-payment` ([PR 6](https://github.com/markrestriveraabrasaldo/hoa-hub/pull/6)) for lot balances and overdue status.

## Who it is for

| Role | What they can do in this change |
| --- | --- |
| **HOA Member** (owner or tenant) | View their HOA's published map. Tap any lot to see its lot number and street. Their own lot is marked "Your home" with a link to their bills. Tap a place to see its name, photo, opening hours and note. |
| **HOA Admin** | Everything a member can do, plus: edit the map as a draft (upload an optional plan image, trace lots, drop pins, add places and roads) and publish it, restore an earlier version, and open the **dues view** that colors each lot by payment status. Tap a lot to see its members and bills. Only for their own HOA. |
| **Security** | The member view plus a search box to find a lot fast, and a "show this lot" view with a route from the gate, which Gate Pass will open after a scan. No dues colors and no resident names. |
| **Product Owner** | Edit and publish any HOA's map as a setup service, for HOAs that send a sketch or photo of their plan. Every Product Owner edit is in that HOA's audit trail. |
| **Visitor** (no account) | Only through a gate pass link, once Gate Pass exists: a limited map with the gate, the route and the destination lot, which stops working when the pass expires. |

## What Changes

- Each HOA gets one map, drawn on a free street map (MapLibre GL JS with OpenFreeMap tiles). No paid map service is needed.
- HOA Admins can upload their subdivision plan (JPG, PNG or PDF) as a see-through layer and line it up with the street map. The plan image is optional: without one, admins trace on the street map directly.
- In a simple editor, admins trace each lot as a shape, or drop a pin first and draw the shape later, and link it to a lot from the `add-auth` lot list. They add places (gate, guardhouse, clubhouse, pool, park and others) as pins with a name, icon, photo, opening hours and note, and can draw the subdivision's internal roads and name them.
- To make a whole subdivision quick to draw, the editor can **split a block into lots** at once, **undo** the last changes, and **draw the lots on the "not on map" list one after another**. A **"my location"** button takes an admin who is at the subdivision straight there.
- Edits are saved as a **draft**. Members keep seeing the last published map until an admin presses **Publish**. Every published version is kept, and an admin can restore an earlier one.
- Members see lot numbers and streets only, never who lives where. Their own lot is marked "Your home" with a link to their bills.
- HOA Admins can switch to a **dues view** that colors each lot as paid up, due, partly paid, overdue or no bills, using `add-manual-payment` balances. Colors refresh when the map is opened or reloaded.
- Security gets a lot search and a "show this lot" view with a route from the gate along the roads the admin drew. Gate Pass will open this view after a scan.
- The map provides a **limited visitor view** that a gate pass link can open without signing in. It shows the gate, the route and the destination lot only, and stops working when the pass expires. Gate Pass decides how passes are created and shared.
- Publishing, restoring and every Product Owner edit go into the HOA's audit trail.
- The map looks polished on phones and desktops: smooth zoom and pan, styled lot shapes, place icons, and lot labels that appear as you zoom in.

## Out of scope

- **Satellite view.** No satellite imagery is free for a commercial app. The design keeps the map provider swappable so a satellite layer (for example Esri's free tier) can be added later as an optional switch.
- Creating, sharing and scanning gate passes, and deciding pass expiry. That is the Gate Pass change; this change only provides the views it opens.
- Live dues colors that update without a reload.
- Turn-by-turn directions, voice guidance or routes outside the subdivision.
- Showing residents' names, photos or payment status to members, guards or visitors.
- A resident directory or "who lives here" search.
- Indoor maps, 3D buildings drawn by admins, or uploading CAD or GIS files.
- Offline maps for guards.
- Choosing the app's tech stack. The design recommends the map libraries Mark agreed to (all free and open source), not the rest of the stack.

## Capabilities

### New Capabilities

- `map/viewing`: the published map for members, Security and admins, the dues view, lot search, the "show this lot" view with a route, and the limited visitor view.
- `map/editing`: the draft editor, plan images, tracing lots, places and roads, publishing and restoring versions, the single-editor lock, and the audit trail for map changes.

### Modified Capabilities

None. `auth/membership` and `payments/billing` are used as they are.

## What can go wrong

Each item says how the change handles it, or marks it as an accepted risk. The design explains the "how" for each one.

### Failures

- **Street map tiles fail to load** (OpenFreeMap down or slow): lot shapes, pins and labels still show on a plain background with a "map details unavailable" note. Nothing else breaks. Handled.
- **OpenFreeMap shuts down or changes its terms**: the same map files can be self-hosted for the cost of storage, and the provider is one setting. Accepted risk, with a fallback.
- **Saving a draft fails** (network drops while tracing): the editor keeps unsaved changes on the admin's device and retries, so tracing work isn't lost. Handled.
- **The device can't tell where it is, or the admin says no to sharing it**: the editor says so in a short note and the map stays where it was. Handled.
- **Publishing fails halfway**: publishing is all or nothing, so the previous published map stays in place. Handled.
- **Plan image upload fails**: the draft is unchanged, and the admin can try again. Handled.
- **Payment data can't be loaded for the dues view**: the map still shows, with lots in a neutral color and a "dues status unavailable" note. Handled.

### Bad input

- Plan images that aren't JPG, PNG or PDF, or are over 20 MB, are rejected with a clear message. The real file type is checked, not just the name. Handled.
- Lot shapes that overlap another lot or cross themselves are highlighted, and the map can't be published until they are fixed. Handled.
- A map lot must link to exactly one lot from the HOA's lot list, and one lot can't be drawn twice. Handled.
- Place names are required and up to 60 characters, notes up to 300. Place photos follow the plan image rules, up to 5 MB. Handled.
- Shapes or pins placed absurdly far from the rest of the subdivision trigger a warning before publishing. Handled.

- Splitting a block needs an outline with four corners that doesn't cross itself, and makes at most 200 lots at once. The admin sees the numbered lots before they are added. Handled.
- When a block makes more lots than are left on the "not on map" list, the extra shapes are added without a lot and highlighted. Handled.

### Misuse and abuse

- **Scraping the subdivision layout**: the map is only shown to signed-in, active members of that HOA, and plan images only through short-lived private links. Visitor links show only one route and expire. Handled.
- **Guessing visitor links**: links carry a long random token, expire with the pass, and the endpoint is rate-limited. Handled.
- **An admin vandalising the map**: every publish and restore is in the audit trail, and any earlier version can be restored. **Accepted risk**: an admin can still publish a bad map for their own HOA; the board is responsible for choosing admins.
- **A Product Owner editing without being asked**: every Product Owner edit is in the HOA's audit trail and shown to its admins as "edited by hoa-hub support". Handled.
- **Malicious file upload**: plan images and place photos are stored privately, never run, and served only through short-lived signed links. Handled.

### Permissions (who must NOT be able to do this)

- Nobody must see another HOA's map, plan image or places. Handled, with tests.
- Members and Security must not edit, publish or restore the map, or see the draft. Handled, with tests.
- Members, Security and visitors must not see dues colors, balances or who lives in a lot. Handled, with tests.
- Pending, removed or locked accounts must not see the map. Handled, with tests.
- A visitor link must show nothing but the gate, the route and its one destination lot, and nothing after it expires. Handled, with tests.
- An HOA Admin of one HOA must not edit another HOA's map. Only Product Owners can edit across HOAs, and only with an audit entry. Handled, with tests.

### Resident privacy

- The map holds no personal data: lot shapes, lot numbers, streets and places only. Resident names appear only in the admin's lot panel, which follows `add-auth`'s rules.
- "Your home" is worked out on the member's own request, so other members can't tell which lot belongs to whom.
- The plan image can show the whole layout and sometimes owner names written on it. It is private to that HOA's signed-in members, and admins are asked to remove names before uploading.
- Map tiles are loaded from OpenFreeMap, which sees the viewer's IP address and the area being viewed, like any web map. No account, lot or personal data is sent. Accepted.
- "My location" is asked for only when an editor taps the button. The position stays in the browser and is never sent to hoa-hub or saved. The map then loads tiles for that area, so OpenFreeMap sees it as it sees any area being viewed.
- Lot IDs, names and tokens never appear in logs. Visitor tokens appear in the link by necessity, are random and expire.

### Edge cases

- **Lots not traced yet**: listed in the editor as "not on map", and simply not shown to members.
- **Blocks that aren't a neat grid** (curved streets, bigger corner lots): splitting gives equal lots as a start, and each one can be adjusted or taken off after.
- **Location on a computer**: it can be off by a few streets or more, so the button only moves the map and never places anything.
- **Undo after reopening the editor**: undo covers changes since the editor was opened. Earlier published versions are still there to restore.
- **Two admins editing at once**: the second sees "Ana is editing" and can only view until the first publishes or leaves. A Product Owner editing counts the same way.
- **A lot removed from the lot list**: its shape is flagged in the editor and hidden from members after the next publish.
- **Thousands of lots**: the map stays smooth with up to 2,000 lots. Lot numbers appear only once you zoom in far enough to read them.
- **No published map yet**: members see "Your HOA's map is coming soon".
- **No roads drawn**: the "show this lot" view highlights the gate and the lot with a straight dashed line and a direction arrow instead of a route.
- **More than one gate**: the route starts at the gate where the pass was scanned, or at the gate marked as main.
- **A member with no lot** (for example an admin who isn't a resident): no "Your home" marker.
- **A lot sold or vacant**: the shape doesn't change. "Your home" follows whoever is an active member of the lot.

## Grill log

The `/grill` session was run with Mark on 2026-12-10.

**Decisions**

- Purpose: each HOA gets a map of its subdivision with every lot and places like the gate, clubhouse and pool. It should be beautiful and interactive.
- Members see lot numbers and streets only, never who lives where. Their own lot shows "Your home" and a link to their bills. Places show name, photo, opening hours and a short note.
- HOA Admins get a dues view that colors lots as paid, partly paid or overdue, and can click a lot to see its members and bills.
- Security sees the member map plus a lot search. Scanning a gate pass (in the Gate Pass change) opens the map zoomed to the destination lot with a route from the gate.
- Visitors with a gate pass get a limited map with no sign-in: the gate, the destination lot and the route, nothing else. It stops working when the pass expires. Gate Pass decides the pass details.
- Map source: lots and pins drawn on a street map. The HOA's plan image is an optional see-through layer to trace over. Without one, admins trace on the street map or drop pins first and draw shapes later.
- Who edits: HOA Admins edit their own HOA's map. Product Owners can edit any HOA's map as a setup service. Every edit is audited.
- Publishing: edits are a draft until an admin presses Publish. Members keep seeing the last published map. Admins can go back to an earlier published version.
- Dues colors refresh when the map is opened or reloaded, not live.
- Tech must be free: MapLibre GL JS (map engine), OpenFreeMap (street map tiles), Terra Draw (drawing tool), shapes stored as GeoJSON in our own database. Satellite view is out of scope for now and could be added later with Esri's free tier.
- Failures: tiles down shows shapes on a plain background; failed draft saves are kept on the device and retried; publishing is all or nothing.
- Bad input: plan images JPG, PNG or PDF up to 20 MB; no overlapping or self-crossing lot shapes; each map lot links to exactly one listed lot, once; place names required up to 60 characters, notes up to 300, place photos up to 5 MB.
- Edge cases: untraced lots listed as "not on map"; one editor at a time with an "is editing" notice; removed lots flagged and hidden after the next publish; smooth up to 2,000 lots with labels on zoom; "coming soon" when nothing is published.
- Privacy: no HOA sees another's map; visitor links show only the gate, route and destination; plan images private to signed-in members; publishing, restoring and Product Owner edits are audited.

**Assumptions added while writing (please check in review)**

- Roads: admins can draw the subdivision's internal roads as lines, and the route is the shortest path along them, worked out inside hoa-hub with no outside service. Without roads, the view shows a straight dashed line and a direction arrow.
- Gates: an HOA can have several gate places, one marked as main. Routes start at the gate the pass was scanned at, or the main gate.
- Road names: each drawn road has an optional name typed by the admin, because free street maps miss many street names inside subdivisions. Where the street map has the same name, only the admin's is shown.
- Street name: each map lot has an optional street name typed by the admin, since the `add-auth` lot list has only a lot label.
- Dues view colors: **paid up** (nothing owed), **due** (owed but nothing overdue), **partly paid** (an overdue bill has some payment on it), **overdue** (an overdue bill with nothing paid), and **no bills** (gray). Each color also has a pattern or label, so it works for color-blind admins.
- The admin lot panel shows the lot's active members (name, owner or tenant) and its balance, with a link to that lot's bills.
- The editing lock lasts while the editor is open and expires after 15 minutes with no activity, so a closed laptop doesn't block other admins.
- Unsaved draft changes are kept in the admin's browser for 7 days.
- Every published version is kept. Restoring one publishes it again as a new version, so the history only grows.
- Lining up the plan image is done by dragging, resizing and rotating it over the street map. A PDF plan uses its first page only.
- Place types: gate, guardhouse, clubhouse, pool, park, court, chapel, playground, parking, other. Each has its own icon.
- The "far from the rest" warning triggers for anything more than 2 km from the middle of the HOA's other shapes.
- Labels appear from about street-level zoom: block names from zoom 17, and all lot numbers together a little closer (zoom 17.75), once they fit.
- The visitor view is built and tested in this change with a test-only pass, and switched on when Gate Pass ships.
- Visitor links are limited to 30 requests a minute per link and per IP address.
- Members see places' opening hours as plain text typed by the admin, not a structured schedule.

**Added on 2026-12-28**

Mark tried the first editor and asked what would make the map easier to use. Decisions:

- Add a "my location" button to the editor, because an HOA with nothing drawn opens on the whole country. A place search was left out: it needs another outside service, and smaller subdivisions may not be in it.
- Add splitting a block into lots, undo, and drawing the "not on map" lots one after another.
- Copying a lot and a progress count were left for later.

Assumptions (please check in review):

- A block is split into 1 to 10 rows of equal lots, at most 200 lots at once.
- Lots are linked in the order of the lot list, from a first lot the admin picks, skipping lots that are on the map already. The admin can turn the numbering around, or let it go around the block, so the second row runs back the other way.
- Undo goes back up to 50 steps. A split block is one step. There is no redo.
- "My location" is in the editor only, not on the members' map.

**Added on 2026-12-30**

Mark tried to split his first block and got stuck twice. Decisions:

- Split block can create the lots: the admin types "Block 1" and a first number, and the missing lots go on the lot list and the map together.
- Every tool of the editor explains itself, and a shape can be finished or cancelled with a button instead of a key.

Assumptions (please check in review):

- Product Owners who edit as hoa-hub support can add lots this way too, as they can edit the map.
- An undo leaves the new lots on the lot list.

**Open risks**

- OpenFreeMap is a free community service with no uptime guarantee. The fallback is self-hosting the same map files.
- Free street maps may not show newer subdivisions' internal streets, so the plan image or admin-drawn roads carry that detail.
- An admin can publish a wrong or vandalised map for their own HOA. The audit trail and version restore fix it, but don't prevent it.
- The app's tech stack isn't chosen yet, so the design names only the map libraries.

## Impact

- Depends on `add-auth` (PR 5) for `Hoa`, `Lot`, `Membership`, roles, the HOA-scoped data layer, the audit trail and audited Product Owner access.
- Depends on `add-manual-payment` (PR 6) for lot balances and overdue status in the dues view. The rest of the map can ship before payments if needed, with the dues view switched off.
- Gate Pass will depend on this change's "show this lot" and visitor views.
- New data: map versions, map lots, places, roads, plan images and the editing lock.
- New front-end libraries: MapLibre GL JS and Terra Draw (both free and open source). New outside service: OpenFreeMap tiles (free, no key).
- Uses the private file storage from `add-manual-payment` for plan images and place photos.
