# Spec Delta: app/navigation

## ADDED Requirements

### Requirement: Menu of an admin on a phone
On a phone, an HOA Admin, an Estate Admin and a Product Owner SHALL have the pages they open most as tabs at the bottom of the screen, in view wherever the page is scrolled. The last tab, More, SHALL open every other page of their menu and Sign out.

#### Scenario: Page under More
- **WHEN** an HOA Admin presses More and then Dues
- **THEN** the Dues page opens and the sheet closes

#### Scenario: Where the admin is
- **WHEN** an HOA Admin is at a page that has no tab of its own
- **THEN** More is marked, and the page is marked in what More opens

#### Scenario: Closing without a choice
- **WHEN** an admin presses beside the sheet, or Escape
- **THEN** the sheet closes, and nothing on the page is pressed

#### Scenario: Another role's page
- **WHEN** an Estate Admin opens More
- **THEN** it holds no page of an HOA

### Requirement: Side menu on a wide screen
On a wide screen the menu SHALL stay in view while the page scrolls, with Sign out at its end for the roles that have it there.

#### Scenario: Long page
- **WHEN** an HOA Admin scrolls to the end of a long audit trail
- **THEN** the menu and Sign out are still in view
