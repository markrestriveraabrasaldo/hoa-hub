# Spec Delta: auth/membership

## ADDED Requirements

### Requirement: Places of an account
An email address SHALL have at most one account. An account of a guard SHALL belong to exactly one HOA. An account of a resident or an HOA Admin SHALL belong to the HOAs that approved it or whose invite it accepted (`auth/second-hoa`).

#### Scenario: New account
- **WHEN** an account is created through an HOA's join link or invite
- **THEN** it belongs to that HOA only

#### Scenario: Signing up again with the same email
- **WHEN** someone who is not signed in, and whose email already has an account in HOA A, signs up through HOA B's join link
- **THEN** no second account is created and no request is made
- **AND** they are told to sign in first and open the link again, without naming HOA A: by email to that address, because the page gives everyone the same answer, or on the page itself when Google has just verified the email

## MODIFIED Requirements

### Requirement: Data isolation between HOAs
The system SHALL show and change only data from the HOA a user has open, and only while they are an active member of it. Nobody SHALL see, search for, approve, invite or remove anyone in an HOA through another HOA, even by guessing IDs or addresses.

#### Scenario: Admin sees their own HOA
- **WHEN** an HOA Admin of HOA A opens the members page
- **THEN** they see only HOA A's members and requests

#### Scenario: Admin guesses another HOA's member ID
- **WHEN** an HOA Admin of HOA A requests the page or action for a member of HOA B by changing the ID in the address or request
- **THEN** the system responds as if the member does not exist
- **AND** nothing about HOA B's member is shown or changed

#### Scenario: Admin tries to approve another HOA's request
- **WHEN** an HOA Admin of HOA A sends an approve action for a pending request in HOA B
- **THEN** the action is refused and the request stays pending

### Requirement: Removing someone from an HOA
An HOA Admin SHALL be able to remove any member, guard or admin of their own HOA. Removal SHALL end their place in that HOA at once, keeping its history. When it was their last active place, it SHALL also end all their sessions, lock the account and end the requests to join that still wait. An HOA SHALL always keep at least one HOA Admin.

#### Scenario: Resident moves out
- **WHEN** an HOA Admin removes a tenant who moved out and has no other HOA
- **THEN** the tenant's sessions end immediately, they can no longer sign in, and the removal is recorded in the audit trail
- **AND** past records still show them by name

#### Scenario: Removing the last admin
- **WHEN** someone tries to remove or demote the only HOA Admin of an HOA
- **THEN** the action is refused with a message that a Product Owner must appoint another admin first

#### Scenario: Removed user's open page
- **WHEN** a removed user with no other HOA, who still had a page open, clicks anything
- **THEN** the request is refused and they are sent to the sign-in page

#### Scenario: Removed resident comes back
- **WHEN** someone an HOA removed, who has no other HOA, signs up again through that HOA's join link with the same email
- **THEN** no second account is created, their email must be verified again unless they use Google, and a new pending request appears for the admins, marked "removed before"
- **AND** they see nothing until an HOA Admin approves them, and history keeps their name and the removal

#### Scenario: Removed guard or admin comes back
- **WHEN** an HOA Admin invites someone their HOA removed, who has no other HOA, and the person accepts
- **THEN** they get their account back with a new password and the role of the invite

#### Scenario: Removed resident with another HOA comes back
- **WHEN** someone removed from HOA A, who is still active in HOA B, signs in and asks to join HOA A again through its join link
- **THEN** a new pending request appears for the admins of HOA A, marked "removed before", and history there keeps their name and the removal
- **AND** they keep their password, see nothing of HOA A until an admin there approves them, and the admins of HOA B see neither the request nor the mark

#### Scenario: Removed admin with another HOA comes back
- **WHEN** an HOA Admin of HOA A invites as HOA Admin someone their HOA removed, who is still active in HOA B, and the person signs in and accepts
- **THEN** they have the role of the invite in HOA A, with the password they have, and nothing changes or shows in HOA B

#### Scenario: Erased in this HOA and back again
- **WHEN** someone whose details HOA A erased, and who is still in HOA B, is approved in HOA A again
- **THEN** HOA A sees the details of the new place, and its records from before still show "former resident"

#### Scenario: Removed person tries another HOA
- **WHEN** someone removed from HOA A, who has no other HOA, signs up through HOA B's join link with the same email
- **THEN** nothing changes, as for any email that already has an account

#### Scenario: Member tries to remove someone
- **WHEN** an HOA Member tries to remove another account
- **THEN** the action is refused

#### Scenario: Last place removed while a request waits
- **WHEN** a person is removed from their last active HOA while their request to join another one waits
- **THEN** that request ends, the admins there no longer see it, and nobody can approve it

### Requirement: Erasing personal details on request
The system SHALL let a Product Owner or HOA Admin erase a removed person's name, email and phone, leaving them shown as "former resident" in the history of that HOA. The details in another HOA that the person is still in SHALL stay.

#### Scenario: Erase a former resident
- **WHEN** an HOA Admin erases the details of a removed member
- **THEN** their name, email and phone are gone and history shows "former resident of Lot 12"

#### Scenario: Erasing an active account
- **WHEN** an HOA Admin tries to erase the details of someone who is not removed from their HOA
- **THEN** the action is refused until the person is removed from that HOA

#### Scenario: Erasing someone who came back
- **WHEN** an HOA Admin tries to erase the details of a removed person who is in the HOA again or has a request waiting for an admin there
- **THEN** the action is refused

## REMOVED Requirements

### Requirement: One HOA per account
**Reason**: A resident or an HOA Admin can now belong to several HOAs with one account.
**Migration**: "Places of an account" above and `auth/second-hoa` take its place. Every account of today keeps the one HOA it has.
