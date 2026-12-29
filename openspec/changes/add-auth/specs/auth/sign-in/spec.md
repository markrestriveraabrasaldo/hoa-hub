# Spec Delta: auth/sign-in

## Purpose

Lets every hoa-hub user prove who they are, with email and password or with Google, and keeps their sessions safe from guessing, stolen links and stale devices.

## ADDED Requirements

### Requirement: Sign in with email and password
The system SHALL let a user with a verified email sign in with their email and password. Accounts that are pending, locked or removed SHALL NOT reach any HOA data after signing in.

#### Scenario: Correct email and password
- **WHEN** an approved member enters their verified email and correct password
- **THEN** they are signed in and see their HOA's home page

#### Scenario: Wrong password or unknown email
- **WHEN** someone enters a wrong password, or an email that has no account
- **THEN** the system shows the same message, "Wrong email or password", in both cases
- **AND** no session is created

#### Scenario: Email not verified yet
- **WHEN** a user whose email is not verified enters the correct password
- **THEN** they are not signed in
- **AND** they are shown how to resend the verification email

#### Scenario: Removed account
- **WHEN** a user whose account was removed by their HOA Admin enters the correct password
- **THEN** they are not signed in and are told their access has ended

### Requirement: Sign in with Google
The system SHALL let a user sign in with Google when Google has verified their email. Google sign-in SHALL use the same single account per email as password sign-in and SHALL NOT skip the join link or admin approval.

#### Scenario: Existing account signs in with Google
- **WHEN** a user with an existing account signs in with a Google account whose verified email matches
- **THEN** they are signed in to that same account

#### Scenario: Google sign-in without a join link
- **WHEN** someone with no hoa-hub account signs in with Google outside a join link
- **THEN** no account is created
- **AND** they are told to ask their HOA for its join link

#### Scenario: Google is unavailable
- **WHEN** Google sign-in fails or times out
- **THEN** the user sees that Google sign-in is unavailable right now
- **AND** email and password sign-in keeps working

#### Scenario: Google email not verified
- **WHEN** Google reports that the account's email is not verified
- **THEN** the system does not sign the user in or link the account

### Requirement: Email verification
The system SHALL require every account's email to be verified through a single-use link before the account can sign in. Verification emails SHALL be resendable at most once per minute.

#### Scenario: Verify with a valid link
- **WHEN** a user opens their verification link within 24 hours
- **THEN** their email is marked verified

#### Scenario: Used or expired verification link
- **WHEN** a verification link is opened a second time, or after 24 hours
- **THEN** it is rejected and the user can request a new one

#### Scenario: Email service is down
- **WHEN** the verification email cannot be sent during sign-up
- **THEN** the user is told the email could not be sent and to try again in a few minutes
- **AND** the account stays unverified

#### Scenario: Asking for the email again never reveals an account
- **WHEN** someone asks to resend the verification email for any address: unverified, verified or unknown
- **THEN** they get the same answer every time: a link was sent if the email needs verifying, and they can ask again in a minute
- **AND** the answer stays the same when the email could not be sent

#### Scenario: Resending too often
- **WHEN** a user asks to resend within one minute of the last email
- **THEN** no email is sent and they get the same answer as always, which says to wait a minute

### Requirement: Password rules
The system SHALL require passwords of at least 10 characters and SHALL reject passwords on a list of common passwords. Passwords SHALL be stored only as a one-way hash.

#### Scenario: Strong password accepted
- **WHEN** a user sets a 12-character password that is not on the common list
- **THEN** the password is accepted

#### Scenario: Too short
- **WHEN** a user sets a 9-character password
- **THEN** it is rejected with a message saying the minimum is 10 characters

#### Scenario: Common password
- **WHEN** a user sets "password123456"
- **THEN** it is rejected as too common

#### Scenario: Password is never readable
- **WHEN** the stored account record is inspected
- **THEN** it holds no readable form of the password

### Requirement: Lockout after repeated wrong passwords
The system SHALL block password sign-in to an account for 15 minutes after 5 wrong passwords in a row, and SHALL email the account owner when this happens.

#### Scenario: Fifth wrong password
- **WHEN** a wrong password is entered for the fifth time in a row for one account
- **THEN** password sign-in to that account is blocked for 15 minutes
- **AND** the owner receives an email saying someone tried to sign in
- **AND** the lockout is recorded in the HOA's audit trail

#### Scenario: Correct password during lockout
- **WHEN** the correct password is entered while the account is locked out
- **THEN** sign-in is still refused until the 15 minutes have passed

#### Scenario: Lockout does not reveal accounts
- **WHEN** 5 wrong passwords are entered for an email that has no account
- **THEN** the messages shown are the same as for a real account

#### Scenario: Successful sign-in resets the count
- **WHEN** a user enters 3 wrong passwords and then the correct one
- **THEN** they are signed in and the wrong-password count starts again from zero

### Requirement: Password reset
The system SHALL let a user reset a forgotten password through an emailed link that works once and expires after 1 hour. A reset SHALL sign the user out of all other devices.

#### Scenario: Reset with a valid link
- **WHEN** a user opens their reset link within 1 hour and sets a valid new password
- **THEN** the password is changed, their other sessions end, and the reset is recorded in the audit trail

#### Scenario: Reset requested for an unknown email
- **WHEN** someone requests a reset for an email that has no account
- **THEN** they see the same "if this email has an account, we sent a link" message as for a real account

#### Scenario: Reset email did not arrive
- **WHEN** someone who asked for a reset link asks for it again from the same page
- **THEN** an account that got a link less than a minute ago gets no second one, any other account gets a new link and the old one stops working, and the answer is the same in every case

#### Scenario: Expired, used or altered reset link
- **WHEN** a reset link is opened after 1 hour, a second time, or with its token changed
- **THEN** it is rejected and the password does not change
- **AND** the page says so as soon as it opens, with the same answer for an unknown, used, expired or altered link, before anyone types a password

#### Scenario: The tab that asked for the link
- **WHEN** a user sets a new password in the tab their reset link opened, or opens their verification link, while the tab that asked for it is still open in the same browser
- **THEN** that tab says that it is done and that it can be closed, instead of still waiting

#### Scenario: Another user's reset link
- **WHEN** user A tries to use a reset link that was sent to user B
- **THEN** only user B's password can be set through it, and user A's session gains nothing

### Requirement: Session limits
The system SHALL end HOA Member and Security sessions after 30 days and HOA Admin and Product Owner sessions after 12 hours without activity. Changing a password SHALL end the user's other sessions.

#### Scenario: Member stays signed in
- **WHEN** a member returns after 10 days on the same device
- **THEN** they are still signed in

#### Scenario: Admin idle too long
- **WHEN** an HOA Admin has been inactive for more than 12 hours
- **THEN** their next request asks them to sign in again

#### Scenario: Password changed on another device
- **WHEN** a user changes their password on their phone
- **THEN** their session on their laptop ends

### Requirement: No secrets in logs or addresses
The system SHALL NOT write passwords, session tokens, reset or verification tokens, or full email addresses into application logs, and SHALL NOT put passwords or session tokens in page addresses.

#### Scenario: Failed sign-in is logged safely
- **WHEN** a sign-in fails
- **THEN** the log entry contains no password and no full email address

#### Scenario: Session token not in URL
- **WHEN** a user is signed in and navigates the site
- **THEN** no page address contains their session token
