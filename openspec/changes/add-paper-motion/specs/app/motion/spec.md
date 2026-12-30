# Spec Delta: app/motion

## Purpose

What moves in the app, and when nothing may.

## ADDED Requirements

### Requirement: No motion for those who ask for less
When a person's device asks for less motion, the app SHALL show every change at once, without any motion.

#### Scenario: Less motion
- **WHEN** a member whose phone asks for less motion opens a page
- **THEN** nothing on it moves

### Requirement: What can be pressed answers
A button SHALL come up under the mouse and go down when pressed. The part that takes the press SHALL NOT move. In a list whose rows open something, one light SHALL follow the mouse from row to row.

#### Scenario: Mouse over a list
- **WHEN** an admin moves the mouse from one lot to the next
- **THEN** the light is behind the lot under the mouse, and gone when the mouse leaves the list

#### Scenario: Mouse at the edge of a button
- **WHEN** the mouse is at the lowest edge of a button
- **THEN** the button comes up and still takes the press

### Requirement: Between tabs
On a phone the block under the bottom tabs SHALL slide to the tab that was pressed. The page SHALL come in from the side that tab is on, without making the page wider than the screen.

#### Scenario: A tab to the left
- **WHEN** a member goes from Bills to Passes, which is to the left
- **THEN** the page comes in from the left

### Requirement: Moments that matter
A payment that an admin approves SHALL be stamped on the page. A pass that was just made SHALL come out of a printer, once.

#### Scenario: Approving
- **WHEN** an admin approves a payment
- **THEN** a large stamp "Approved" comes down in its own space, over no amount

#### Scenario: Opening the pass again
- **WHEN** a member loads the page of a new pass again
- **THEN** the pass is just there

### Requirement: Loading and counting
While something loads, the app SHALL show soft lines in its place, and say in words to a screen reader that it is loading. A balance that changes on the screen SHALL count to the new amount within a second.

#### Scenario: Slow connection
- **WHEN** a list takes a while to load
- **THEN** soft lines stand in its place

#### Scenario: A payment was approved
- **WHEN** the balance on the screen goes from ₱1,500.00 to ₱500.00
- **THEN** it counts down and ends at exactly ₱500.00
