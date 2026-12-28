# Spec Delta: gate-pass/passes

## Purpose

Lets members create a pass for each visitor to their lot, share it as a link with a QR code, and keep it up to date, with admin approval for construction work, limits against misuse, notifications, and visitor details erased after the visit.

## ADDED Requirements

### Requirement: Create a pass
The system SHALL let an active HOA Member create a pass for their own lot, and an HOA Admin for any lot in their HOA, with: visitor name (1 to 100 characters), type (Guest, Delivery, Service or Construction), an optional note (up to 200 characters), the number of people (1 to 20), an optional plate number (up to 10 letters and numbers), and a start and end time. A single-entry pass SHALL last at most 24 hours. A multi-day pass SHALL last at most 7 days.

#### Scenario: Member creates a guest pass
- **WHEN** an active member of Lot 14 creates a Guest pass for "Ana Cruz", 3 people, today 2 PM to 8 PM
- **THEN** the pass is created for Lot 14 and is valid from 2 PM to 8 PM

#### Scenario: Missing visitor name
- **WHEN** a member creates a pass with an empty visitor name
- **THEN** the pass is not created and they are asked for the name

#### Scenario: Invalid times
- **WHEN** a member picks an end time before the start, a start in the past, a single-entry pass longer than 24 hours or a multi-day pass longer than 7 days
- **THEN** the pass is not created and the problem is explained

#### Scenario: Too many people
- **WHEN** a member enters 0 or 21 people
- **THEN** the pass is not created and they are told the number must be 1 to 20

#### Scenario: Member creates a pass for another lot
- **WHEN** a member of Lot 14 sends a request to create a pass for Lot 15
- **THEN** it is refused and no pass is created

#### Scenario: Inactive account
- **WHEN** a pending, removed or locked account tries to create a pass
- **THEN** it is refused

### Requirement: Approval for construction passes
Construction passes SHALL wait for approval by an HOA Admin of the lot's HOA before they are valid. Other types SHALL be valid as soon as they are created, unless the HOA Admin has switched approval on for that type. A pass still waiting when its start time arrives SHALL expire as "Not approved".

#### Scenario: Construction pass waits
- **WHEN** a member creates a Construction pass
- **THEN** it shows "Waiting for approval" and scans as "Not approved"

#### Scenario: Admin approves
- **WHEN** an HOA Admin approves the Construction pass
- **THEN** it becomes valid for its time window and the member is notified

#### Scenario: Admin rejects
- **WHEN** an HOA Admin rejects the Construction pass with a reason
- **THEN** it can't be used, and the member is notified with the reason

#### Scenario: Not approved in time
- **WHEN** a Construction pass is still waiting when its start time arrives
- **THEN** it expires as "Not approved" and the member is notified

#### Scenario: Member approves their own pass
- **WHEN** a member or Security user tries to approve a pass
- **THEN** it is refused

#### Scenario: Admin of another HOA approves
- **WHEN** an HOA Admin of another HOA sends an approve action for the pass
- **THEN** it is refused as not found

### Requirement: Approval settings
The system SHALL let an HOA Admin choose which pass types need approval in their HOA. Construction SHALL always need approval.

#### Scenario: Admin requires approval for Service passes
- **WHEN** an HOA Admin switches approval on for Service passes
- **THEN** new Service passes wait for approval

#### Scenario: Admin tries to switch off Construction approval
- **WHEN** an HOA Admin tries to switch approval off for Construction
- **THEN** it is refused

### Requirement: Pass link
Each pass SHALL have a link the member can share by any app. The link SHALL show the QR code, an 8-character backup code, the visitor name, the valid time and the limited visitor map from `add-map`, pointing to a gate that covers the lot. It SHALL NOT show member names, phone numbers or other lots. The QR and backup code SHALL be random and SHALL NOT contain names or lot numbers. After the pass ends or is cancelled, the link SHALL show only "this pass has ended".

#### Scenario: Visitor opens the link
- **WHEN** a visitor opens a valid pass link for a lot in Westwood phase 6
- **THEN** they see the QR code, backup code, their name, the valid time and a map from the South Gate to the lot

#### Scenario: Link after the pass ends
- **WHEN** a visitor opens the link after the pass ended or was cancelled
- **THEN** they see "this pass has ended" and no QR, map or HOA details

#### Scenario: Made-up link
- **WHEN** someone opens a pass link with a made-up or altered code
- **THEN** they see "this pass has ended" and no details

#### Scenario: Link shows no resident details
- **WHEN** a visitor opens a valid pass link
- **THEN** no member name, phone number, email or other lot is in the page or its data

### Requirement: Change or cancel a pass
The system SHALL let the pass creator, or an HOA Admin of the lot's HOA, change the times, number of people and note, or cancel the pass, until check-in. After check-in only the number of people SHALL be raisable. A cancelled pass SHALL scan as "Cancelled". When a member changes the times of a pass that an HOA Admin approved, it SHALL wait for approval again. A change by an HOA Admin SHALL keep it approved.

#### Scenario: Member changes the times of an approved pass
- **WHEN** a member changes the times of a Construction pass that an HOA Admin approved
- **THEN** it shows "Waiting for approval" again and can't be used until an HOA Admin approves it

#### Scenario: Member raises the number of people
- **WHEN** a guard lets in only 3 of 4 arrivals and the member raises the pass to 4 people
- **THEN** the guard's next scan shows 4 people

#### Scenario: Member cancels
- **WHEN** a member cancels a pass before check-in
- **THEN** it scans as "Cancelled" and the link shows "this pass has ended"

#### Scenario: Member changes times after check-in
- **WHEN** a member tries to change the times of a pass after its visitor checked in
- **THEN** it is refused

#### Scenario: Another member cancels
- **WHEN** a member of Lot 15 tries to cancel a pass for Lot 14
- **THEN** it is refused as not found

### Requirement: Active pass limit
A member SHALL have at most 20 active passes (waiting, valid and not yet ended) at once. A slot SHALL free up when a pass is used up, ends or is cancelled. An HOA Admin SHALL be able to raise the limit for one lot.

#### Scenario: Limit reached
- **WHEN** a member with 20 active passes creates another
- **THEN** it is refused with a message saying how many are active

#### Scenario: Slot freed
- **WHEN** one of those passes is cancelled
- **THEN** the member can create a new pass

#### Scenario: Admin raises the limit for a party
- **WHEN** an HOA Admin raises Lot 14's limit to 60
- **THEN** members of Lot 14 can have up to 60 active passes, and the change is in the audit trail

#### Scenario: Member raises their own limit
- **WHEN** a member tries to change their lot's limit
- **THEN** it is refused

### Requirement: Dues don't affect passes
Dues status SHALL NOT affect creating or using passes, and SHALL NOT be shown with any pass.

#### Scenario: Overdue member creates a pass
- **WHEN** a member whose lot is overdue creates a Guest pass
- **THEN** the pass is created as usual

### Requirement: Removed members' passes
When a member is removed, the system SHALL cancel their passes that have not checked in, and those links SHALL stop working. Visits already in progress SHALL continue until check-out. A lockout after repeated wrong passwords SHALL NOT cancel passes.

#### Scenario: Wrong passwords
- **WHEN** password sign-in to a member's account is blocked after 5 wrong passwords
- **THEN** their passes stay as they were

#### Scenario: Member removed
- **WHEN** an HOA Admin removes a member who has two future passes
- **THEN** both passes scan as "Cancelled" and their links show "this pass has ended"

### Requirement: Member notifications
The system SHALL notify the pass creator in the app and by email when their visitor checks in at any gate, checks out, or is refused entry, and when a pass needing approval is approved, rejected or expires as "Not approved". A failed email SHALL be retried and SHALL NOT delay a check-in.

#### Scenario: Visitor checks in
- **WHEN** the visitor checks in at the outer gate
- **THEN** the member gets "Ana Cruz checked in at East Outer Gate" in the app and by email

#### Scenario: Email service down
- **WHEN** the email service fails during a check-in
- **THEN** check-in completes, the in-app notification shows, and the email is retried

#### Scenario: Notifications go only to the lot
- **WHEN** a visitor to Lot 14 checks in
- **THEN** no member of another lot is notified

### Requirement: Pass history for members
The system SHALL show a member the passes and visits for their own lot only.

#### Scenario: Member views history
- **WHEN** a member opens their pass history
- **THEN** they see their lot's passes with status and check-in and check-out times

#### Scenario: Member requests another lot's history
- **WHEN** a member requests another lot's passes by changing the ID in the request
- **THEN** it is refused as not found

### Requirement: Keeping and erasing visitor details
The system SHALL erase the visitor name, note and plate number 90 days after a pass ends, keeping the visit record (lot, gates, times, guards, ID types checked) shown as "Visitor". Visit records SHALL be deleted 1 year after the pass ends. ID numbers and ID photos SHALL never be stored. Visitor names, plate numbers and pass codes SHALL NOT appear in logs.

#### Scenario: Visitor details erased
- **WHEN** 90 days pass after a pass ended
- **THEN** its visitor name, note and plate number are erased and the visit shows "Visitor for Lot 14"

#### Scenario: Old records deleted
- **WHEN** 1 year passes after a pass ended
- **THEN** its visit record is deleted

#### Scenario: Nothing leaks into logs
- **WHEN** a pass is created, scanned and checked in
- **THEN** application logs contain no visitor name, plate number or pass code
