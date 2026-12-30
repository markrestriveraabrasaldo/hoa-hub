# Spec Delta: app/dues-page

## Purpose

How an HOA Admin reads and changes the dues.

## ADDED Requirements

### Requirement: Three tabs
The Dues page SHALL have the tabs Balances, Monthly dues and Charge every lot, each with its own address. The address in emails that were sent before SHALL open Balances.

#### Scenario: From the email about a missing amount
- **WHEN** an admin presses the link in the email that says no monthly amount is set
- **THEN** the Monthly dues tab opens

### Requirement: Who still owes
Balances SHALL say of each lot whether it still owes.

#### Scenario: One lot owes
- **WHEN** Lot 14 owes ₱3,300.00 and Lot 15 owes nothing
- **THEN** Lot 14 says "Still owes" and Lot 15 says "Nothing owed"

### Requirement: Read first, change second
Monthly dues SHALL show the settings. The form SHALL open only after Change is pressed.

#### Scenario: Changing the amount
- **WHEN** an admin presses Change, types 1800 and saves
- **THEN** the form closes and the tab shows ₱1,800.00

#### Scenario: Changing nothing
- **WHEN** an admin presses Change, types an amount and then Cancel
- **THEN** nothing is sent and the tab shows the old amount

#### Scenario: Saving fails
- **WHEN** the backend refuses the amount
- **THEN** the form stays open with the reason beside the amount

#### Scenario: Nothing set yet
- **WHEN** an HOA has no monthly amount
- **THEN** the tab says it is not set, and that no monthly bills are made until it is

### Requirement: See a charge before it is made
Charge every lot SHALL show what each lot gets, following what is typed. It SHALL still ask before it charges.

#### Scenario: Typing a charge
- **WHEN** an admin types "Road repair", 3000 and April 30, 2027
- **THEN** the preview shows Road repair, due Apr 30, 2027, and ₱3,000.00

#### Scenario: An amount that is not valid
- **WHEN** an admin types "3,000 pesos" as the amount
- **THEN** the preview shows no amount
