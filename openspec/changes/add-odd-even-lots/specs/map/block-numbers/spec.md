# Spec Delta: map/block-numbers

## Purpose

Lets an admin number a block the way its lots are really numbered.

## ADDED Requirements

### Requirement: How the numbers of a block go
The editor SHALL number a split block row by row, around the block, or with odd numbers on one side and even ones on the other. The map SHALL show the numbers before the lots are added.

#### Scenario: Odd and even
- **WHEN** the admin splits a block into 2 rows of 10 lots from number 1 and picks "Odd and even"
- **THEN** the row where the block was started has 1, 3, 5 to 19, and the other has 2, 4, 6 to 20

#### Scenario: Swapped
- **WHEN** the admin also ticks "Swap the odd and even sides"
- **THEN** the row where the block was started has the even numbers

#### Scenario: One row
- **WHEN** the block has one row
- **THEN** it gets only odd or only even numbers

#### Scenario: More than two rows
- **WHEN** the block has three rows or more
- **THEN** "Odd and even" is not offered, the form says why, and the block is numbered row by row

#### Scenario: A lot that is on the map already
- **WHEN** Lot 3 is on the map already
- **THEN** its side goes on with 5, and the other side stays as it is
