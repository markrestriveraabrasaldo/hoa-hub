# Tasks: add-gate-pass

Before any of these start, `add-auth` must be approved and its foundation built, `add-map`'s "show this lot" view and visitor view must exist, and the team must have picked the tech stack. Every task that changes behaviour includes its tests, including the negative scenarios from the specs.

## 1. Areas, gates and roles

- [x] 1.1 Create `Estate`, `Area`, `HoaArea`, `Gate`, `GateCoverage` and `GuardAssignment`, and add `Lot.area_id` (design Decisions 1 and 2); verify tests that an area has at most one owning HOA, an HOA gate can't cover another HOA's area, a lot in a phased village needs a phase, and the migration gives existing HOAs one village with their lots in it
- [x] 1.1a Let a Product Owner delete an estate, village or phase that is not used (Mark, December 30, 2026); verify tests for each, for one in use being refused, and for the audit entries
- [x] 1.2 Build Product Owner screens to create estates, villages and phases and link HOAs to areas; verify tests that HOA Admins and Estate Admins are refused and every change is audited
- [x] 1.3 Add the Estate Admin role with invites, removal, lockout and sessions, and the estate data scope (Decision 3); verify tests that an Estate Admin can't see any HOA's members, lot list, dues, map, village gates or other estates
- [x] 1.3a Let an Estate Admin erase the name, email and phone of a guard or admin their estate removed; verify tests for someone not removed, someone of an HOA or another estate, and the audit trail showing "Former guard"
- [x] 1.4 Build gate management and guard assignment for HOA Admins and Estate Admins, and the on-duty gate choice for guards; verify tests for a guard refused at an unassigned gate, a removed assignment refusing the next scan, and audit entries
- [x] 1.5 Implement the "valid at this gate" check and "wrong gate" answer (Decision 2); verify tests for phase gates, a whole-village gate, an outer gate, a village with no estate, and the right gate named for a wrong-gate scan
- [x] 1.6 Add fake seed data: an estate with two outer gates, a one-HOA village with two phase gates, a village with three HOAs sharing a gate, and a village with no estate; verify the seed has no real names, addresses or plate numbers

## 2. Passes

- [x] 2.1 Create `Pass`, `HoaPassSettings` and `LotPassLimit`, random codes stored as hashes, and the backup code alphabet (Decision 4); verify tests that codes carry no names or lot numbers and a leaked hash doesn't scan
- [x] 2.2 Build pass creation for members and admins with all input limits; verify tests for each bad-input scenario, another lot refused, and pending, removed or locked accounts refused
- [x] 2.3 Implement approval: always for Construction, optional for other types, approve, reject and "Not approved" expiry; verify tests that members, guards and other HOAs' admins can't approve and Construction approval can't be switched off
- [x] 2.4 Implement change, cancel, the active limit and per-lot limit (Decision 4); verify tests for the 21st pass refused, a slot freed on cancel, times locked after check-in, and another lot's cancel refused
- [x] 2.5 Cancel a removed member's future passes in `add-auth`'s removal step; verify a test that their links end and visits already inside are unaffected
- [x] 2.6 Build the visitor link page with QR, backup code, details and the limited map, as the real `MapVisitorAccess` (Decision 7); verify tests that ended, cancelled and made-up links show "this pass has ended", no member names or phones are in the page data, the right gate starts the route, and the rate limit applies
- [x] 2.7 Build member pass history; verify a test that another lot's history is "not found"
- [x] 2.8 Confirm dues never affect passes; verify a test that an overdue lot can create and use a pass and no dues data is in any pass response

## 3. At the gate

- [x] 3.1 Build the gate app page with the camera scanner and backup code box (Decision 6); verify UI tests on a small phone screen and that members and off-duty Security can't scan
- [x] 3.2 Implement the scan result for every status with the guard's fields only; verify tests for each status and that no member name, phone, email or dues is in the response
- [x] 3.3 Implement guessing protection (Decision 8); verify tests that the 11th "not found" in 5 minutes pauses the guard and alerts the gate's admin
- [x] 3.4 Implement ID checks per person and check-in with the request key and unique index (Decision 5); verify tests for fewer IDs than people, more people than allowed, no ID number field, a retry creating one check-in, a failed save leaving nothing half-saved, screenshot reuse, and two village gates at once
- [x] 3.5 Open `add-map`'s "show this lot" view from the scanning gate after check-in; verify tests that the route starts at the scanning gate and a map failure leaves the check-in and lot number shown
- [x] 3.6 Implement refuse entry and scanning again after a fix; verify tests that the refusal is logged, the member is notified, and a later scan shows the updated pass
- [x] 3.7 Implement check-out and the closing job for forgotten check-outs; verify tests for check-out without check-in refused and a visit closed as "no check-out recorded"
- [x] 3.8 Implement the no-connection screen; verify tests that an offline scan shows "No connection, call the resident" and that the page stores no pass codes or visitor details on the device
- [x] 3.9 Build logbook entry for HOA Admins and Estate Admins; verify tests for the 7-day limit, members and guards refused, and the "from logbook" mark and audit entry

## 4. Logs, notifications and privacy

- [x] 4.1 Build the gate log by role (Decision 10); verify tests that an HOA Admin sees the full trip for their lots, sees only their own lots at a shared gate, an Estate Admin is refused village gate logs, and a guard is refused yesterday's or another gate's visits
- [x] 4.2 Implement notifications in-app and by email with background retries (Decision 9); verify tests for each event, an email failure not delaying check-in, and no other lot notified
- [x] 4.3 Implement the retention jobs (Decision 11); verify tests that visitor details are erased at 90 days and records deleted at 1 year
- [x] 4.4 Write every listed action to the HOA or estate audit trail (Decision 13); verify tests for each entry and that entries can't be edited
- [x] 4.5 Check logs for visitor data; verify a test that logs contain no visitor names, plate numbers or pass codes

## 5. Quality

- [x] 5.1 Run an end-to-end check on the seed: a member creates a Guest pass and a Construction pass, an admin approves the Construction pass, a visitor opens the link and sees the map to the right gate, checks in at the outer gate and the village gate with ID checks for each person, is refused once at the wrong gate, checks out, the member gets every notification, the admin sees the full trip, and every attempt to see another lot, HOA or estate fails; verify the full test suite and lint pass and report the real output

## Workflow follow-up

- After the proposal PR is approved, create one beads epic `add-gate-pass` and one bead per task above, with dependencies on the `add-auth` foundation beads and the `add-map` viewing beads.
- Build with `/openspec-apply-change add-gate-pass` in Implementation PRs reviewed by a teammate.
- After the code is merged, archive with `/openspec-archive-change add-gate-pass`.
