# Spec Delta: gate-pass/gate-check

## Purpose

What happens at the gate: a guard scans a pass, learns whether it is valid at this gate, checks an ID for every person, checks the visitor in or refuses entry, and checks them out, with a fallback when there is no connection and a gate log for the right people.

## ADDED Requirements

### Requirement: Scan a pass
The system SHALL let an on-duty guard scan a pass's QR code, or type its backup code, and SHALL answer with one result for this gate: Valid, Not yet valid, Expired, Cancelled, Not approved, Already used, Already checked in at another gate, Wrong gate, or Pass not found. Except for Pass not found, the guard SHALL see the visitor name, type, note, people, plate, "Village, Lot" and valid time, and SHALL NOT see member names, phones, emails or dues.

#### Scenario: Valid pass
- **WHEN** a guard at the South Gate scans a valid pass for a lot in phase 6, which the South Gate covers
- **THEN** they see "Valid", "Ana Cruz, Guest, 3 people, Westwood Phase 6, Lot 14, 2 PM to 8 PM"

#### Scenario: Backup code
- **WHEN** the QR won't scan and the guard types the 8-character backup code
- **THEN** they get the same result as scanning

#### Scenario: Wrong gate
- **WHEN** a guard at the North Gate scans a pass for a lot in phase 6
- **THEN** they see "Wrong gate, use the South Gate" and no check-in button

#### Scenario: Outside the time window
- **WHEN** a pass is scanned before its start or after its end
- **THEN** the guard sees "Not yet valid" or "Expired" and no check-in button

#### Scenario: Cancelled or not approved
- **WHEN** a cancelled pass, or a Construction pass waiting for or refused approval, is scanned
- **THEN** the guard sees "Cancelled" or "Not approved" and no check-in button

#### Scenario: Unknown code
- **WHEN** a guard scans a QR or types a code that matches no pass
- **THEN** they see "Pass not found" and no visitor details

#### Scenario: Guard sees no resident details
- **WHEN** a guard scans any pass
- **THEN** no member name, phone number, email or dues status is in the screen or its data

#### Scenario: Guard not on duty
- **WHEN** a Security user who hasn't chosen an on-duty gate, or a member, tries to scan
- **THEN** it is refused

### Requirement: Guessing protection
The system SHALL pause scanning for a guard for 5 minutes after they get more than 10 "Pass not found" results within 5 minutes, on any phone and at any gate, and alert the gate's admin.

#### Scenario: Too many wrong codes
- **WHEN** a guard gets an 11th "Pass not found" within 5 minutes
- **THEN** scanning pauses for that guard for 5 minutes, also after signing in again and the gate's admin is alerted

### Requirement: ID check for every person
Before check-in the guard SHALL record one ID check for each person on the pass, choosing the ID type (driver's license, national ID, passport, company ID or other). Check-in SHALL only be possible when the number of ID checks equals the number of people on the pass. The system SHALL record the ID types, the count and the guard, and SHALL NOT store ID numbers or photos.

#### Scenario: All IDs checked
- **WHEN** a pass is for 3 people and the guard records 3 ID checks
- **THEN** the Check in button becomes available

#### Scenario: Fewer IDs than people
- **WHEN** the guard has recorded 2 ID checks on a 3-person pass
- **THEN** Check in is not available

#### Scenario: More people arrive than the pass allows
- **WHEN** 4 people arrive on a 3-person pass
- **THEN** the guard can record at most 3 ID checks and the app suggests asking the member to raise the count

#### Scenario: No ID number stored
- **WHEN** a guard records an ID check
- **THEN** the form has no field for an ID number or photo, and the saved record has only the type

### Requirement: Check in
The system SHALL let the guard check in a valid pass at their gate once ID checks are complete. Check-in SHALL be all or nothing and repeating it SHALL NOT create a second check-in. A single-entry pass SHALL check in once per gate on the way in. A multi-day pass SHALL check in once per day per gate. If two gates of the same kind check in the same pass at once, only the first SHALL count. After check-in, the app SHALL open the map's "show this lot" view with a route from this gate.

#### Scenario: Visitor checks in
- **WHEN** the guard taps Check in after 3 ID checks
- **THEN** the visit is recorded with gate, time and guard, the member is notified, and the map opens at the lot with a route from this gate

#### Scenario: Outer gate then village gate
- **WHEN** a visitor checks in at the East Outer Gate and then at Westwood's South Gate
- **THEN** both check-ins are recorded on the same visit

#### Scenario: Screenshot reused
- **WHEN** a single-entry pass that already checked in at the South Gate is scanned there again
- **THEN** the guard sees "Already used" and no check-in button

#### Scenario: Two gates at once
- **WHEN** the North and South Gates check in the same pass at the same moment
- **THEN** only the first counts and the other guard sees "Already checked in at North Gate"

#### Scenario: Server fails during check-in
- **WHEN** saving the check-in fails
- **THEN** the guard sees "Not saved, try again", nothing is half-saved, and retrying creates one check-in

#### Scenario: Map fails to load
- **WHEN** the map can't load after check-in
- **THEN** the check-in still stands and the guard sees the lot number

### Requirement: Refuse entry
The system SHALL let the guard refuse entry with a reason (name doesn't match ID, no ID, too many people, visitor refused ID check, other with a note). The refusal SHALL be recorded and the member notified. A refused pass MAY be scanned again later.

#### Scenario: Name doesn't match
- **WHEN** the name on the visitor's ID doesn't match the pass and the guard taps Refuse entry with "name doesn't match ID"
- **THEN** the refusal is recorded and the member is notified

#### Scenario: Scan again after the member fixes it
- **WHEN** the member raises a refused pass from 3 to 4 people and the guard scans again
- **THEN** the guard sees "Valid" with 4 people and the earlier refusal stays in the log

### Requirement: Check out
The system SHALL let a guard at any gate covering the lot check out a visitor who is checked in. A visit still open when its pass ends SHALL be closed automatically and marked "no check-out recorded".

#### Scenario: Visitor leaves
- **WHEN** the guard scans the pass on the way out and taps Check out
- **THEN** the check-out time and gate are recorded and the member is notified

#### Scenario: Forgotten check-out
- **WHEN** a pass ends with its visit still open
- **THEN** the visit is closed and marked "no check-out recorded"

#### Scenario: Checking out a visitor never checked in
- **WHEN** a guard scans a pass with no check-in on the way out
- **THEN** Check out is not available

### Requirement: No connection
When the guard's phone can't reach hoa-hub, the system SHALL show "No connection, call the resident" and SHALL NOT show any pass as valid. The guard's phone SHALL NOT store passes or visitor details.

#### Scenario: Gate offline
- **WHEN** the guard scans while the phone has no connection
- **THEN** they see "No connection, call the resident" and no pass result

#### Scenario: Nothing stored on the phone
- **WHEN** the gate app has been used for a day
- **THEN** the phone's storage holds no pass codes or visitor details

### Requirement: Logbook entries
The system SHALL let an HOA Admin enter a visit from the paper logbook for a lot in their HOA, with visitor name, lot, gate, date and times, up to 7 days after the visit. Logbook entries SHALL be marked "from logbook" and written to the audit trail. An Estate Admin SHALL be able to do the same for their estate's gates.

#### Scenario: Admin enters an outage visit
- **WHEN** an HOA Admin enters yesterday's logbook visit for Lot 14 at the South Gate
- **THEN** it appears in the gate log marked "from logbook" and in the audit trail

#### Scenario: Too old
- **WHEN** an admin enters a logbook visit from 8 days ago
- **THEN** it is refused

#### Scenario: Member enters a logbook visit
- **WHEN** a member or guard tries to enter a logbook visit
- **THEN** it is refused

### Requirement: Gate log visibility
The system SHALL show the gate log by role: HOA Admins see visits to their own HOA's lots at every gate, outer gates included. Estate Admins see visits at their estate's gates only. Guards see today's visits at their on-duty gate. Members see visits for their own lot only. Nobody SHALL see visits to another HOA's lots through a shared gate unless they are that gate's Estate Admin or guard.

#### Scenario: HOA Admin sees the whole trip
- **WHEN** Westwood's admin opens the gate log
- **THEN** they see visits to Westwood lots with check-ins at the outer gate and the village gate

#### Scenario: HOA Admin at a shared gate
- **WHEN** WC-3A's admin opens the log of a gate WC-3A shares with WC-3B
- **THEN** they see only visits to WC-3A lots

#### Scenario: Estate Admin and village gates
- **WHEN** an Estate Admin requests the log of Westwood's South Gate
- **THEN** it is refused as not found

#### Scenario: Guard and yesterday's log
- **WHEN** a guard requests visits from yesterday or at another gate
- **THEN** it is refused
