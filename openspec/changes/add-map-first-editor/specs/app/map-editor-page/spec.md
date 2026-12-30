## ADDED Requirements

### Requirement: The map fills the page
The Edit map page SHALL show the map, the tools and the bar with Undo, Versions and Publish together, without scrolling, on a phone and on a desktop. The map SHALL keep its size whatever is opened.

#### Scenario: A phone
- **WHEN** an admin opens Edit map on a phone
- **THEN** the map, all the tools and the bar are in view, and the page doesn't scroll

#### Scenario: Something is opened
- **WHEN** the admin opens a list or the details of a lot
- **THEN** it lies over the map, and the map keeps its size

### Requirement: Tools that stay still
Pressing a tool SHALL mark that tool, and SHALL NOT bring the tools in again.

#### Scenario: Another tool
- **WHEN** an admin presses another tool
- **THEN** the mark is on that tool, the other tools stay where they are, and the note on the map says its first step

### Requirement: One step at a time
A note on the map SHALL say which step comes next with the tool in hand, and how many steps there are.

#### Scenario: The next step
- **WHEN** an admin has placed enough corners for a lot
- **THEN** the note says to press Finish lot

### Requirement: One thing open at a time
The details of a shape, the form of a block, the plan image, the lots that are not on the map and the versions SHALL open one at a time, and each SHALL have a way to close it. While something is drawn, none of them SHALL be shown.

#### Scenario: From a list to a lot and back
- **WHEN** an admin opens a lot from the list of things to fix, and closes it
- **THEN** the list is shown again

#### Scenario: A lot is drawn where its details open
- **WHEN** an admin drops a pin low on the map of a phone
- **THEN** its details open, and the map moves so that the pin is not under them

#### Scenario: The plan image on a phone
- **WHEN** an admin adds a plan image on a phone
- **THEN** the handle that moves the plan is not under the form of the plan

#### Scenario: Lots one after another
- **WHEN** an admin draws the lots that are not on the map one after another
- **THEN** the details of a finished lot don't open, and the note says which lot is next

### Requirement: What has to be fixed
A button on the map SHALL say how many things have to be fixed before publishing, and SHALL open the list of them. Without any, there SHALL be no button.

#### Scenario: A shape without a lot
- **WHEN** a drawn shape has no lot yet
- **THEN** the button counts it, and its list opens that shape
