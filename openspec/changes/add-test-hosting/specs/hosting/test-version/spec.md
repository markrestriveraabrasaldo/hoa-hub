# Spec Delta: hosting/test-version

## Purpose

Lets the team try the app online, on real phones, from one server and with made-up data.

## ADDED Requirements

### Requirement: One address for the app
The hosted app SHALL serve the PWA and the backend from one address. A page address SHALL open the PWA, and an address under `/api` SHALL always be answered by the backend. Other sites SHALL NOT be able to show the app in a frame.

#### Scenario: Opening a page directly
- **WHEN** a person opens a page's address, such as the sign-in page
- **THEN** the PWA opens on that page

#### Scenario: Unknown API address
- **WHEN** something asks for an address under `/api` that does not exist
- **THEN** the backend answers "not found", not with a page

#### Scenario: Missing file
- **WHEN** a browser asks for a file of the PWA that no longer exists
- **THEN** the answer is "not found", not a page

#### Scenario: The PWA was not built
- **WHEN** the app starts with a folder that holds no built PWA
- **THEN** it refuses to start and says why

### Requirement: New version
The PWA SHALL say when a newer version of itself is ready and let the person switch to it at once. It SHALL NOT switch by itself, because what someone is typing would be lost.

#### Scenario: New version while the app is open
- **WHEN** a newer version goes online and a person comes back to a tab with the older one, or refreshes it
- **THEN** the app says that a new version is ready, with "Update" and "Later"

#### Scenario: Update
- **WHEN** the person presses "Update"
- **THEN** the page loads again with the new version, without closing any tab

#### Scenario: Later
- **WHEN** the person presses "Later"
- **THEN** nothing changes, and the app says it again the next time it is opened

### Requirement: First Product Owner
The setup step SHALL add the Product Owner named in the host's settings only while there is no Product Owner. The account SHALL have no password until its owner sets one through an emailed link. An account that already uses the email SHALL NOT be given the role.

#### Scenario: First start
- **WHEN** the setup runs on a database with no Product Owner
- **THEN** the named person can set a password with "Forgot password" and sign in as a Product Owner

#### Scenario: Later starts
- **WHEN** the setup runs again, with the same or another name
- **THEN** no account is added or changed

#### Scenario: Email already in use
- **WHEN** an account that is not a Product Owner already uses the named email
- **THEN** that account stays as it is and gets no new power
