# Spec Delta: app/product-owner

## Purpose

How a Product Owner sets up HOAs and helps them.

## ADDED Requirements

### Requirement: HOAs with their estate
The list of HOAs SHALL say for each which estate it is in, and how many HOA Admins it has.

#### Scenario: In an estate
- **WHEN** an HOA looks after a village, or a phase of a village, in an estate
- **THEN** its folder has the name of that estate

#### Scenario: Not in an estate
- **WHEN** none of its areas is in an estate
- **THEN** its folder says "No estate"

### Requirement: Open an HOA beside the list
Pressing an HOA SHALL open it beside the list, or from below on a phone, at its own address.

#### Scenario: Inviting an admin
- **WHEN** a Product Owner opens an HOA and sends an invite from there
- **THEN** the app says where the invite went, and closing it goes back to the list

#### Scenario: An HOA that somebody joined
- **WHEN** an HOA has an admin
- **THEN** there is no way to delete it

### Requirement: Creating an HOA in three steps
Creating an HOA SHALL ask for its name, then its village or phase, then the email of its first admin.

#### Scenario: Created
- **WHEN** a Product Owner fills in the three steps
- **THEN** the new HOA opens and shows the invite that went out

#### Scenario: No village is free
- **WHEN** there is no village or phase to pick
- **THEN** the page says to create a village first, and does not go on

#### Scenario: A problem in an earlier step
- **WHEN** the backend refuses the name
- **THEN** the page goes back to that step, and keeps what was typed

### Requirement: A card before the details
In the support view, opening a person SHALL show who they are. Their email and phone number SHALL load only after one more press, next to the words that say it is recorded.

#### Scenario: Showing the details
- **WHEN** a Product Owner opens a person
- **THEN** nothing is loaded or recorded until they press "Show email and phone"

#### Scenario: Erased
- **WHEN** a Product Owner erases a removed person's details
- **THEN** the list says "Former resident" with the lot, and there is nothing to open
