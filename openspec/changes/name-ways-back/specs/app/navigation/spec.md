# Spec Delta: app/navigation

## Purpose

How people get from one page to another and back, the same way in the whole app.

## ADDED Requirements

### Requirement: Way back
Every page that is opened from another page SHALL have, above its title, a button that says which page it goes back to. A page that is in the menu SHALL NOT have one.

#### Scenario: Going back
- **WHEN** a Product Owner looks at one HOA and presses "Back to all HOAs"
- **THEN** the list of HOAs opens

#### Scenario: Page that does not load
- **WHEN** a person opens a page and its details can't be loaded
- **THEN** the way back is still there and says where it goes, in general words if the name is among those details

#### Scenario: Opened from outside the app
- **WHEN** a person opens a page from an email and presses its way back
- **THEN** the page that the button names opens

#### Scenario: Page of the menu
- **WHEN** a person opens a page from the menu
- **THEN** it has no way back

### Requirement: Rows that open something
A row that opens something SHALL open it wherever the row is pressed, and SHALL be one link for the keyboard and for a screen reader. Another button in the row SHALL still do its own work.

#### Scenario: Pressing the name
- **WHEN** a Product Owner presses the name of an HOA in the list
- **THEN** that HOA opens

#### Scenario: Page the person may not open
- **WHEN** a person who is not a Product Owner opens the address of an HOA's row
- **THEN** they are refused as before, because a row gives no right
