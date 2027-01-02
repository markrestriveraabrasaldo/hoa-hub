# Spec Delta: map/moving-around

## Purpose

Lets everyone who opens a map move in it without getting lost, and see where they are, without hoa-hub learning their position.

## ADDED Requirements

### Requirement: Ways back on the map
The system SHALL give the published map a "Whole village" button, and a "My home" button to someone whose lot is on it. While a route shows, the button SHALL lead to the whole way instead. The system SHALL keep the map around the village.

#### Scenario: Back home
- **WHEN** a member who moved the map away presses "My home"
- **THEN** the map shows their home close up, and the panel shows their lot

#### Scenario: Whole village
- **WHEN** anyone presses "Whole village"
- **THEN** all lots and places are in sight, and none lies under the search or the panel

#### Scenario: Someone without a home on the map
- **WHEN** a guard opens the map
- **THEN** there is no "My home" button

#### Scenario: Zooming out
- **WHEN** someone goes on zooming out with the button
- **THEN** it ends with the whole village in sight

### Requirement: Full screen
The system SHALL let anyone who sees a map open it over the whole window, and leave that with the same button or the Escape key.

#### Scenario: Open and leave
- **WHEN** a member presses "Full screen", and then Escape
- **THEN** the map fills the window with its search and buttons, and then is as it was

### Requirement: Where am I
The system SHALL show the position of the person on the map as a dot after they press "Where am I", and only then. The position SHALL NOT be sent to hoa-hub, stored or logged. Pressing the button again SHALL stop it.

#### Scenario: In the village
- **WHEN** a guard in the village presses "Where am I" and allows it
- **THEN** a dot shows where they are, and no request holds their position

#### Scenario: Not allowed
- **WHEN** the browser does not allow it
- **THEN** a note says how to allow it, and the map stays usable

#### Scenario: Far away
- **WHEN** someone who is not near the village presses "Where am I"
- **THEN** a note says so, no dot shows, and the position is no longer asked for

#### Scenario: Turned off
- **WHEN** the person presses the button while the dot shows
- **THEN** the dot goes away

### Requirement: Scrolling past a map
On a page that scrolls, the system SHALL let one finger on the map scroll the page and two fingers move the map. Over the whole window one finger SHALL move the map.

#### Scenario: Visitor scrolls their pass
- **WHEN** a visitor swipes over the map with one finger
- **THEN** the page scrolls, and the map says that two fingers move it

### Requirement: Places close together
The system SHALL show a place as a dot without its name while its icon would lie over another one or over the person's home. It SHALL still take a tap.

#### Scenario: Zoomed out
- **WHEN** the icons of the Clubhouse and the Pool would lie over each other
- **THEN** one of them is a dot, and both show their icons once there is room

#### Scenario: A gate beside another place
- **WHEN** a gate and another place have room for one icon
- **THEN** the gate keeps its icon
