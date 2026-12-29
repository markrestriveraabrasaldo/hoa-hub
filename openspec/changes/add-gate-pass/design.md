# Design: add-gate-pass

## Context

There is no app code yet and the tech stack is not chosen (see `AGENTS.md`). This design describes approaches and names only free, open-source browser libraries where a choice matters. It builds on `add-auth` (accounts, roles, HOA-scoped data layer, lots, email service, audit trail, audited Product Owner access) and on `add-map` (the "show this lot" view, routes from a gate, gate places, and the `MapVisitorAccess` interface for the visitor view).

See `proposal.md` for why, who it is for and what is out of scope. Behaviour is defined in `specs/gate-pass/estates/spec.md`, `specs/gate-pass/passes/spec.md` and `specs/gate-pass/gate-check/spec.md`.

## Goals / Non-Goals

**Goals:**

- Fit real Philippine village layouts: estates with outer gates, villages with one or two gates, gates that serve specific phases, and villages with one HOA or many.
- A guard can check a visitor in within seconds on a cheap phone.
- Guards, Estate Admins and visitors never learn who lives where.
- No paid services.

**Non-Goals:**

- Offline scanning, resident vehicle access, ID storage, SMS.

## Decisions

### 1. Areas: one tree, with ownership on top

New entities:

- `Estate`: name.
- `Area`: a village or phase, with `kind` (`village` or `phase`), `parent_id` (the village for a phase) and an optional `estate_id` (villages only).
- `HoaArea`: links an HOA to an area it owns. A unique index on `area_id` makes each area owned by at most one HOA. Owning a village means owning all its phases.
- `Lot.area_id`: added to `add-auth`'s `Lot`. Required when the village has phases.

**Why:** Mark described both a single HOA per village (Westwood) and many HOA bodies per village (WC 1 to 29), inside estates with perimeter gates. A tree of areas with HOA ownership on top handles both without special cases, and estates stay optional.

**Alternative considered:** making each phase its own HOA. It breaks villages like Westwood, where one HOA runs all phases and one set of admins should see everything.

### 2. Gates and coverage

- `Gate`: name, owner (`hoa_id` or `estate_id`, exactly one) and `kind` (`outer` or `village`). It is linked to the map by name: the `MapPlace` of type gate with the same name, where capitals and spaces don't count. So an estate's gate is found on the map of every HOA it serves, and publishing a new map breaks nothing. A gate that is not on the map, or has another name there, gives no route.
- `GateCoverage`: gate to area. An HOA-owned gate may only cover areas its HOA owns. An outer gate usually covers whole villages, so new phases are included automatically.
- `GuardAssignment`: Security user to gate, managed by the gate's owner.

A pass is **valid at a gate** when the lot's area, or any area above it, is in the gate's coverage. The check walks at most two levels (phase, village), so it is a cheap lookup. When the gate doesn't cover the lot, the server finds the gates of the same kind that do and returns "Wrong gate, use the South Gate".

The visitor link starts at the village gate that covers the lot (or the main gate place on the map if several do). The guard's map after a check-in starts at the gate where the guard is on duty. It shows only that gate, the lot and the route, like the visitor's map, because an estate's guard has no HOA map. It loads on its own after the check-in is saved, so it can't undo or delay it.

### 3. Estate Admin role

`add-auth`'s accounts belong to exactly one HOA. Estate Admins belong to one estate instead, through an `EstateMembership` with the same invite, removal, lockout and session rules as HOA Admins (12-hour idle sign-out). The HOA-scoped data layer gains an estate scope that can only read estate-owned gates, their guard assignments, and visits with a gate event at those gates. Guards hired by the estate are Security accounts attached to the estate the same way.

An Estate Admin can also erase the details of someone the estate removed, with `add-auth`'s erasure (Mark, December 29, 2026). A former guard can ask for this, and nobody else sees the estate's people.

### 4. Passes

`Pass`: `hoa_id`, `lot_id`, `created_by`, visitor name, type, note, people count, plate number, `starts_at`, `ends_at`, `multi_day` flag, status (`waiting_approval`, `active`, `rejected`, `not_approved`, `cancelled`, `ended`), approval fields, a `code_seed`, and a hash of each code.

- **Codes:** each pass gets 128 bits of randomness. The QR encodes a URL with that token; the 8-character backup code is derived from a separate random value using an alphabet without look-alike characters. The codes themselves are never stored: a pass keeps a random seed and keyed hashes, and the server works the codes out from the seed and a secret that is not in the database. So the member can open a pass again and share it, a database leak doesn't expose working codes, and changing the secret ends the codes of open passes. Codes contain no names or lot numbers.
- **Status changes** are done by a small state machine on the server. A scheduled job ends passes, expires unapproved ones as `not_approved`, and closes forgotten visits.
- **Active limit:** counted per lot creator as passes in `waiting_approval` or `active` with `ends_at` in the future. `LotPassLimit` lets an admin raise it for one lot.
- **Changed times:** an approved pass whose times a member changes goes back to `waiting_approval` (Mark, December 29, 2026). The approval was for the times it had. An admin's change keeps it approved, and so does another number of people or note.
- **Approval settings:** `HoaPassSettings` lists types that need approval; Construction is always included.
- **Removed members:** `add-auth`'s removal step cancels that member's passes with no check-in, in the same transaction. A sign-in lockout does not (Mark, December 29, 2026): it lasts 15 minutes and a stranger can cause it, so it would let anyone cancel a resident's passes. The audit trail has the removal itself and no entry for each pass, because the removal is the one thing the admin did.

### 5. Visits, gate events and ID checks

- `Visit`: one per pass per day (one for a single-entry pass), with status `in`, `out` or `closed_no_checkout`.
- `GateEvent`: pass, visit (empty for a refusal, which is no visit), gate, the gate's name at that moment (an HOA can't read a gate of its estate, and a gate can be renamed), guard, `kind` (`check_in`, `check_out`, `refused`), the reason of a refusal with a note for "other", and time. A unique index on (visit, gate, kind = check_in) makes check-in happen once per gate, one like it does the same for check-out, and a retry with the same request key returns the first result.
- **Two gates at once:** check-in locks the pass row, because the first one still has to make the visit; the second check-in at another village gate finds a check-in already there and returns "Already checked in at North Gate". Outer and village check-ins don't conflict.
- **Check-out:** the visit is `out` at the first gate that checks the visitor out, and an outer gate after the village one adds its own check-out to the same visit. A visitor who is in can be checked out as long as the pass has not ended, also when it was cancelled or waits for approval again. A scan says where and when they came in when they can be checked out at that gate. "Already used" stays on the screen, because the one who holds the code can be someone new.
- **Forgotten check-out:** an hourly job closes the visits whose pass ended. Pages show such a visit as closed from the moment the pass ends.
- `IdCheck`: gate event, ID type. The count must equal `Pass.people` before the server accepts a check-in. There are no columns for ID numbers or images.
- **Which pass:** the guard's phone sends the scanned code again with the check-in, and the server checks the whole pass again. A wrong code here counts toward the guessing limit too.
- **The name on the ID:** a pass has one visitor name, so the guard confirms the name for the first person only. That tick is not saved.

- `LogbookEntry`: a visit that an admin copied from the paper logbook. It has the lot, the gate and its name at that moment, visitor name, when they came in, when they left if the logbook says so, and who entered it. It is a table of its own because there is no pass, guard or ID check behind it, so it always shows as "from logbook". The 7 days count from the day the visitor came in. An HOA Admin picks from their HOA's own gates and any of its lots, and an Estate Admin from the estate's gates and the lots each one covers. A lot in that list is a name only, with nothing about who lives there.

### 6. The gate app

A page in the same web app, made for phones, used by Security after choosing an on-duty gate. The free library `qr` reads the camera's picture on the phone (Mark, December 29, 2026), and there is a text box for the backup code. A QR code that is no visitor's link is "Pass not found", and what it holds is not sent (Decision 8). Every scan is a server call; the result screen shows only the fields in the spec. If the call fails for lack of connection, the page shows "No connection, call the resident" and nothing else. The page uses no offline storage for passes.

- **Which passes a scan finds:** at an HOA's gate those of that HOA, and at an estate's gate those of every HOA in the estate. Any other pass is "Pass not found", so a guard learns nothing about the visitors of an HOA they don't work for.
- **Which answer comes first** when several fit: cancelled, expired or not approved, then wrong gate, not yet valid, already used, checked in elsewhere, valid. A visitor isn't sent to another gate with a pass that is no good there either.

**Why:** Mark chose calling the resident over an offline pass list, which also means no visitor data sits on gate phones.

### 7. The visitor link

The QR URL opens a public page that shows the pass from its token. It implements `add-map`'s `MapVisitorAccess`: a valid token returns the HOA, the lot, the names of the gates that cover it (Decision 2) and `expires_at` = the pass end. This change switches the visitor view on. Expired, cancelled or unknown tokens all get the same "this pass has ended" page. The link of a pass that still waits for approval says so, and shows no QR code, backup code or map until an admin approves it. The page and the map share `add-map`'s rate limit (30 requests a minute per token and per IP address). QR images are generated in the browser with the free library `qr` (Mark, December 29, 2026), which also reads them at the gate.

### 8. Guessing protection

The server counts "Pass not found" results per guard in a 5-minute window, at whichever gate they are on duty (Mark, December 29, 2026). The 11th pauses scanning for that guard for 5 minutes, also for good passes, and the gate's admins get one in-app and one email alert. It counts by guard and not by sign-in, so signing out and in again or changing gates does not start afresh; a guard signed in on two phones is paused on both. Codes are 128 bits, so guessing a QR is not realistic; the limit mainly protects the shorter backup codes.

A QR code that is no visitor's link counts too. The app sends only that it read one, not what it holds.

### 9. Notifications

A `Notification` table for in-app messages, plus `add-auth`'s email service. Notifications are written in the same transaction as the event and emailed by a background job with retries, so a slow or failed email never delays a check-in.

A notification holds what happened and the ids of people, not their names, because a person's details can be erased later. The first try to email it starts right after the transaction, the hourly job tries again whatever failed, and it gives up after 3 days.

### 10. Gate log queries

One query layer applies the rules in the spec:

| Caller | Visits returned |
| --- | --- |
| HOA Admin | Visits to lots their HOA owns, with every gate event, outer gates included. |
| Estate Admin | Visits with a gate event at one of their estate's gates, with only those gate events. |
| Security | Today's gate events at their on-duty gate. |
| Member | Visits for passes on their own lot. |
| Product Owner | Any, through `add-auth`'s audited support access. |

At a shared estate gate, an HOA Admin still only sees visits to their own lots.

### 11. Retention jobs

An hourly job erases visitor name, note and plate number 90 days after `ends_at` (the visit then shows "Visitor"), with the note of a refusal and the reason of a rejection, which can say who the visitor was (Mark, December 29, 2026, for the reason). It deletes passes, visits, gate events and ID checks 1 year after `ends_at`, with the notifications about them. A logbook entry has no pass, so both limits count from when the visitor came in. Audit entries keep their own retention from `add-auth` and never contain visitor names.

### 12. Time

All times are stored in UTC and shown and validated in the HOA's time zone (Philippine time by default). "One entry per day" uses midnight in that time zone.

### 13. Audit trail

Approvals, rejections, admin cancellations, approval-setting and limit changes, logbook entries, refusals, area links, gate and coverage changes and guard assignments are written to the owning HOA's audit trail, or a new estate audit trail for estate gates, with who and when. A refusal's entry has the reason but not the guard's note, which can say something about the visitor.

## How each "What can go wrong" item is handled

| Item | How |
| --- | --- |
| Guard's phone offline | Decision 6: "No connection, call the resident"; logbook entries later. Accepted risk. |
| Server fails during check-in | Decision 5: one transaction, request key, unique index. |
| Email down | Decision 9: in-app first, email retried in the background. |
| Map fails to load | Decision 7 and the gate app show pass details without the map. |
| QR won't scan | Decision 4: backup code. |
| Bad input | Spec limits, checked on the server. |
| Screenshot reuse | Decision 5: one check-in per gate per visit. |
| More people than the pass | Decision 5: ID check count must equal people. |
| Guessing codes | Decisions 4 and 8. |
| Stolen account, selling passes | Decision 4: active limit; admin cancel and audit. Accepted risk. |
| Guard checks in a friend | Check-in needs a valid pass and ID checks under the guard's account. Accepted risk for physical wave-throughs. |
| Guard looking up residents | Decision 6: scan response has "Village, Lot" only. |
| Admin misuse | Decision 13: audit. Accepted risk. |
| Cross-lot, cross-HOA and cross-estate access | Decisions 3 and 10: scoped queries; "not found" otherwise. |
| Guard at an unassigned gate | Decision 2: `GuardAssignment` checked on every scan. |
| Visitor link shows more | Decision 7: the page only gets the pass and the three map items. |
| Visitor data in logs | Logging filters drop pass fields; a test checks it. |
| Retention | Decision 11. |
| Forwarded link | Accepted risk; it ends with the pass. |
| No estate, one or several gates, outer then village | Decisions 1 and 2. |
| Two gates at once | Decision 5. |
| Early, late, unapproved, forgotten check-out | Decision 4: state machine and scheduled job. |
| Removed member | Decision 4. |
| Lot changes area | Validity is computed from the lot's current area at scan time. |
| Time zones | Decision 12. |
| A party | Decision 4: per-lot limit. |

## Risks / Trade-offs

- **No offline mode.** Gate work depends on the connection; the fallback is today's process. Revisit if outages are common.
- **Estate Admin adds a second kind of tenant** beside HOAs. Kept small: estates own only gates, guards and gate events.
- **Phone-camera scanning** varies by phone and light; the backup code covers it.
- **Repeated ID checks at outer and village gates** slow visitors slightly, but each gate has its own guard who must see the IDs.

## Migration Plan

New tables, plus `Lot.area_id` and the Estate Admin role on `add-auth`'s data. Existing HOAs get one village area each, and their lots are assigned to it. Gate pass ships behind a per-HOA switch, and switching it on also switches on `add-map`'s visitor view for that HOA. Rolling back means switching it off; data stays until retention removes it.

## Open Questions

- Which tech stack the team picks (affects the scanner and QR libraries).
- Whether to add standing approvals for regular contractors, and recurring passes for household staff.
- Whether SMS notifications are worth their cost later.
