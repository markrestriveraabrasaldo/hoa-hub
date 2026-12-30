# Spec Delta: app/what-to-do-next

## Purpose

Tells people what waits for them, without having to open each page or guess.

## ADDED Requirements

### Requirement: Numbers in the menu of an HOA Admin
The menu of an HOA Admin SHALL show how many things wait on Join requests, Payments and Gate passes. Payments SHALL count the payments to review and the credit to send back. The system SHALL count only what the admin can still decide, in their own HOA, and SHALL answer nobody else.

#### Scenario: Things are waiting
- **WHEN** 2 people asked to join and 3 payments wait for review
- **THEN** Join requests has a 2 and Payments has a 3, on a phone and on a computer

#### Scenario: Nothing is waiting
- **WHEN** no gate pass waits for approval
- **THEN** Gate passes has no number

#### Scenario: One is decided
- **WHEN** an admin approves one of 3 payments
- **THEN** the number on Payments becomes 2 without loading the page again

#### Scenario: A pass that was not approved in time
- **WHEN** a pass that needs approval has started without an answer
- **THEN** it does not count any more

#### Scenario: The numbers did not load
- **WHEN** the numbers could not load
- **THEN** the menu works without them

#### Scenario: A resident or a guard asks
- **WHEN** an HOA Member or a guard asks for the numbers
- **THEN** the request is refused

### Requirement: What to pay next
Bills SHALL tell a resident the one thing to do next about their own lot, under the balance. Money of payments that wait for review SHALL be taken off the oldest bills first, in this line only. The balance and the bills SHALL stay as they are until an admin approves the payment.

#### Scenario: Something is late
- **WHEN** a bill of PHP 1,500.00 was due 16 days ago and one of PHP 500.00 is due on January 10
- **THEN** it says that PHP 1,500.00 is overdue and 16 days late, and then PHP 500.00 by January 10

#### Scenario: Something is due soon
- **WHEN** nothing is late and a bill of PHP 500.00 is due on January 10
- **THEN** it says to pay PHP 500.00 by January 10

#### Scenario: A payment is being checked
- **WHEN** a resident sent PHP 1,500.00 that waits for review
- **THEN** it says that PHP 1,500.00 is being checked, and that there is no need to pay it again
- **AND** the balance still has the PHP 1,500.00

#### Scenario: The payment that waits is too small
- **WHEN** PHP 1,000.00 waits for review and PHP 1,500.00 is overdue
- **THEN** it says that another PHP 500.00 is overdue

#### Scenario: All is paid
- **WHEN** no bill is open
- **THEN** it says that there is nothing to pay, when the next dues come and how much they are, and that credit is used first

#### Scenario: The HOA has set no monthly amount
- **WHEN** no bill is open and the HOA has set no monthly amount
- **THEN** it says that there is nothing to pay, and promises no next dues

#### Scenario: A balance without a bill
- **WHEN** no bill is open and there is still a balance
- **THEN** it says to pay the balance, and that the HOA Admin can say what it is for

### Requirement: What happened to a payment
The page of a payment SHALL show a resident what happened to it, step by step, with the date and time of each in the time zone of the HOA. It SHALL NOT say which admin did it.

#### Scenario: It waits for review
- **WHEN** a resident opens a payment that waits
- **THEN** they see when it was sent, that it is being checked, and that it is used for their bills after that

#### Scenario: It was approved
- **WHEN** a resident opens an approved payment
- **THEN** they see when it was approved, how much was received, and each bill it paid with the amount and whether the bill is paid in full

#### Scenario: More was received than was owed
- **WHEN** a part of the payment was not needed for a bill
- **THEN** that part is in the list as extra

#### Scenario: It was rejected
- **WHEN** a resident opens a rejected payment
- **THEN** they see when, the reason, and that their balance did not change

#### Scenario: It was reversed
- **WHEN** an approved payment was reversed
- **THEN** they see both, with the reason, and that its money does not count any more

#### Scenario: It was cancelled
- **WHEN** a resident cancelled their payment
- **THEN** they see when

#### Scenario: An admin recorded it
- **WHEN** an admin recorded the payment themselves
- **THEN** it says so, and has no step for the approval

#### Scenario: Someone of another lot
- **WHEN** a resident asks for a payment of another lot
- **THEN** the system answers as if it does not exist
