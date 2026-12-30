# Spec Delta

## Purpose

How residents reach their HOA when the app says to ask it.

## ADDED Requirements

### Requirement: The HOA office

The system SHALL show the phone number, email address, place and office hours of an HOA to its members and guards on their Account page, and to someone whose request to join it is waiting, rejected or expired. It SHALL show nothing about what the HOA has not filled in.

#### Scenario: A resident needs help

- **WHEN** a member opens the HOA office on their Account page
- **THEN** they can call the number, write to the address and copy both, and they see the hours and the place

#### Scenario: Waiting to be approved

- **WHEN** someone whose request is not answered yet opens the app
- **THEN** they can open the office of the HOA they asked to join

#### Scenario: Nothing filled in

- **WHEN** the HOA has not filled in any contact details
- **THEN** the HOA office is not on the page

#### Scenario: Another HOA

- **WHEN** anyone asks for the contact details
- **THEN** they get those of their own HOA only

### Requirement: Changing the contact details

The system SHALL let only an HOA Admin change the contact details of their HOA, SHALL record each change in the audit trail without the details, and SHALL refuse hours that close before they open.

#### Scenario: An HOA Admin fills them in

- **WHEN** an HOA Admin saves a number, an email address, a place and hours
- **THEN** residents see them, and the audit trail says who changed them

#### Scenario: What residents will see

- **WHEN** an HOA Admin types
- **THEN** the page shows what residents will see, before it is saved

#### Scenario: Hours the wrong way round

- **WHEN** an HOA Admin saves hours that end before they start
- **THEN** nothing is saved, and the page says what is wrong beside that day
