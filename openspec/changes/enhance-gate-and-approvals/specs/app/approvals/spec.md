# Spec Delta: app/approvals

## Purpose

How an HOA Admin decides on what waits for them.

## ADDED Requirements

### Requirement: Open it before deciding
Join requests, payments and gate passes SHALL open beside their list, or from below on a phone. The decision SHALL be there and not in the list.

#### Scenario: A join request
- **WHEN** an admin opens a join request
- **THEN** they see the person's name, lot and email with Approve and Reject

#### Scenario: Rejecting a person
- **WHEN** an admin presses Reject on a join request
- **THEN** the app asks first

#### Scenario: A payment
- **WHEN** an admin opens a payment and approves it
- **THEN** it says Approved there, and the list behind it is up to date

#### Scenario: A gate pass
- **WHEN** an admin opens a pass that waits
- **THEN** they see its ticket, who asked, the note and the plate, with Approve and Reject

#### Scenario: Another admin was first
- **WHEN** a pass or a request was already decided
- **THEN** the page says so, and it is gone from the list

### Requirement: The join link when asked
The join link SHALL open with a button on the page of join requests.

#### Scenario: Copying it
- **WHEN** an admin presses "Join link" and then "Copy link"
- **THEN** the link is copied

### Requirement: Gate passes in four parts
Gate passes SHALL have a tab each for the passes that wait, the passes of a lot, the types that need approval, and the log. The first SHALL say how many wait.

#### Scenario: How many wait
- **WHEN** one pass waits
- **THEN** the tab "To approve" has a 1

#### Scenario: The passes of a lot
- **WHEN** an admin finds a lot and presses it
- **THEN** its active passes open, with links to its limit and its history
