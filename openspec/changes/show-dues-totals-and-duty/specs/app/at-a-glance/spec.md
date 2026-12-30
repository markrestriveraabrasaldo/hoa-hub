# Spec Delta: app/at-a-glance

## Purpose

Tells an admin how things stand now, without adding up or asking around.

## ADDED Requirements

### Requirement: What all lots owe together
Dues SHALL show an HOA Admin what all lots of their HOA still owe together, split into what is overdue and what is not due yet, each with the number of lots. The two amounts SHALL always add up to the total. A lot that owes both SHALL count in both.

#### Scenario: Some lots are late
- **WHEN** one lot owes PHP 3,000.00 that is late and PHP 500.00 due on January 10, and another owes only PHP 500.00 due on January 10
- **THEN** the total is PHP 4,000.00, with PHP 3,000.00 overdue for 1 lot and PHP 1,000.00 not due yet for 2 lots

#### Scenario: Nobody owes anything
- **WHEN** no lot has a balance
- **THEN** it says that no lot owes anything

#### Scenario: The totals did not load
- **WHEN** the totals could not load
- **THEN** the list of lots works without them

#### Scenario: Someone else asks
- **WHEN** an HOA Member or a guard asks for the totals
- **THEN** the request is refused
- **AND** an admin of another HOA gets only the totals of their own

### Requirement: Only the lots that owe
Pressing Overdue or Not due yet SHALL show only the lots that owe it, with that part of their balance, the oldest due date first. Pressing it again, or Show all, SHALL bring every lot back. Search SHALL work inside what is shown.

#### Scenario: Only the late ones
- **WHEN** an admin presses Overdue
- **THEN** only the lots with something late are in the list, the longest overdue first, each with since when

#### Scenario: Every lot again
- **WHEN** an admin presses Show all
- **THEN** every lot is in the list, by name

#### Scenario: Back from a lot
- **WHEN** an admin opens a late lot and goes back
- **THEN** the list still has only the late ones

#### Scenario: A lot of lots
- **WHEN** an HOA has 320 lots
- **THEN** the list shows 10 at a time, with a way to the next 10

### Requirement: Who is on duty at a gate
A gate SHALL show its admins which guards are on duty there now, since when, and when they last used the app. A guard is on duty from when they pick the gate on their phone until they pick another one, sign out there, their sign-in runs out, or an admin takes them off the gate.

#### Scenario: A guard is there
- **WHEN** a guard picked North Gate at 6:02 AM and used the app 3 minutes ago
- **THEN** North Gate says that they are on duty since 6:02 AM and last used the app 3 minutes ago

#### Scenario: Nobody is there
- **WHEN** no guard has picked South Gate
- **THEN** South Gate says that nobody is on duty

#### Scenario: A guard goes to another gate
- **WHEN** the guard picks South Gate
- **THEN** they are on duty at South Gate and not at North Gate any more

#### Scenario: The sign-in ran out
- **WHEN** the sign-in on the phone of the guard has run out
- **THEN** they are not on duty any more

#### Scenario: A guard with two phones
- **WHEN** a guard picked North Gate on one phone and then South Gate on another
- **THEN** they are on duty at South Gate only, the one they picked last

#### Scenario: Changing the gate
- **WHEN** an admin presses a gate
- **THEN** they see who is on duty and who else works there, and can press Change this gate to change it

#### Scenario: The list of people
- **WHEN** an admin opens People
- **THEN** each guard has the gate where they are on duty and since when, or that they are not at a gate now
