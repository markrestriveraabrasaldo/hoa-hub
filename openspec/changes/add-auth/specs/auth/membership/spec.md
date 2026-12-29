# Spec Delta: auth/membership

## Purpose

Decides which HOA, lot and role every hoa-hub account has, how people join and leave an HOA, and keeps each HOA's residents and data invisible to every other HOA.

## ADDED Requirements

### Requirement: One HOA per account
Every account except a Product Owner SHALL belong to exactly one HOA. An email address SHALL have at most one account.

#### Scenario: Account tied to its HOA
- **WHEN** an account is created through an HOA's join link or invite
- **THEN** it belongs to that HOA only

#### Scenario: Same email tries to join a second HOA
- **WHEN** someone whose email already has an account in HOA A signs up through HOA B's join link
- **THEN** no second account is created
- **AND** they are told this email already has an account, without naming HOA A: by email to that address, because the page gives everyone the same answer, or on the page itself when Google has just verified the email

### Requirement: Data isolation between HOAs
The system SHALL show and change only data from the user's own HOA. Users of one HOA SHALL NOT see, search for, approve, invite or remove anyone in another HOA, even by guessing IDs or addresses.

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

### Requirement: Product Owners set up HOAs
Only a Product Owner SHALL create an HOA and invite its first HOA Admin. Product Owner accounts SHALL NOT be creatable through any sign-up or invite page.

#### Scenario: Product Owner creates an HOA
- **WHEN** a Product Owner creates "Greenfield Homes" and invites an admin by email
- **THEN** the HOA exists with its own join link and the invite email is sent

#### Scenario: No village yet
- **WHEN** a Product Owner opens the page to create an HOA and every village and phase belongs to one, or there are none
- **THEN** the page says that a village has to be created first and links to where that is done

#### Scenario: List of HOAs
- **WHEN** a Product Owner opens the list of HOAs
- **THEN** they are in the order of their names, with "HOA 2" before "HOA 10"

#### Scenario: Non-Product Owner tries to create an HOA
- **WHEN** an HOA Admin or member tries to create an HOA
- **THEN** the action is refused

#### Scenario: Sign-up cannot grant Product Owner
- **WHEN** someone signs up or accepts an invite with extra fields asking for the Product Owner or HOA Admin role
- **THEN** the extra fields are ignored and the account gets only the role the invite or join link allows

### Requirement: Deleting an unused HOA
The system SHALL let a Product Owner delete an HOA that nobody has ever joined and that has no lots or map, after asking first. Its areas SHALL be free for another HOA, and its invites and join link SHALL stop working. An HOA that anyone has joined, or that has a lot or a map, SHALL NOT be deleted. Audit entries about it SHALL stay, and the deletion itself SHALL be recorded.

#### Scenario: HOA made by mistake
- **WHEN** a Product Owner deletes an HOA whose first admin has not accepted the invite
- **THEN** the HOA is gone, its village can be linked to another HOA, and the invite and join links no longer work

#### Scenario: Someone has joined
- **WHEN** a Product Owner tries to delete an HOA that has or had an admin, a guard or a resident
- **THEN** it is refused with the reason, and nothing changes

#### Scenario: HOA Admin tries to delete an HOA
- **WHEN** an HOA Admin tries to delete an HOA
- **THEN** the action is refused

### Requirement: Invitations for HOA Admins and Security
The system SHALL let an HOA Admin invite HOA Admins and Security guards to their own HOA by email. An invite link SHALL work once and expire after 7 days.

#### Scenario: Admin invites a guard
- **WHEN** an HOA Admin invites a guard by email and the guard accepts within 7 days
- **THEN** the guard's account belongs to that HOA with the Security role

#### Scenario: Expired or used invite
- **WHEN** an invite link is opened after 7 days or after it was already used
- **THEN** it is rejected and the admin must send a new invite

#### Scenario: Member tries to invite
- **WHEN** an HOA Member or Security user tries to send an invite
- **THEN** the action is refused

#### Scenario: Invite email fails
- **WHEN** the invite email cannot be sent
- **THEN** the admin is told it failed and can resend it

### Requirement: Lot list
The system SHALL let HOA Admins keep their HOA's list of lots. Residents SHALL choose a lot from this list when signing up.

#### Scenario: Resident picks a lot
- **WHEN** a resident signing up searches for "12" in Greenfield Homes
- **THEN** they see Greenfield Homes' matching lots only

#### Scenario: HOA has no lots yet
- **WHEN** a resident opens the join link of an HOA with no lots
- **THEN** they are told the HOA hasn't set up lots yet and cannot finish signing up

#### Scenario: Lot from another HOA
- **WHEN** a sign-up request names a lot that belongs to a different HOA
- **THEN** the sign-up is rejected

### Requirement: Member sign-up through a join link
Each HOA SHALL have a join link. A resident SHALL sign up through it with full name, email, password or Google, lot, owner or tenant, and an optional phone number. The new account SHALL be pending until approved.

#### Scenario: Resident signs up
- **WHEN** a resident completes the form on Greenfield Homes' join link and verifies their email
- **THEN** a pending request appears for Greenfield Homes' admins

#### Scenario: Invalid sign-up details
- **WHEN** the name is empty, the name is over 100 characters, the email is badly formatted or the phone number is not a valid number
- **THEN** the sign-up is rejected with a message for each problem

#### Scenario: Double submit
- **WHEN** the sign-up form is submitted twice quickly
- **THEN** only one account and one pending request exist

#### Scenario: Unknown or replaced join link
- **WHEN** someone opens a join link that does not exist or has been replaced
- **THEN** they are told the link is not valid and no account is created

#### Scenario: Too many sign-ups
- **WHEN** more than 10 sign-ups come from the same network address within an hour
- **THEN** further sign-ups from it are refused for a while

### Requirement: Admin approval of members
A pending member SHALL NOT see any HOA or household data. Only an HOA Admin of the same HOA SHALL approve or reject the request.

#### Scenario: Pending member signs in
- **WHEN** a pending member signs in
- **THEN** they see only a "waiting for your HOA to approve you" page

#### Scenario: Admin approves
- **WHEN** an HOA Admin approves a pending member
- **THEN** the member gets access to their HOA and lot, gets an email, and the approval is recorded in the audit trail

#### Scenario: Admin rejects
- **WHEN** an HOA Admin rejects a pending member
- **THEN** the member gets no access and is told their request was not approved

#### Scenario: Rejected person asks again
- **WHEN** someone whose request was rejected signs up again with the same email
- **THEN** no second account is created, their email must be verified again unless they use Google, and a new pending request appears for the admins

#### Scenario: Lot already has members
- **WHEN** an HOA Admin opens a request for a lot that already has approved members
- **THEN** they see how many members that lot already has before deciding

#### Scenario: Two admins decide at once
- **WHEN** two HOA Admins act on the same request at the same moment
- **THEN** only the first decision is applied and the second admin sees it was already handled

#### Scenario: Member tries to approve
- **WHEN** an HOA Member or Security user sends an approve action
- **THEN** the action is refused

#### Scenario: Request left waiting
- **WHEN** a request has been pending for 3 days
- **THEN** the HOA's admins get a reminder email
- **AND WHEN** it has been pending for 30 days
- **THEN** it expires and the person must sign up again

### Requirement: Several members per lot
The system SHALL allow several approved accounts on one lot, each marked as owner or tenant by the HOA Admin.

#### Scenario: Second household member
- **WHEN** a spouse signs up for a lot that already has an approved owner and is approved
- **THEN** both accounts belong to that lot

#### Scenario: Member cannot change their own owner or tenant status
- **WHEN** a member tries to change themselves from tenant to owner
- **THEN** the change is refused; only an HOA Admin can change it

### Requirement: Removing someone from an HOA
An HOA Admin SHALL be able to remove any member, guard or admin of their own HOA. Removal SHALL end all the person's sessions at once and lock the account, keeping its history. An HOA SHALL always keep at least one HOA Admin.

#### Scenario: Resident moves out
- **WHEN** an HOA Admin removes a tenant who moved out
- **THEN** the tenant's sessions end immediately, they can no longer sign in, and the removal is recorded in the audit trail
- **AND** past records still show them by name

#### Scenario: Removing the last admin
- **WHEN** someone tries to remove or demote the only HOA Admin of an HOA
- **THEN** the action is refused with a message that a Product Owner must appoint another admin first

#### Scenario: Removed user's open page
- **WHEN** a removed user who still had a page open clicks anything
- **THEN** the request is refused and they are sent to the sign-in page

#### Scenario: Removed resident comes back
- **WHEN** someone an HOA removed signs up again through that HOA's join link with the same email
- **THEN** no second account is created, their email must be verified again unless they use Google, and a new pending request appears for the admins, marked "removed before"
- **AND** they see nothing until an HOA Admin approves them, and history keeps their name and the removal

#### Scenario: Removed guard or admin comes back
- **WHEN** an HOA Admin invites someone their HOA removed and the person accepts
- **THEN** they get their account back with a new password and the role of the invite

#### Scenario: Removed person tries another HOA
- **WHEN** someone removed from HOA A signs up through HOA B's join link with the same email
- **THEN** nothing changes, as for any email that already has an account

#### Scenario: Member tries to remove someone
- **WHEN** an HOA Member tries to remove another account
- **THEN** the action is refused

### Requirement: Erasing personal details on request
The system SHALL let a Product Owner or HOA Admin erase a removed person's name, email and phone, leaving the account shown as "former resident" in history.

#### Scenario: Erase a former resident
- **WHEN** an HOA Admin erases the details of a removed member
- **THEN** their name, email and phone are gone and history shows "former resident of Lot 12"

#### Scenario: Erasing an active account
- **WHEN** an HOA Admin tries to erase the details of an account that is not removed
- **THEN** the action is refused until the account is removed

#### Scenario: Erasing someone who came back
- **WHEN** an HOA Admin tries to erase the details of a removed person who is in the HOA again or has a request waiting for an admin
- **THEN** the action is refused

### Requirement: Who can see personal details
A member's personal details SHALL be visible only to that member and their HOA's admins. Product Owners SHALL see them only through a support view that is recorded in the audit trail. Security SHALL see only name and lot. Members SHALL NOT see other members' details.

#### Scenario: Member views their own profile
- **WHEN** a member opens their profile
- **THEN** they see their own name, email, phone, lot and owner or tenant status

#### Scenario: Member tries to view a neighbour
- **WHEN** a member requests another member's profile, including by changing the ID in the address
- **THEN** the system responds as if it does not exist

#### Scenario: Security sees limited details
- **WHEN** a Security user looks up a member
- **THEN** they see only the member's name and lot

#### Scenario: Product Owner support access is recorded
- **WHEN** a Product Owner opens a member's details for support
- **THEN** the access is recorded in that HOA's audit trail

#### Scenario: Product Owner looks for who runs an HOA
- **WHEN** a Product Owner opens an HOA's support view from "See who they are"
- **THEN** its HOA Admins are listed first, and the access is recorded in that HOA's audit trail

### Requirement: Account audit trail
The system SHALL record approvals, rejections, removals, role changes, owner or tenant changes, invites, lockouts, password resets, erasures and Product Owner support access, with who did it and when. HOA Admins SHALL see only their own HOA's trail.

#### Scenario: Admin reviews the trail
- **WHEN** an HOA Admin opens the audit trail
- **THEN** they see their HOA's account events, newest first, with who did each and when

#### Scenario: Admin cannot see another HOA's trail
- **WHEN** an HOA Admin of HOA A requests HOA B's audit trail
- **THEN** the request is refused

#### Scenario: Trail cannot be edited
- **WHEN** anyone, including an HOA Admin, tries to change or delete an audit entry
- **THEN** the action is refused
