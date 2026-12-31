# Spec Delta

## Purpose

How a Product Owner changes the public pages without a new version of the app.

## ADDED Requirements

### Requirement: Changing the pages

The system SHALL let only a Product Owner change the details of the app (its name, who runs it, the support email, the data protection officer and the address) and every text of the home page, the privacy policy and the terms, in a draft that nobody else sees. It SHALL refuse a field that is too long or that is not part of the pages.

#### Scenario: A Product Owner changes a text

- **WHEN** a Product Owner changes the big line of the home page and saves the draft
- **THEN** the draft holds it, and the public still sees the live version

#### Scenario: How it will look

- **WHEN** a Product Owner opens the draft as a page
- **THEN** they see the page with their changes, and a way back to editing

#### Scenario: Dropping the draft

- **WHEN** a Product Owner drops their changes
- **THEN** the draft is gone and the screen shows what is live

#### Scenario: Someone else

- **WHEN** an HOA Admin, an Estate Admin, a member, a guard or someone who is not signed in asks for the draft, or tries to save it
- **THEN** they are refused

#### Scenario: Too long

- **WHEN** a text is longer than its limit, or the content has a field that the pages do not have
- **THEN** the save is refused and says why

### Requirement: Putting the pages live

The system SHALL show the pages to the public only after a Product Owner puts the draft live, SHALL refuse while a detail is empty, and SHALL keep every version that went live with who put it live and when. The date on the privacy policy and the terms SHALL move only when the policy, the terms or a detail changed.

#### Scenario: The first time

- **WHEN** a Product Owner fills in every detail and puts the draft live
- **THEN** everyone sees the home page, the policy and the terms, dated that day

#### Scenario: A detail is empty

- **WHEN** a Product Owner puts a draft live that has no support email
- **THEN** it is refused, and the screen names what is still empty

#### Scenario: Only the home page changed

- **WHEN** a later version changes a text of the home page only
- **THEN** the policy and the terms keep their date

#### Scenario: Earlier versions

- **WHEN** a Product Owner opens the earlier versions
- **THEN** each one is listed with when it went live, can be read, and can be taken as the draft again

#### Scenario: Someone else

- **WHEN** anyone who is not a Product Owner tries to put the pages live or read an earlier version
- **THEN** they are refused

### Requirement: Telling people about a change

The system SHALL let the Product Owner choose, when putting a later version live, to tell everyone in the app. Each active member and admin then SHALL get one line in their bell that the privacy policy and terms changed. It SHALL tell nobody when the owner leaves that off.

#### Scenario: An important change

- **WHEN** a Product Owner puts a version live and chooses to tell everyone
- **THEN** each active member, HOA Admin and Estate Admin has a new line in the bell that leads to the privacy policy

#### Scenario: A typing mistake

- **WHEN** a Product Owner puts a version live without telling everyone
- **THEN** nobody gets a line

#### Scenario: Each person's own

- **WHEN** a member opens the bell
- **THEN** they see their own line only, and clearing it clears it for nobody else
