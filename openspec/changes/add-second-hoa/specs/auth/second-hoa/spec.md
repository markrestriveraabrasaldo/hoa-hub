# Spec Delta: auth/second-hoa

## Purpose

Lets one account belong to several HOAs, shows one at a time, and keeps each hidden from the others.

## ADDED Requirements

### Requirement: Several HOAs for one account
A resident or an HOA Admin SHALL be able to belong to up to 5 HOAs with one account, with one role in each. A guard, an Estate Admin and a Product Owner SHALL NOT have a second place.

#### Scenario: Resident in one and admin in another
- **WHEN** a resident of Greenfield Village accepts an invite as HOA Admin of Riverside Homes
- **THEN** one account has both places, and signs in with the password it had

#### Scenario: Sixth HOA
- **WHEN** someone with 5 places, counting requests that wait, asks to join another
- **THEN** it is refused, with the reason

#### Scenario: Guard asks to join
- **WHEN** a signed-in guard or Estate Admin opens the join link of an HOA and asks to join
- **THEN** the server refuses it, and their place stays as it is

#### Scenario: Account invited as a guard
- **WHEN** an admin invites as a guard an email whose account has a place in another HOA, and the person opens the invite
- **THEN** the page tells only them that a guard needs an email of their own, no place is made, and their place stays as it is

#### Scenario: Guard or Estate Admin accepts an invite as HOA Admin
- **WHEN** the invited email belongs to a guard or an Estate Admin, who signs in and accepts
- **THEN** the server refuses it, no place is made, and their place stays as it is

#### Scenario: Product Owner and a place in an HOA
- **WHEN** a Product Owner asks to join through a join link, or accepts an invite as HOA Admin
- **THEN** the server refuses it, no place is made, and they stay a Product Owner

### Requirement: Joining a second HOA
A signed-in person with an active place SHALL be able to ask to join another HOA through its join link, and SHALL see nothing of it until an admin there approves.

#### Scenario: Asking
- **WHEN** a signed-in resident opens the join link of a second HOA, picks a lot and sends
- **THEN** a request waits for the admins there, no new password is asked, and the list of HOAs says "Waiting for approval"

#### Scenario: Told what the admins will see
- **WHEN** the person is about to send the request
- **THEN** the page says that the admins of this HOA will see their name, email and mobile

#### Scenario: Not signed in
- **WHEN** someone who is not signed in signs up through a join link with an email that has an account
- **THEN** the page gives the same answer as for any email, nothing changes, and the email to that address says to sign in first and open the link again

#### Scenario: Many sign-ups with the same email
- **WHEN** someone who is not signed in signs up again and again with an email that has an account
- **THEN** the page gives the same answer every time, and the email to that address goes out at most once a minute

#### Scenario: Already there
- **WHEN** a person opens the join link of an HOA they are in
- **THEN** the page says so and offers to open that HOA

#### Scenario: Sent twice
- **WHEN** the same request arrives twice at the same moment
- **THEN** one request is saved

#### Scenario: Connection drops while asking
- **WHEN** the connection drops after the person pressed send, and they send again
- **THEN** the page says that it did not get an answer, and there is one request at the end, whether or not the first one arrived

#### Scenario: Lot of another HOA or an old join link
- **WHEN** the request names a lot of another HOA, or the join link has been replaced
- **THEN** it is refused and nothing is saved

#### Scenario: Approved
- **WHEN** an admin of the second HOA approves the request
- **THEN** the person's list shows that HOA as one they can open, also when the email about it does not arrive

#### Scenario: Rejected
- **WHEN** the admins of the second HOA reject the request
- **THEN** it leaves the person's list, and their first HOA is as it was

#### Scenario: Request runs out
- **WHEN** a request for a second HOA is not answered in time and expires
- **THEN** it leaves the person's list, their first HOA is as it was, and they can ask again

#### Scenario: Too many requests
- **WHEN** requests to join pass the limit on sign-ups from one network address
- **THEN** further ones are refused for a while, as sign-ups are

#### Scenario: No active place yet
- **WHEN** someone whose only request still waits asks to join another HOA
- **THEN** it is refused, with the reason

### Requirement: Becoming an admin with an existing account
An invite for an HOA Admin SHALL be accepted by the account with the invited email after signing in.

#### Scenario: Invite to an existing account
- **WHEN** the invited person opens the link and signs in
- **THEN** they are an admin of that HOA, and have to set up a sign-in code if they have none

#### Scenario: Another person opens the invite
- **WHEN** someone signed in with another email opens the invite
- **THEN** they cannot accept it

#### Scenario: Inviting tells nothing
- **WHEN** an admin invites, as HOA Admin or as a guard, an email that has an account in another HOA
- **THEN** the invite is sent, and the answer and the list of invites are the same as for an email without an account

#### Scenario: Already in the same HOA
- **WHEN** an admin invites an email that is in their own HOA already
- **THEN** it is refused with the reason, which tells the admin nothing that their member list does not

### Requirement: Changing between HOAs
The app SHALL show one HOA at a time. A person with several SHALL be able to change, and SHALL find the one they used last when they sign in.

#### Scenario: Change
- **WHEN** a person chooses their other HOA in the list
- **THEN** the app opens its first page with its own tabs, and nothing of the first HOA is on the screen

#### Scenario: Different features
- **WHEN** a feature is on in the first HOA and off in the second, and the person changes to the second
- **THEN** its tab and pages are not there and the server refuses its routes, and they are back after changing to the first

#### Scenario: Map changes that wait on the device
- **WHEN** an admin of two HOAs has map changes of the first waiting on the device, and changes to the second
- **THEN** none of them shows or is sent in the second, and they are still there after changing back

#### Scenario: One HOA only
- **WHEN** a person has one HOA
- **THEN** the app looks as before, with nothing to press at its name

#### Scenario: Next sign-in
- **WHEN** a person signs in again
- **THEN** the HOA they used last is open

#### Scenario: HOA they are not in
- **WHEN** a request asks to open an HOA the person is not an active member of, or that does not exist
- **THEN** the server gives the same refusal for both, and the open HOA stays

#### Scenario: HOA that waits for approval
- **WHEN** a person tries to open an HOA where their request waits
- **THEN** it does not open

#### Scenario: No connection
- **WHEN** the connection drops while changing
- **THEN** the app says so and still shows the HOA it had

#### Scenario: Form that is filled in
- **WHEN** a person changes HOA with something typed in a form
- **THEN** the app asks first

### Requirement: Keeping the HOAs apart
What a person sees and may do SHALL come from the HOA that is open only. An action SHALL never be saved in another HOA than the one its page shows.

#### Scenario: Data of the other HOA
- **WHEN** Greenfield Village is open and the person asks for a bill, pass, receipt, post or member of Riverside Homes by its number
- **THEN** the server answers as if it does not exist

#### Scenario: Admin in one and resident in the other
- **WHEN** an admin of Riverside Homes has Greenfield Village open, where they are a resident
- **THEN** every route of admins refuses them there

#### Scenario: Two tabs
- **WHEN** a person changes HOA in one tab and presses a button in a tab that still shows the other one
- **THEN** the server refuses it, nothing is saved, and the tab shows what is open now

#### Scenario: Change without saying which HOA
- **WHEN** a request of a person with two active places would change something and does not say which HOA its page shows
- **THEN** the server refuses it and nothing is saved in either HOA

#### Scenario: Joining a third HOA
- **WHEN** a person with two HOAs, one of them open, asks to join a third, or accepts an invite to it
- **THEN** it is saved for the HOA of the join link or the invite, and neither of the two is changed

#### Scenario: Signing out from an old tab
- **WHEN** a person changes HOA in one tab and signs out in a tab that still shows the other one
- **THEN** they are signed out

### Requirement: Protection of admins
Someone who is an admin in any HOA SHALL need the sign-in code and SHALL be signed out after 12 hours without use, whichever HOA is open.

#### Scenario: Resident HOA was used last
- **WHEN** a person who is an admin in one HOA and a resident in another signs in, and used the second one last
- **THEN** they are asked for the code before anything opens

#### Scenario: Idle while the resident HOA is open
- **WHEN** an admin of Riverside Homes has Greenfield Village open, where they are a resident, and does nothing for more than 12 hours
- **THEN** their next request asks them to sign in again

#### Scenario: Resident in two HOAs
- **WHEN** a person who is a resident in two HOAs and an admin in none comes back after 10 days
- **THEN** they are still signed in, and no code is asked

#### Scenario: Not an admin any more
- **WHEN** a person stops being an admin anywhere
- **THEN** the rules for residents count from their next sign-in

#### Scenario: Becomes an admin while signed in
- **WHEN** a resident with a session of 30 days accepts an invite as HOA Admin
- **THEN** from the next request on, on every device, the code is asked and the limit of 12 hours counts

### Requirement: Privacy between HOAs
No admin and no Product Owner SHALL be shown that a person belongs to another HOA.

#### Scenario: Admin looks at a member
- **WHEN** an admin opens a member, a request or the audit trail of their HOA
- **THEN** nothing there says that the person is in another HOA

#### Scenario: Numbers an admin sees
- **WHEN** an HOA has one member who is also in another HOA and one who is not, and its admin looks at any count, such as members, requests or people who have seen a post
- **THEN** each of the two counts once, and no number includes or hints at anything of the other HOA

#### Scenario: Product Owner looks at both HOAs
- **WHEN** a Product Owner opens the support view of each HOA the person is in
- **THEN** neither says that the person is also in the other one

#### Scenario: Password changed
- **WHEN** a person in two HOAs changes their password
- **THEN** the trail of each HOA has its own entry, and neither names the other

#### Scenario: Account locked
- **WHEN** the account of a person in two HOAs is locked after wrong passwords
- **THEN** the trail of each HOA has its own entry, and neither names the other

#### Scenario: Member asks for the places of someone else
- **WHEN** anyone asks the server for the HOAs of another person
- **THEN** there is no such answer

### Requirement: Leaving one of two HOAs
Removing or erasing a person in one HOA SHALL NOT change anything in their other one.

#### Scenario: Removed from one
- **WHEN** an admin of Greenfield Village removes a person who is also in Riverside Homes
- **THEN** the person loses Greenfield Village at once, stays signed in, and goes on in Riverside Homes

#### Scenario: Same answer to the admin
- **WHEN** an admin removes one person who is in another HOA and one who is not
- **THEN** the two answers, the member list and the entries in the audit trail are alike, and nothing tells the two apart

#### Scenario: Removed from the one that is open
- **WHEN** the person presses anything after that
- **THEN** the app says they are no longer in Greenfield Village, and opens Riverside Homes

#### Scenario: Removed from the last one
- **WHEN** a person is removed from the only HOA they are left in
- **THEN** their sessions end, no phone of theirs gets notifications any more, and they cannot sign in, as before this change

#### Scenario: Erased in one
- **WHEN** an admin erases the details of a removed person who is still in another HOA
- **THEN** that HOA shows "Former resident" with no email or phone, the other HOA still has their details, and the admin gets the same answer as always

### Requirement: News of several HOAs
Emails and notifications SHALL come from every HOA a person is in, with its name, and SHALL open in that HOA.

#### Scenario: Notification of the other HOA
- **WHEN** Greenfield Village is open and the person taps a notification of Riverside Homes
- **THEN** the app changes to Riverside Homes and opens that page

#### Scenario: Link with an HOA they are not in
- **WHEN** a link names an HOA the person is not in
- **THEN** the app stays in the open HOA

#### Scenario: Link from before this change
- **WHEN** a person in two HOAs opens a link of an old email, which names no HOA
- **THEN** it opens in the HOA they used last, and the app says so when the page is not there

#### Scenario: Choices
- **WHEN** a person turns Payments and bills off in one HOA
- **THEN** the other HOA still sends theirs

#### Scenario: One phone for both HOAs
- **WHEN** a person in two HOAs turns notifications on for a phone, and something happens in each
- **THEN** the phone gets both, each with the name of its HOA, and a phone of someone in only one of them gets only that one

#### Scenario: Signing out
- **WHEN** a person in two HOAs signs out on a phone
- **THEN** that phone gets no notifications of either HOA any more

#### Scenario: New things in the other HOA
- **WHEN** something new is in the bell of the HOA that is not open
- **THEN** the list of HOAs shows how many, and the bell counts only the open one
