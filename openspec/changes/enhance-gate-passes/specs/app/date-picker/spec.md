# Spec Delta: app/date-picker

## Purpose

How a person picks a date, or a start and an end, anywhere in the app.

## ADDED Requirements

### Requirement: Every date is picked from a calendar
Each date in the app SHALL be a button that opens a calendar of one month: from below on a phone, and under the field on a wide screen. Picking a day SHALL close it and put the keyboard back on the field. Escape and a press beside it SHALL close it without picking.

#### Scenario: Picking a day
- **WHEN** a person opens "Due date", goes to another month and presses a day
- **THEN** the calendar closes, the field shows that day, and the form sends it

#### Scenario: Closing without picking
- **WHEN** a person presses beside the calendar
- **THEN** it closes and the field is as it was

#### Scenario: With the keyboard
- **WHEN** a person presses an arrow key at the end of a month
- **THEN** the calendar goes to the next month and the keyboard is on the right day

#### Scenario: On a wide screen
- **WHEN** the calendar opens near the bottom of the window
- **THEN** all of it is in view, also after it grew

### Requirement: Only days that can be right
A day that the backend would refuse SHALL NOT be pressable.

#### Scenario: Too long ago for the logbook
- **WHEN** an admin opens "Came in" on the day eight days ago
- **THEN** that day can't be pressed

#### Scenario: An end too long after the start
- **WHEN** a member picks the end of one visit
- **THEN** only the day of the start and the day after it can be pressed

### Requirement: A start and an end
A start and an end SHALL be picked one after the other from the same calendar, each with a time. The end SHALL stay possible when the start changes, and the picker SHALL say so when the end is not after the start.

#### Scenario: One after the other
- **WHEN** a member picks the start and presses "Next: ends"
- **THEN** the calendar asks for the end

#### Scenario: The end before the start
- **WHEN** both are on one day and the end is earlier
- **THEN** the picker says that it has to be after the start, and Done does nothing

#### Scenario: Nobody wrote down the end
- **WHEN** the guard did not write when a visitor left
- **THEN** an admin can say so, and the visit is saved without it
