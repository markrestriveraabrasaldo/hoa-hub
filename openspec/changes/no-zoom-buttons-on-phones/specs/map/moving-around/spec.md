# Spec Delta: map/moving-around

## ADDED Requirements

### Requirement: Zooming
The published map SHALL zoom with two fingers on a touch screen, and come closer with two quick taps of one finger. The system SHALL show + and − only where fingers are not the main way to use the screen, and SHALL keep them for screen readers and keyboards everywhere.

#### Scenario: On a phone
- **WHEN** a member opens the map on a phone
- **THEN** there is no + or − in sight, and two fingers zoom

#### Scenario: One finger
- **WHEN** someone taps the map twice quickly with one finger
- **THEN** the map comes closer

#### Scenario: Screen reader or keyboard on a phone
- **WHEN** someone reaches "Zoom in" with a screen reader or a keyboard
- **THEN** it works as on a computer

#### Scenario: On a computer
- **WHEN** a member opens the map on a computer
- **THEN** + and − are in sight
