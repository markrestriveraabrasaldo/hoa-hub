# Spec Delta: app/admin-lists

## Purpose

How an HOA Admin and an Estate Admin read and change lots, people, gates and invites, and read the audit trail.

## ADDED Requirements

### Requirement: Press to open
Pressing a lot, a person, a gate or an invite SHALL open what can be done with it: over the page from below on a phone, and beside the list on a wide screen. The list SHALL stay where it is. Closing SHALL put the keyboard back on what was pressed.

#### Scenario: On a wide screen
- **WHEN** an admin presses Lot 14
- **THEN** it opens beside the list, and no lot moves

#### Scenario: On a phone
- **WHEN** an admin presses Lot 14 on a phone and then closes it
- **THEN** it came up over the page, and the keyboard is on Lot 14 again

#### Scenario: Pressing something in it
- **WHEN** an admin picks another phase for the lot that is open
- **THEN** it stays open as it is and does not come up again

#### Scenario: Saving fails
- **WHEN** the backend refuses a change
- **THEN** it stays open and says why

### Requirement: Lots by phase
The Lots page SHALL show the lots under their village or phase, with those that need one first. A phase SHALL stay together over pages. Removing a lot SHALL ask first.

#### Scenario: A lot without a phase
- **WHEN** an HOA has phases and Lot 1 is in none of them
- **THEN** Lot 1 is first, under "Needs a phase"

#### Scenario: One village
- **WHEN** an HOA has one village without phases
- **THEN** its lots are in one group and nothing needs a phase

#### Scenario: A lot with a name
- **WHEN** a lot is called "Corner lot"
- **THEN** its whole name shows in place of a number

#### Scenario: Removing a lot
- **WHEN** an admin presses "Remove lot"
- **THEN** the page asks, and removes the lot only after a yes

### Requirement: Members by phase
The Members page SHALL have the tabs Residents and Removed, each with its own address, and show people lot by lot under their phase. A person SHALL open as a card with their email and phone. Guards and admins who were removed SHALL come after the residents.

#### Scenario: Owner to tenant
- **WHEN** an admin opens an owner and presses Tenant
- **THEN** it is saved and the list says Tenant

#### Scenario: Erasing
- **WHEN** an admin erases the details of someone who was removed
- **THEN** the card and the list say "Former resident", and the old name is nowhere on the page

#### Scenario: Another person
- **WHEN** a change to one person failed and the admin opens another
- **THEN** the message about the first one is gone

### Requirement: Gates, people and invites
Guards and gates SHALL have the tabs Gates, People and Invites, each with its own address. Invites SHALL say on its tab how many are open.

#### Scenario: What a gate has
- **WHEN** a gate covers nothing or has no guards
- **THEN** its card says so

#### Scenario: Where a guard works
- **WHEN** Rico Santos is at North Gate and South Gate
- **THEN** People says both beside the name

#### Scenario: Sending an invite again
- **WHEN** an admin opens an expired invite and presses "Send again"
- **THEN** a new invite goes out, and the page says that the older link no longer works

#### Scenario: An estate
- **WHEN** an Estate Admin opens People
- **THEN** those who were removed are there too, and their details can be erased

### Requirement: Audit trail by day
The audit trail SHALL show each day under a leaf of a calendar that stays in view while its entries scroll by. A refusal at a gate and a locked sign-in SHALL stand out.

#### Scenario: Two days
- **WHEN** something happened today and yesterday
- **THEN** there are two leaves, "Today" first and then "Yesterday"

#### Scenario: An earlier year
- **WHEN** an entry is from another year
- **THEN** its leaf says the year

#### Scenario: A refusal
- **WHEN** a guard refused entry
- **THEN** that entry has a red edge, and an approval has none
