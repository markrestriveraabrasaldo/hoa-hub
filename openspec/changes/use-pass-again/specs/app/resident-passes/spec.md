# Spec Delta: app/resident-passes

## ADDED Requirements

### Requirement: Using a pass again
A member SHALL be able to make a new pass from one that is over. The form SHALL have everything of the old pass except the day, and SHALL ask for the day.

#### Scenario: The same visitor on another day
- **WHEN** a member presses "Use again" on a pass that is over and picks a day
- **THEN** the new pass has the same visitor, type, people, plate, note and hours

#### Scenario: No day picked
- **WHEN** a member has not picked the day
- **THEN** the form can't go on, and says so

#### Scenario: The hours have begun already
- **WHEN** a member picks today, and the old pass started at an earlier hour
- **THEN** the new pass starts at the next quarter of an hour and is as long as the old one

#### Scenario: Household staff
- **WHEN** a member uses a pass for household staff again
- **THEN** it has the same days and hours, and waits for an admin

#### Scenario: A pass that is not over
- **WHEN** a pass can still be used, or was rejected
- **THEN** there is no button to use it again

#### Scenario: An erased visitor
- **WHEN** the details of the visitor were erased, 90 days after the visit
- **THEN** there is no button to use it again

#### Scenario: The old pass can't be loaded
- **WHEN** the old pass can't be loaded
- **THEN** the page says so, and the form does not open
