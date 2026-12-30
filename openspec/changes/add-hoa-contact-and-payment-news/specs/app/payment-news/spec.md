# Spec Delta

## Purpose

What members are told in the app about their payments, and how everyone sees that something is new.

## ADDED Requirements

### Requirement: Payment news

The system SHALL tell the members of a lot in the app when a payment is approved, rejected or reversed, when a refund is recorded or reversed, and when they are emailed that bills are overdue. It SHALL NOT say there why a payment was rejected or reversed.

#### Scenario: A payment is decided

- **WHEN** an HOA Admin approves or rejects a payment of a lot
- **THEN** every member of that lot has a notification with the amount, which opens the payment
- **AND** nobody else has one

#### Scenario: Another amount than was sent in

- **WHEN** an HOA Admin approves a payment with another amount than the member sent in
- **THEN** the notification says both amounts

#### Scenario: Bills are overdue

- **WHEN** members are emailed that bills are overdue
- **THEN** they have one notification with how many bills and how much together

### Requirement: What is new

The system SHALL show each person how many of their notifications came in since they last opened the list, SHALL mark those in the list, and SHALL clear the number when they open it. It SHALL NOT delete any notification by that.

#### Scenario: A number on the bell

- **WHEN** a member has 3 notifications they have not seen
- **THEN** the bell shows 3, and the list marks those 3 as new

#### Scenario: After reading

- **WHEN** they have opened the list
- **THEN** the bell shows no number, and the notifications are still in the list

#### Scenario: One comes in while reading

- **WHEN** a notification comes in after the list was opened
- **THEN** it still counts as new

#### Scenario: Only their own

- **WHEN** a member opens their list
- **THEN** the number of another member of the same lot stays the same
