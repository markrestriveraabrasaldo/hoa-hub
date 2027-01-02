# Spec Delta: map/viewing

## ADDED Requirements

### Requirement: Search for members and for places
The system SHALL let active members search the published map by lot number, and everyone who can search find a place by its name. The result SHALL hold nothing but what the published map shows. A member SHALL NOT get a route.

#### Scenario: Member finds a lot
- **WHEN** a member searches "14" and picks Lot 14
- **THEN** the map goes to Lot 14 and shows its number and street
- **AND** no route, names or payment status

#### Scenario: Finding a place
- **WHEN** a member or a guard searches "pool" and picks the Pool
- **THEN** the map goes to the Pool and shows its hours, note and photo

#### Scenario: Searching for a person
- **WHEN** a member types the name of a resident
- **THEN** nothing is found

### Requirement: Directions to the gate
The system SHALL give a visitor with a valid pass a link that opens Google Maps with directions to the gate of the pass. The link SHALL hold the position of the gate and nothing about the visitor, the lot or the pass.

#### Scenario: Visitor wants to get there
- **WHEN** a visitor opens a valid pass link for Lot 14
- **THEN** there is "Directions to North Gate", which opens in Google Maps

#### Scenario: No gate on the map
- **WHEN** the HOA has no gate on its map
- **THEN** there is no such link

#### Scenario: Guard after a check-in
- **WHEN** a guard sees the way after letting a visitor in
- **THEN** there is no such link, because they are at the gate
