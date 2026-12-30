# Spec Delta: app/resident-passes

## Purpose

How a member makes a gate pass, finds it back and opens what is in it.

## ADDED Requirements

### Requirement: A pass in three steps
A new pass SHALL be made in three steps: the visitor, the visit, anything else. The ticket SHALL show what was filled in so far. Going back SHALL lose nothing.

#### Scenario: Without a name
- **WHEN** a member presses Next without a name
- **THEN** the form stays there and asks for the name of the visitor

#### Scenario: Going back
- **WHEN** a member goes back a step and on again
- **THEN** everything they filled in is still there

#### Scenario: The backend refuses it
- **WHEN** the backend refuses the start
- **THEN** the form goes to the step with the start, says why, and keeps the rest

#### Scenario: From several days to one visit
- **WHEN** a member picked an end three days later and then chooses "One visit"
- **THEN** the end moves to a day after the start

### Requirement: The next visitor on top
The list of passes SHALL show the visitor who is in, or who comes next, as a ticket, and the others after it.

#### Scenario: Several passes
- **WHEN** a member has more than one active pass
- **THEN** one is a ticket on top, and the others are under it with their time and status

#### Scenario: No passes
- **WHEN** a member has none
- **THEN** the page says so and has a link to make one

### Requirement: What is on a pass opens when asked
The page of a pass SHALL show the ticket and the button to share it. The visit, what the visitor sees, and changing or cancelling SHALL each be a line that opens.

#### Scenario: The visit
- **WHEN** a member presses "The visit"
- **THEN** the note and the time at every gate open

#### Scenario: Changing it
- **WHEN** a member changes the number of people and saves
- **THEN** the ticket has the new number

#### Scenario: After check-in
- **WHEN** the visitor is in
- **THEN** the line says "Add people", and nothing else can be changed

#### Scenario: A pass that is over
- **WHEN** a pass was cancelled
- **THEN** there is no line to change it
