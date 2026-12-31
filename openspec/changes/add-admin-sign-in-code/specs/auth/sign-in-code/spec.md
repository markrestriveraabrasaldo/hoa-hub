# Spec Delta: auth/sign-in-code

## Purpose

Makes a stolen password not enough to get in as an admin, without locking out an admin who lost their phone.

## ADDED Requirements

### Requirement: Admins need a sign-in code
The backend SHALL refuse every request of an HOA Admin, an Estate Admin or a Product Owner whose session has not passed the sign-in code, other than setting it up, typing it, asking who is signed in and signing out. This SHALL hold after a password and after Google.

#### Scenario: No code yet
- **WHEN** an admin without a sign-in code signs in
- **THEN** the app opens nothing but the steps to set one up

#### Scenario: Signing in with Google
- **WHEN** an admin signs in with Google
- **THEN** the app asks for the code, as after a password

#### Scenario: A resident or a guard
- **WHEN** a resident or a guard signs in
- **THEN** they are never asked for a code

### Requirement: Setting it up
The app SHALL show a QR code and a key that can be copied, and SHALL turn the sign-in code on only after a right code from the authenticator app. It SHALL then show 8 backup codes, once.

#### Scenario: A right code
- **WHEN** the admin types the code that their authenticator app shows
- **THEN** they see their backup codes, and then the page that they asked for

#### Scenario: A wrong code
- **WHEN** the code is wrong
- **THEN** the app says so, and nothing is turned on

#### Scenario: The page loads again
- **WHEN** the page loads again before a code was typed
- **THEN** it shows the same key to that session, and another key to any other session

#### Scenario: The person is told
- **WHEN** a sign-in code is set up
- **THEN** the person gets an email and the audit trail has an entry

### Requirement: Typing the code
The backend SHALL accept a code of the authenticator app or an unused backup code, each once. Five wrong codes in a row SHALL lock the codes of that account for 15 minutes.

#### Scenario: The same code again
- **WHEN** a code that was already used is typed again
- **THEN** it is refused

#### Scenario: Without the phone
- **WHEN** the admin types one of their backup codes
- **THEN** they are in, and one backup code fewer is left

#### Scenario: Too many wrong codes
- **WHEN** five wrong codes were typed in a row
- **THEN** a right one is refused too for 15 minutes, and the person gets an email

### Requirement: A remembered browser
The app SHALL offer not to ask again in this browser for 30 days. A password reset, a new phone and turning the code off SHALL end that everywhere.

#### Scenario: The next sign-in in the same browser
- **WHEN** an admin who ticked it signs in again within 30 days
- **THEN** they are not asked for a code

#### Scenario: Another browser
- **WHEN** the same admin signs in in another browser
- **THEN** they are asked for a code

#### Scenario: After a password reset
- **WHEN** the admin resets their password
- **THEN** every browser asks for a code again

### Requirement: Changing it
The account page SHALL say how many backup codes are left, and SHALL let an admin make new ones or move to a new phone. Both SHALL need a code first.

#### Scenario: New backup codes
- **WHEN** an admin makes new backup codes
- **THEN** the old ones no longer work

#### Scenario: A new phone
- **WHEN** an admin starts to move to a new phone
- **THEN** the old phone's codes work until a code of the new phone was typed

### Requirement: Help for an admin who lost everything
A Product Owner SHALL be able to turn off the sign-in code of another admin, by email address. That SHALL sign the admin out everywhere, email them and add an entry to the audit trail.

#### Scenario: Turned off
- **WHEN** a Product Owner turns off an admin's code
- **THEN** the admin sets up a new one at their next sign-in

#### Scenario: Their own
- **WHEN** a Product Owner gives their own email
- **THEN** it is refused

#### Scenario: Anyone else
- **WHEN** an HOA Admin or an Estate Admin tries it
- **THEN** it is refused

### Requirement: When an admin leaves
Removing an admin SHALL NOT turn off their sign-in code. Erasing their details SHALL delete it, with their other ways to sign in.

#### Scenario: Removed and back again
- **WHEN** a removed admin becomes an admin again
- **THEN** the app asks for the code they had, and not to set up a new one

#### Scenario: Erased
- **WHEN** an HOA Admin erases the details of a removed admin
- **THEN** nothing of the sign-in code is left
