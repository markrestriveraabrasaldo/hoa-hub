## ADDED Requirements

### Requirement: Notifications as stubs
The Notifications page SHALL show each notification with its time first, then the visitor and the gate or the pass, then one word that says what happened. A refusal, a rejected or expired pass and paused scanning SHALL also be marked in red.

#### Scenario: A visitor checks in
- **WHEN** a visitor checked in at 2:14 PM
- **THEN** the stub shows 2:14 PM, the name of the visitor, the gate and how many people, and the stamp In

#### Scenario: A visitor is refused
- **WHEN** a guard refused a visitor who had no ID
- **THEN** the stub shows the gate, "No ID" and the stamp Refused

#### Scenario: Nothing to open
- **WHEN** a notification is about no pass
- **THEN** the stub can't be pressed

### Requirement: Grouped by day
The notifications SHALL be grouped by the day they happened in the time zone of the HOA, the newest first: Today, Yesterday, and the date for days before that.

#### Scenario: Around midnight
- **WHEN** one visitor left at 12 AM today and another was refused a minute before
- **THEN** the first is under Today and the second under Yesterday
