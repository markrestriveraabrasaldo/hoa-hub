# Spec Delta: gate-pass/household-staff

## Purpose

Lets a resident's helper, driver or nanny come in on their work days for months, with one pass that an admin approved.

## ADDED Requirements

### Requirement: Making a pass for household staff
The system SHALL let an active HOA Member make a pass for household staff for their own lot, and an HOA Admin for any lot of their HOA, with a name, 1 to 7 days of the week, a start and end time on the same day, and a length of 1, 3 or 6 months. It SHALL be for one person, start at once, and end on the same day of the last month at the end time, or on that month's last day when it is shorter. It SHALL count toward the limit of active passes.

#### Scenario: Six months
- **WHEN** a member makes one on December 30 for 6 months, Monday to Saturday from 7:00 AM to 6:00 PM
- **THEN** it ends on June 30 at 6:00 PM

#### Scenario: No days
- **WHEN** no day is picked
- **THEN** it can't be sent, and the backend refuses it

#### Scenario: Hours past midnight
- **WHEN** the end time is not after the start time
- **THEN** it is refused with a message at the end time

#### Scenario: Another lot
- **WHEN** a member makes one for a lot that is not theirs
- **THEN** it is refused

#### Scenario: Through the form for visitors
- **WHEN** someone sends the type Household staff as a pass for a visitor
- **THEN** it is refused

### Requirement: Approved once
A pass for household staff SHALL wait for an HOA Admin in every HOA. The admin SHALL see the days, the hours and the last day before deciding. It SHALL stay open for approval until its last day. After approval it SHALL work without another approval.

#### Scenario: Approved after it started
- **WHEN** an admin approves it some days after it was made
- **THEN** it works from then on

#### Scenario: The rules of the HOA
- **WHEN** an admin opens the types that need approval
- **THEN** Household staff is ticked and can't be taken off

### Requirement: At the gate
The system SHALL answer Valid only on a work day, between the hours, on the clock of the HOA. On another day it SHALL answer "Not a work day", and at another time "Outside the hours". The guard SHALL see the days of the week with today marked. The person SHALL come in at most once a day, with an ID check every day.

#### Scenario: A work day
- **WHEN** a guard scans it on a work day between the hours
- **THEN** the answer is Valid, and the guard checks one ID

#### Scenario: Not a work day
- **WHEN** a guard scans it on a day that is not picked
- **THEN** the answer is "Not a work day", and they can't be checked in

#### Scenario: Outside the hours
- **WHEN** a guard scans it before or after the hours
- **THEN** the answer is "Outside the hours", with the hours

#### Scenario: A second time on the same day
- **WHEN** they came in today already
- **THEN** the answer is "Already used", and tomorrow it is Valid again

#### Scenario: Leaving late
- **WHEN** they are inside and it is after the hours
- **THEN** the guard can check them out

### Requirement: Pausing and stopping
The person who made the pass SHALL be able to pause it, turn it on again, and stop it for good, also after the staff came in. An HOA Admin SHALL be able to stop it. While it is paused or stopped nobody SHALL come in with it, and someone inside SHALL be able to leave. Its days, hours and name SHALL NOT be changed. Each of these actions SHALL be in the audit trail.

#### Scenario: Paused
- **WHEN** a guard scans a paused pass
- **THEN** the answer is "Paused"

#### Scenario: Turned on again
- **WHEN** the resident turns it on again
- **THEN** the same QR code works

#### Scenario: Stopped
- **WHEN** the resident confirms "Stop pass"
- **THEN** the answer at the gate is "Cancelled", and it can't be turned on again

#### Scenario: Someone else
- **WHEN** another member of the lot, a guard or an admin tries to pause it
- **THEN** it is refused

#### Scenario: In the audit trail
- **WHEN** the resident pauses the pass, turns it on again or stops it, or an admin stops it
- **THEN** the audit trail says who did it and for which lot, without the name of the staff

#### Scenario: The resident leaves the HOA
- **WHEN** the person who made it is removed from the HOA
- **THEN** the pass stops, also when the staff came in before

### Requirement: Days they came
The page of the pass SHALL list each day they came, the last one first, with when they came in and left. The person who made the pass SHALL get news of each check-in and check-out in the app, and no email.

#### Scenario: The list
- **WHEN** the resident opens "Days they came"
- **THEN** each day has the time in and the time out, "still in", or "not recorded"

#### Scenario: News without an email
- **WHEN** a guard checks them in
- **THEN** it is in the notifications, and no email is sent
