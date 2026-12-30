# Spec Delta: app/estates-page

## Purpose

How a Product Owner finds a village on "Estates and areas", and what is shown when it is open.

## ADDED Requirements

### Requirement: Folders of villages
The page SHALL show each estate as a folder with its villages, and the villages without an estate in one of their own. A village SHALL be one row that says who owns it and how many phases it has, and the only thing to press in it SHALL be the row.

#### Scenario: A village without an HOA
- **WHEN** a Product Owner opens the page and Maple Grove has no HOA
- **THEN** its row says "Needs an HOA"

#### Scenario: Some phases without an HOA
- **WHEN** one of the two phases of a village has an HOA
- **THEN** the row of the village says "1 phase needs an HOA"

#### Scenario: An estate without villages
- **WHEN** an estate has no villages yet
- **THEN** its folder says so and has a way to add one

### Requirement: An open village
Pressing a village SHALL open it with its owner, its phases and everything that can be done with it. A form SHALL take the place of the other actions while it is open. An action that is not possible SHALL NOT be offered.

#### Scenario: Linking an HOA
- **WHEN** a Product Owner opens Maple Grove, which has no HOA, and links Maple HOA to it
- **THEN** the open village and its row both say Maple HOA

#### Scenario: A phase
- **WHEN** a Product Owner presses Phase 3B in an open village
- **THEN** the phase opens in the same place, with a way back to its village

#### Scenario: A village that an HOA owns
- **WHEN** a Product Owner opens a village that an HOA owns
- **THEN** it offers Unlink HOA and not Delete, and its phases can't be pressed

#### Scenario: The open village is deleted
- **WHEN** a Product Owner deletes the open village
- **THEN** it closes and its row is gone

### Requirement: The place of an open village
On a wide screen an open village SHALL be beside the folders. On a phone it SHALL come up from below over the page, and Close, Escape or a press beside it SHALL close it and go back to its row.

#### Scenario: On a wide screen
- **WHEN** a Product Owner presses one village and then another
- **THEN** the second is open beside the folders, and the folders have not moved

#### Scenario: On a phone
- **WHEN** a Product Owner presses beside an open village
- **THEN** it closes and nothing under that press happens
