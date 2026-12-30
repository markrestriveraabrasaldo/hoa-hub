# Spec Delta: app/gate-log

## Purpose

Who came on a day, and copying a visit from paper.

## ADDED Requirements

### Requirement: One day at a time
The gate log SHALL show one day, with a button for the day before, one for the day after, and a calendar. No day after today SHALL be shown.

#### Scenario: The day before
- **WHEN** an admin presses "Day before"
- **THEN** the log shows the visits of that day

#### Scenario: One gate
- **WHEN** an admin presses a gate
- **THEN** only visits at that gate show, and nothing of the last list stays in view

#### Scenario: Today
- **WHEN** the log is about today
- **THEN** "Day after" does nothing

#### Scenario: Many gates
- **WHEN** there are more than five gates
- **THEN** they are picked from a list

### Requirement: The way of a visitor
Each visitor SHALL have a stop for every gate they went through, with the time and the guard.

#### Scenario: Two gates
- **WHEN** a visitor came in at the estate and at the village, and left
- **THEN** there are three stops in that order

### Requirement: The logbook in two steps
A visit from the paper logbook SHALL be added in two steps: who and where, and when.

#### Scenario: Something is left out
- **WHEN** an admin presses Next without a name or a lot
- **THEN** the form stays there and says what is missing

#### Scenario: Going back
- **WHEN** an admin goes back to change the name
- **THEN** the times they picked are still there

#### Scenario: The backend refuses it
- **WHEN** the backend refuses the name
- **THEN** the form goes back to the first step and says why
