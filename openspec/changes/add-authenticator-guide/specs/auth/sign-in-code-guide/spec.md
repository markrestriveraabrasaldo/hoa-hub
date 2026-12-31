# Spec Delta: auth/sign-in-code-guide

## Purpose

Tells an admin what to do in their authenticator app, whether they scan the QR code or use the key.

## ADDED Requirements

### Requirement: A guide for both ways
The setup SHALL offer two ways, "Scan the QR code" and "Use the key", each with numbered steps that name what to press in the authenticator app. It SHALL show only the steps of the way that is picked. On a screen narrower than 760px "Use the key" SHALL be picked at first, and "Scan the QR code" on a wider one.

#### Scenario: On a phone
- **WHEN** an admin opens the setup on a phone
- **THEN** the steps for the key are shown, with the key and "Copy key", and no QR code

#### Scenario: On a computer
- **WHEN** an admin opens the setup on a computer
- **THEN** the steps for the QR code are shown, with the QR code

#### Scenario: The other way
- **WHEN** the admin picks the other way
- **THEN** its steps take the place of the first, and "I added it" stays

#### Scenario: From the note
- **WHEN** the admin presses "Use the key" in the note under the QR code
- **THEN** the steps for the key are shown

#### Scenario: Back from the code
- **WHEN** the admin goes back from the step where the code is typed
- **THEN** the way that they picked is still picked

### Requirement: What to look for
The step where the code is typed during the setup SHALL show an example of how the account looks in an authenticator app, under the name that the QR code gives it, and SHALL say that it is an example.

#### Scenario: The name from the QR code
- **WHEN** the QR code gives the account the name "app.example.com"
- **THEN** the steps for the QR code and the example both say "app.example.com"

#### Scenario: Signing in later
- **WHEN** an admin types their code at a later sign-in
- **THEN** no example is shown
