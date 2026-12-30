# Spec Delta: app/gate

## Purpose

What a guard sees and presses at the gate.

## ADDED Requirements

### Requirement: Pressing a gate goes on duty
A guard SHALL go on duty by pressing their gate. The gate where they are on duty SHALL be marked.

#### Scenario: Going on duty
- **WHEN** a guard presses a gate
- **THEN** they are on duty there and the scanner opens

#### Scenario: Another gate
- **WHEN** a guard presses "Change gate" at the scanner
- **THEN** the gates show, with the one where they are now marked

#### Scenario: Not theirs any more
- **WHEN** an admin took the guard off that gate in the meantime
- **THEN** the page says so and shows the gates they still have

### Requirement: The answer on a band
The answer to a scan SHALL be one or two words on a band, green when the visitor can come in and red when not, with one line that says more. Who the pass is for and where they go SHALL be under it.

#### Scenario: A valid pass
- **WHEN** a guard scans a valid pass for three people
- **THEN** the band says "Valid" and until when, and under it is the visitor's name with "+ 2"

#### Scenario: Another reason
- **WHEN** a pass can't be used here
- **THEN** the band says why and what to do, and there is no check-in

### Requirement: An ID for each person
Each person on the pass SHALL be a row that opens the types of ID. The check-in button SHALL say what is still missing.

#### Scenario: Still missing
- **WHEN** two of three IDs were picked
- **THEN** the button says that 1 ID is left, and pressing it does nothing

#### Scenario: The name
- **WHEN** every ID was picked and the name was not matched
- **THEN** the button says to match the name

#### Scenario: Refusing and going back
- **WHEN** a guard starts to refuse and goes back
- **THEN** the IDs that were picked are still there

### Requirement: The day of a guard
Today SHALL show how many came in and went out at this gate, and the visitors who are still inside first.

#### Scenario: Several visitors
- **WHEN** some are inside, some left and one was sent away
- **THEN** they stand in groups, those inside on top
