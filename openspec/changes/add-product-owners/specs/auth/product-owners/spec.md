# Spec Delta: auth/product-owners

## Purpose

Lets Product Owners decide together who else can open every HOA, without anyone working in the database.

## ADDED Requirements

### Requirement: Who the Product Owners are
The app SHALL show a Product Owner the name and email of every Product Owner and who added them, and the invites nobody has accepted yet. Everyone else SHALL be refused.

#### Scenario: Opening the page
- **WHEN** a Product Owner opens Product owners
- **THEN** they see everyone who can open every HOA, and the open invites

#### Scenario: An HOA Admin tries
- **WHEN** an HOA Admin asks for the list, or invites someone as a Product Owner
- **THEN** the action is refused

### Requirement: Inviting a Product Owner
A Product Owner SHALL be able to invite someone by email, with their own sign-in code each time. The link SHALL last 7 days and work once. Whoever accepts SHALL set up a sign-in code before anything else opens.

#### Scenario: A new Product Owner
- **WHEN** the invited person opens the link, types their name and chooses a password
- **THEN** they are a Product Owner, and the app asks them to set up a sign-in code

#### Scenario: A wrong sign-in code
- **WHEN** the code of the Product Owner who invites is wrong or was used before
- **THEN** no invite is made and no email is sent

#### Scenario: The email has an account
- **WHEN** the address belongs to a Product Owner, or to someone in an HOA or estate
- **THEN** the page says so and no invite is made

#### Scenario: An account is made after the invite was sent
- **WHEN** an account with the invited address exists by the time the link is used
- **THEN** the invite is refused and that account gets no new access

#### Scenario: Sending it again
- **WHEN** an open invite is sent again
- **THEN** the older link stops working, and the same address gets at most one email a minute

#### Scenario: The email could not be sent
- **WHEN** the email service does not take the email
- **THEN** the page says so, and the invite stays in the list to be sent again

#### Scenario: Cancelling
- **WHEN** a Product Owner cancels an open invite
- **THEN** its link stops working at once

### Requirement: Removing a Product Owner
A Product Owner SHALL be able to remove another one, after the app asks first and with their own sign-in code. The removed person SHALL be signed out everywhere, and the open invites they sent SHALL stop working. Nobody SHALL be able to remove themselves, so that there is always one.

#### Scenario: Removing someone
- **WHEN** a Product Owner removes another one
- **THEN** that person's next request is refused, and signing in says that their access has ended

#### Scenario: Yourself
- **WHEN** a Product Owner opens their own card
- **THEN** it has no Remove button, and the server refuses the request too

#### Scenario: Two at the same moment
- **WHEN** two Product Owners remove each other at the same moment
- **THEN** one of them stays a Product Owner

#### Scenario: Coming back
- **WHEN** a removed Product Owner accepts a new invite
- **THEN** they are one again, with a new password and a new sign-in code

### Requirement: The history of Product Owners
The system SHALL record who invited, cancelled, joined and removed, and when. Only Product Owners SHALL see it. Nobody SHALL be able to change it.

#### Scenario: After a removal
- **WHEN** a Product Owner was invited, joined and was removed
- **THEN** the history shows the three events, newest first, with who did each

#### Scenario: What is stored
- **WHEN** an event is recorded
- **THEN** it holds ids only, without names, email addresses or codes
