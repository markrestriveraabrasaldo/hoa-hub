# Spec Delta: app/sign-in-details

## Purpose

Lets people see which account they are using and how they sign in.

## ADDED Requirements

### Requirement: Who is signed in is in the frame of an admin
The app SHALL show Product Owners, HOA Admins and Estate Admins their own name and email in the menu, and their initials in the top bar on a phone. Both SHALL open their account page.

#### Scenario: On a phone
- **WHEN** an HOA Admin opens the app on a phone
- **THEN** their initials are at the top, and pressing them opens their account

#### Scenario: On a wide screen
- **WHEN** an HOA Admin opens the app on a computer
- **THEN** their name and email are in the side menu, and there are no initials at the top

#### Scenario: The details did not load
- **WHEN** the person's details could not load
- **THEN** the menu still leads to the account page, which says what is wrong

#### Scenario: A resident
- **WHEN** a resident opens the app
- **THEN** they have an Account tab and no initials at the top

### Requirement: How someone signs in
The account page SHALL say, for every role, whether Google and a password are set up for the account. The backend SHALL answer only about the caller's own account.

#### Scenario: Only a password so far
- **WHEN** someone who never used Google opens their account
- **THEN** the password is on, and Google says that it works with their email

#### Scenario: Only Google
- **WHEN** someone who has no password opens their account
- **THEN** Google is on, and the password says that it can be added

#### Scenario: Nothing secret in the answer
- **WHEN** the app asks for the account
- **THEN** the answer has no password hash and no id of the person at Google

### Requirement: Changing the password from the account page
The account page SHALL let someone change their password with their current one, and SHALL email a link to set a first password to someone who has none.

#### Scenario: The password is changed
- **WHEN** someone gives their current password and a valid new one
- **THEN** the page says that it is changed and that their other phones and computers are signed out

#### Scenario: The current password is wrong
- **WHEN** someone gives a wrong current password
- **THEN** the form says so at that field and nothing changes

#### Scenario: A first password
- **WHEN** someone who only uses Google asks to add a password
- **THEN** a link is emailed to them, and the page says to check their email
