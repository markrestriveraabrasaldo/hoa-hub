# Proposal: Add gate passes for visitors (add-gate-pass)

## Why

Today a visitor arriving at a village gate gives a name, the guard calls the resident or flips through a paper logbook, and nobody can say later who came in, for which house, or whether they left. Many villages also sit inside a bigger estate with its own perimeter gates, so a visitor can be stopped twice and asked the same questions each time. This change lets members create a gate pass for each visitor, share it as a link with a QR code, and lets guards scan it, check every person's ID, and record the visit in and out. Admins get a gate log, construction crews wait for admin approval, and visitors get a map to the right gate and lot.

This change builds on `add-auth` ([PR 5](https://github.com/markrestriveraabrasaldo/hoa-hub/pull/5)) for roles, one HOA per account, HOA data isolation, the lot list, the email service and the audit trail, and on `add-map` ([PR 7](https://github.com/markrestriveraabrasaldo/hoa-hub/pull/7)) for the "show this lot" view, routes from a gate and the limited visitor view. It does not use `add-manual-payment` ([PR 6](https://github.com/markrestriveraabrasaldo/hoa-hub/pull/6)): dues status never affects passes.

## Who it is for

| Role | What they can do in this change |
| --- | --- |
| **HOA Member** (owner or tenant) | Create passes for visitors to their own lot, share the link, see the pass status and visit history for their own passes, raise the number of people on a pass, and cancel a pass before check-in. Get notified when a visitor checks in, checks out or is refused, and when a construction pass is approved or rejected. |
| **HOA Admin** | Everything a member can do, for any lot in their HOA. Approve or reject construction passes, choose which pass types need approval, cancel any pass, raise a lot's active-pass limit, manage their HOA's gates and guards, see the gate log for visits to their HOA's lots, and enter visits from the paper logbook. |
| **Security** | Scan passes (or type the backup code) at the gate they are on duty at, check an ID for every person, check visitors in and out, refuse entry with a reason, and see today's visits at their gate. They see the visitor name, purpose, number of people, plate number, destination ("Village, Lot") and valid time, never resident names, phone numbers or dues. |
| **Estate Admin** (new role) | For an estate association or its security office: manage the estate's outer gates and shared gates and the guards who staff them, and see the log of visits at those gates. No access to any HOA's members, dues, maps or passes beyond what those gates show. |
| **Product Owner** | Set up estates, villages and phases, link each HOA to the areas it owns, and invite an estate's first Estate Admin. Read-only support access to gate data through the audited support view from `add-auth`. |
| **Visitor** (no account) | Open the pass link to see their QR code, backup code, name, valid time, and the limited map from `add-map` showing the gate to use, the route and the destination lot. |

## What Changes

- **Estates, villages and phases.** A new optional area tree: Estate → Village → Phase. Each HOA owns one or more areas (Westwood's single HOA owns the whole Westwood village; each WC HOA body owns its own village or phase). Every lot belongs to one area. A village that isn't inside an estate works exactly as before. Villages join one at a time.
- **Gates cover areas.** Each gate has a list of the areas it serves. A village gate can serve every phase or only some (the north gate serves Westwood 4 and 5, the south gate 6 and 7). An estate's outer gate serves the whole estate. A gate shared by several HOAs belongs to the estate.
- **Estate Admin role.** Runs the estate's outer and shared gates and their guards. Added only when the estate association joins hoa-hub.
- **Passes.** A member creates a pass for their lot with the visitor's name, a type (Guest, Delivery, Service, Construction), an optional note, the number of people, an optional plate number, and a start and end time. Passes are single-entry by default (up to 24 hours), or multi-day (up to 7 days, one entry per day).
- **Approval.** Construction passes wait for HOA Admin approval. Guest, Delivery and Service passes are valid as soon as they are created. HOA Admins can switch approval on for other types.
- **Sharing.** Each pass has a link the member shares through Messenger, Viber, SMS or any app. The link shows a QR code, an 8-character backup code, the visitor name, valid time and the limited map to the right gate and lot. hoa-hub doesn't send SMS.
- **At the gate.** The guard scans the QR in hoa-hub. The app says whether the pass is valid **at this gate**: valid, not yet valid, expired, cancelled, not approved, already checked in, or "wrong gate, use the South Gate". On a valid pass the guard records an ID check (type only) for every person, and the count must equal the number of people on the pass before **Check in** works. The guard can **Refuse entry** with a reason. The scan opens the map's "show this lot" view with a route from this gate.
- **Check-out and the gate log.** Guards check visitors out when they leave. Each gate a visitor passes (outer gate, then village gate) is recorded, so admins see the whole trip. Visits still open when the pass ends are closed as "no check-out recorded".
- **No connection.** If the guard's phone is offline, the app says "No connection, call the resident". The guard verifies by phone using the gate's existing contact list and writes the visit in the paper logbook. An HOA Admin can enter logbook visits later. Nothing is stored on the guard's phone.
- **Notifications.** In-app and email: visitor checked in (at any gate), checked out, refused; construction pass approved or rejected; a pass expired without approval.
- **Limits.** A member can have at most 20 active passes at once. HOA Admins can raise that for one lot.
- **Removed members.** Their future passes are cancelled and their visitors' links stop working.
- **Privacy.** Visitor details are erased 90 days after the visit; the visit record (lot, gate, times, guard, ID types checked) is kept for 1 year. ID numbers and ID photos are never stored.
- **Audit trail.** Approvals, rejections, admin cancellations, setting changes, limit changes, logbook entries and refusals are written to the HOA's audit trail (and the estate's, for estate gates).
- **Map.** This change provides the real `MapVisitorAccess` implementation for `add-map`'s visitor view and switches that view on.

## Out of scope

- Residents' own vehicles (car stickers, RFID tags, boom gates or plate cameras).
- Storing ID numbers or photos, or face checks.
- Sending SMS or push notifications to phones. In-app and email only for now.
- Offline scanning: the guard calls the resident instead.
- Walk-in visitors with no pass. Guards handle them as today (call the resident, paper logbook); an admin can enter them later.
- Recurring passes for household staff beyond 7 days (helpers, drivers). Planned as a later change.
- Delivery-company integrations (Grab, Lalamove).
- One member belonging to several HOAs (still not supported by `add-auth`).
- Estates signing up on their own. Product Owners set them up.
- Choosing the app's tech stack. The design names approaches and free libraries only.

## Capabilities

### New Capabilities

- `gate-pass/estates`: estates, villages and phases, which HOA owns which areas, gates and the areas they cover, the Estate Admin role, and which guards work which gate.
- `gate-pass/passes`: creating, sharing, approving, limiting, changing and cancelling passes, the visitor link, notifications to members, and keeping or erasing visitor details.
- `gate-pass/gate-check`: scanning at a gate, the validity answer, ID checks per person, check-in, refusal, check-out, the no-connection fallback, logbook entries and the gate log.

### Modified Capabilities

None as spec deltas. `auth/membership`, `map/viewing` and `map/editing` are not yet archived into `openspec/specs/`, so this change describes what it adds to them in its own specs and design:

- `add-auth`: a new **Estate Admin** role, and each lot gets an area (village or phase).
- `add-map`: gate places on the map link to the gates defined here, and this change supplies the real visitor-link check and switches the visitor view on.

## What can go wrong

Each item says how the change handles it, or marks it as an accepted risk. The design explains the "how" for each one.

### Failures

- **Guard's phone has no internet**: scanning stops with "No connection, call the resident". The guard verifies by phone and writes in the paper logbook; an HOA Admin enters the visit later, marked "from logbook". Accepted risk: during an outage hoa-hub can't check passes, the same as today.
- **Server or database fails during check-in**: check-in is all or nothing. The guard sees "Not saved, try again", and a retry never creates two check-ins. Handled.
- **Email service is down**: notifications show in-app and the email is retried. A visitor's entry never waits for an email. Handled.
- **Map can't load on the pass link or after a scan**: the QR, code and pass details still show. The guard still sees the lot number. Handled.
- **Camera won't read the QR** (cracked screen, low light): the guard types the 8-character backup code. Handled.

### Bad input

- Visitor name required, up to 100 characters. Note up to 200. Plate number up to 10 letters and numbers. Handled.
- Number of people from 1 to 20 per pass. Handled.
- An end time before the start, a start in the past, a single-entry pass over 24 hours or a multi-day pass over 7 days is rejected. Handled.
- A lot the member doesn't belong to is refused. Handled.
- A malformed or unknown QR or code shows "Pass not found" and counts toward the guessing limit. Handled.
- A name on the ID that doesn't match the pass: the guard refuses entry with the reason "name doesn't match". Handled.

### Misuse and abuse

- **Screenshot shared around**: a single-entry pass checks in once; after that every scan shows "Already used". Multi-day passes allow one entry per day. Handled.
- **More people than the pass allows**: one ID check per person, and check-in needs the count to match. Extra people wait until the member raises the count. Handled.
- **Guessing codes**: codes are long and random. More than 10 "not found" results in 5 minutes pause scanning for that guard for 5 minutes, on any phone and at any gate, and alert the gate's admin. Handled.
- **A stolen account or a member selling passes** (for example, to people using the village as a shortcut or parking): at most 20 active passes per member, every pass shows its lot and creator to admins, and admins can cancel passes. Accepted risk: a member can still invite people they shouldn't; the HOA's own rules handle that.
- **A guard checking in a friend without a pass**: check-in only works on a valid pass with ID checks recorded under the guard's account. Walk-ins go in the paper logbook, entered later by an admin. Accepted risk: guards can still wave people through physically.
- **A guard looking up residents**: guards see only "Village, Lot" and never names or phone numbers. Handled.
- **An admin approving their own friends' construction pass or cancelling others' passes**: every approval and cancellation is audited. Accepted risk, like other admin actions.

### Permissions (who must NOT be able to do this)

- A member must not create, see or cancel passes for another lot. Handled, with tests.
- Security must not see resident names, phone numbers, dues or passes for areas their gate doesn't cover. Handled, with tests.
- A guard must not scan at a gate they're not assigned to. Handled, with tests.
- An Estate Admin must not see any HOA's members, dues, maps, passes not scanned at their gates, or village-only gate logs. Handled, with tests.
- An HOA Admin must not see visits to another HOA's lots, even at a shared gate. Handled, with tests.
- Nobody but a Product Owner can create an estate or change which areas an HOA owns. Handled, with tests.
- Pending, removed or locked accounts can't create or scan passes. Handled, with tests.
- A visitor link must show nothing but its own pass and the limited map, and nothing once the pass ends. Handled, with tests.

### Resident privacy

- Visitor details collected: name, purpose type and note, number of people, optional plate number. No ID numbers or photos.
- The member, their HOA Admins and guards at gates that cover the lot see visitor details. Estate Admins see visitor details only for visits at their gates. Members never see other lots' visitors.
- Guards and Estate Admins see the destination as "Village, Lot" only.
- Visitor details are erased 90 days after the visit. The visit record without visitor details is kept for 1 year, then deleted.
- Pass codes are random and carry no names or lot numbers. Visitor names, plate numbers and codes never appear in logs.
- Accepted risk: a pass link can be forwarded. Anyone with it sees the visitor name, time and route to one lot, until the pass ends.

### Edge cases

- **Village with no estate**: no outer gates; the village gate is the only checkpoint.
- **Village with one gate or several gates by phase**: each gate's covered areas decide where a pass is valid. The visitor link and the map route point to the right gate.
- **Outer gate then village gate**: checked in at each; the log shows the whole trip. Check-out is recorded at each gate on the way out.
- **Same pass scanned at two gates of the same level at once**: only the first check-in counts; the second guard sees "Already checked in at North Gate".
- **Visitor arrives early or late**: "Not yet valid" or "Expired". The member can change the time from their phone.
- **Construction pass not approved before it starts**: it expires as "Not approved" and the member is told.
- **Forgotten check-out**: closed automatically when the pass ends, marked "no check-out recorded".
- **Lot sold or member removed**: their future passes are cancelled and links stop working.
- **Pass for a lot that changes phase** (an admin fixes the lot's area): the pass follows the lot's current area.
- **Time zones**: all times use the HOA's local time (Philippine time by default).
- **Many visitors at once** (a party): an admin raises the lot's limit or creates the passes.

## Grill log

The `/grill` session was run with Mark on 2026-12-10.

**Decisions**

- Members create a pass per visitor and share it as a link with a QR code and backup code. Security scans it in hoa-hub, sees the visitor, purpose, destination and valid time, then checks in and out. HOA Admins see a gate log. Residents' own vehicles are out of scope.
- Security sees the purpose (type plus note).
- Validity: valid when created, inside a member-chosen time window (up to 24 hours), single-entry by default, multi-day up to 7 days with one entry per day, cancellable before check-in.
- Approval: Construction passes (contractors, renovations, material deliveries) need HOA Admin approval. Other types are valid right away; admins can switch approval on for them.
- Estates: villages can sit inside an estate with outer perimeter gates. Each village has 1 or 2 gates, and with 2 gates each serves specific phases. Some villages are one HOA (Westwood), others have many HOA bodies (WC, villages 1 to 29). Model: an area tree Estate → Village → Phase; each HOA owns one or more areas; each gate covers a list of areas; a pass is checked against the gate's areas, with "wrong gate" pointing to the right one.
- Estate Admin role for the estate association or security office: runs outer and shared gates and their guards; sees only those gates' logs. Product Owners set up estates and link HOAs.
- Estates are optional; villages join one at a time and work without an estate.
- Visitor details: name, purpose type and note, number of people, optional plate number. No ID photo or number stored. Visitor details erased 90 days after the visit.
- ID check is mandatory: the guard records an ID check (type only) for every person, and the count must equal the number of people on the pass before check-in. A name mismatch means refusing entry with a reason, and the member is notified.
- No internet: the guard calls the lot owner to verify. No offline pass list on the phone.
- Notifications: in-app and email for check-in, check-out, refusal, and construction approval or rejection. No SMS for now.
- Pass limit: up to 20 active passes per member at once, freed when a pass is used, expires or is cancelled. Admins can raise it per lot.
- Mark accepted the remaining defaults: random QR codes with an 8-character backup code; single-entry passes check in once; scan-guessing limits; dues never block passes; removed members' passes cancelled; owners, tenants and admins can create passes; admins cancel passes and set approval types; forgotten check-outs closed automatically; first check-in wins at two gates; unapproved construction passes expire; the visitor link shows the QR, code, name, time and limited map; gate log visibility by role; HOA local time; visit records kept 1 year.

**Assumptions added while writing (please check in review)**

- Pass types are fixed: Guest, Delivery, Service (helpers, repair, utilities) and Construction. Admins can't add their own types yet.
- A pass is valid at a gate if the gate covers the lot's area or any area above it (so an outer gate accepts every pass for a lot in its estate).
- At an outer gate the guard does the ID checks and check-in too. The village gate repeats the scan and ID checks, since a different guard is there.
- The guard's on-duty gate is chosen when they sign in on a gate phone, from the gates they are assigned to. A guard can be assigned to several gates.
- The member can raise the number of people and change the times of a pass until check-in. After check-in only the number of people can be raised.
- The backup code is 8 characters from an alphabet without look-alike letters (no 0/O or 1/I).
- Scan guessing limit: more than 10 "not found" results in 5 minutes pauses scanning for that guard for 5 minutes, on any phone and at any gate, and alerts the admin of that gate (Mark, December 29, 2026; it was "on that phone", which signing out and in again would get around).
- Number of people per pass: 1 to 20.
- The pass link works from the time the pass is created until it ends, so the visitor can check the map beforehand.
- Logbook entries by admins have the visitor name, lot, gate, date and times, and are marked "from logbook". They can be entered up to 7 days after the visit.
- A refused visitor can be scanned again later (for example once the member raises the count); the refusal stays in the log.
- Multi-day passes: "one entry per day" resets at midnight HOA time.
- Construction passes need approval each time they are created; there's no standing approval for a contractor yet.
- When a lot moves to another area, its open passes follow the new area, and visitors already inside are not affected.
- An Estate Admin is invited by a Product Owner (the first one) or another Estate Admin. They don't belong to any HOA.

**Open risks**

- During a network outage hoa-hub can't check passes, and guards rely on calling residents and the paper logbook, as today.
- Guards need the resident's phone number when offline, and hoa-hub doesn't show it to them, so each gate keeps its existing contact list.
- A forwarded pass link shows the visitor's name and the route to one lot until the pass ends.
- Guards can still let people through physically without a pass; hoa-hub only records what they enter.
- The app's tech stack isn't chosen yet, so the design names approaches and free libraries only.

## Impact

- Depends on `add-auth` (PR 5) for accounts, roles, HOA isolation, lots, the email service and the audit trail. Adds the Estate Admin role and an area on each lot.
- Depends on `add-map` (PR 7) for the "show this lot" view, routes from a gate and the visitor view. Gate places on the map link to gates defined here.
- Doesn't depend on `add-manual-payment` (PR 6).
- New data: estates, areas, HOA-to-area links, gates, gate coverage, guard assignments, passes, visits, gate events, ID checks, notifications and logbook entries.
- New front-end library: a free, open-source QR scanner and QR generator that run in the browser. No paid services.
- New background jobs: closing forgotten visits, expiring unapproved passes, erasing visitor details after 90 days and deleting visit records after 1 year.
