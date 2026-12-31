# Spec Delta: map/lot-copy

## Purpose

Lets an admin draw lots of the same shape without tracing each one, and see how far the map is.

## ADDED Requirements

### Requirement: Copying a lot
The editor SHALL let an admin copy a lot with four corners to any of its free sides. The copy SHALL share that side exactly, and SHALL be the one that is copied next.

#### Scenario: Copies in a row
- **WHEN** the admin opens a lot, presses "Copy this lot" and presses the + on its east side twice
- **THEN** two lots of the same shape are on the map, each against the one before

#### Scenario: A side that is taken
- **WHEN** another lot or a pin is on a side
- **THEN** that side has no +

#### Scenario: A neighbour that is a little off
- **WHEN** a corner of the copy lands very near a corner of another lot
- **THEN** it goes exactly on that corner

#### Scenario: Taking a copy back
- **WHEN** the admin presses Undo while copying
- **THEN** the last copy is off the map, and copying goes on from the lot before

#### Scenario: Another shape
- **WHEN** the open lot does not have four corners
- **THEN** it cannot be copied, and the form says why

### Requirement: The lot a copy gets
A copy SHALL get the next number of its block that is not on the map, unless the admin picks another lot or none.

#### Scenario: Odd or even
- **WHEN** the admin copies Lot 1 and ticks "Skip every other number"
- **THEN** the next copies are Lot 3 and Lot 5

#### Scenario: Not on the lot list yet
- **WHEN** the next number is not on the lot list
- **THEN** the form says that it is new, and it goes on the lot list with the copy

#### Scenario: The new lot is refused
- **WHEN** the new lot could not be added to the lot list
- **THEN** nothing is put on the map, and the form says why

#### Scenario: A name without a block
- **WHEN** the lot that is copied is not named after a block
- **THEN** the copy gets the next lot of the lot list that is not on the map

### Requirement: How far the map is
The editor SHALL say how many of the HOA's lots are on the map, in total and for each block.

#### Scenario: An unfinished block
- **WHEN** 1 of the 3 lots of Block 7 is on the map and the admin presses "Lots"
- **THEN** Block 7 says "1 of 3", and a finished block says "All on the map"

#### Scenario: Lots without a block
- **WHEN** some lots are named after a block and others are not
- **THEN** the others are counted together as "Other lots"
