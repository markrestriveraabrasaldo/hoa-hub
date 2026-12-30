# Spec Delta: map/editing

## Purpose

Lets HOA Admins, and Product Owners as a setup service, build and change their HOA's map safely: a draft that members don't see, checks before publishing, a history of published versions, one editor at a time, and an audit trail.

## ADDED Requirements

### Requirement: Who can edit the map
The system SHALL let HOA Admins edit and publish their own HOA's map, and Product Owners edit and publish any HOA's map. Members and Security SHALL NOT see the draft or edit, publish or restore the map. Every Product Owner change SHALL be recorded in the HOA's audit trail and shown to its admins as "edited by hoa-hub support".

#### Scenario: Admin opens the editor
- **WHEN** an HOA Admin of Greenfield Homes opens the map editor
- **THEN** they see Greenfield Homes' draft

#### Scenario: Member or guard tries to edit
- **WHEN** an HOA Member or Security user requests the editor, the draft, a draft change, publish or restore
- **THEN** the request is refused and nothing changes

#### Scenario: Admin of another HOA
- **WHEN** an HOA Admin of HOA A sends a change to HOA B's draft
- **THEN** the system responds as if HOA B's map does not exist and nothing changes

#### Scenario: Product Owner sets up a map
- **WHEN** a Product Owner traces lots and publishes Greenfield Homes' map
- **THEN** the map is published
- **AND** the audit trail records the Product Owner, the time and the version
- **AND** Greenfield Homes' admins see the version marked "edited by hoa-hub support"

### Requirement: Draft and publish
The system SHALL keep map edits in a draft that only editors see. Publishing SHALL replace the published map in one step, so members see either the old map or the new one, never part of each. If publishing fails, the previous published map SHALL stay in place.

#### Scenario: Admin publishes
- **WHEN** an HOA Admin presses Publish on a valid draft
- **THEN** members see the new map on their next load
- **AND** the publish is recorded in the audit trail

#### Scenario: Publish fails halfway
- **WHEN** the database fails while a draft is being published
- **THEN** members still see the previous published map
- **AND** the draft is unchanged

### Requirement: Checks before publishing
The system SHALL refuse to publish a draft in which a lot shape crosses itself, two lot shapes overlap, a map lot is not linked to a lot in the HOA's lot list, a lot is drawn twice, or a place has no name, a name over 60 characters or a note over 300 characters. It SHALL warn, and ask the editor to confirm, when anything is more than 2 km from the rest of the map. The editor SHALL highlight these problems while drawing.

#### Scenario: Overlapping lots
- **WHEN** an HOA Admin draws Lot 3 overlapping Lot 4 and presses Publish
- **THEN** publishing is refused and both lots are highlighted

#### Scenario: Self-crossing shape
- **WHEN** a lot shape crosses itself
- **THEN** it is highlighted and publishing is refused

#### Scenario: Lot drawn twice
- **WHEN** an HOA Admin links two shapes to Lot 5
- **THEN** publishing is refused with a message naming Lot 5

#### Scenario: Lot from another HOA
- **WHEN** a draft change links a shape to a lot ID from another HOA
- **THEN** the change is rejected

#### Scenario: Place without a name
- **WHEN** a place has no name or a name over 60 characters
- **THEN** publishing is refused and the place is highlighted

#### Scenario: Pin far away
- **WHEN** a pin is placed 50 km from the rest of the map and the admin presses Publish
- **THEN** the admin is warned and must confirm before it publishes

### Requirement: Tracing lots and adding places
The system SHALL let editors trace a lot as a shape or drop a pin for it, link it to one lot from the HOA's lot list, and add an optional street name. Editors SHALL be able to add places (gate, guardhouse, clubhouse, pool, park, court, chapel, playground, parking or other) with a name, optional photo, opening hours and note, mark one gate as the main gate, and draw internal roads as lines with an optional name. Lots not on the map yet SHALL be listed as "not on map".

#### Scenario: Pin first, shape later
- **WHEN** an HOA Admin drops a pin for Lot 20 and publishes
- **THEN** members see Lot 20 as a pin
- **AND** the admin can later replace the pin with a traced shape

#### Scenario: Naming a road
- **WHEN** an HOA Admin draws a road, types "Acacia Street" as its name and publishes
- **THEN** members see "Acacia Street" along that road, also when the street map has no name for it or can't be loaded

#### Scenario: Road without a name
- **WHEN** an editor leaves the name of a road empty
- **THEN** the road is saved and drawn without a name

#### Scenario: Road name too long
- **WHEN** a road name of more than 100 characters is sent
- **THEN** it is refused and the draft is unchanged

#### Scenario: Untraced lots
- **WHEN** an HOA Admin opens the editor and Lots 30 to 35 have no shape or pin
- **THEN** Lots 30 to 35 are listed as "not on map"
- **AND** members don't see them on the map

#### Scenario: Lot removed from the lot list
- **WHEN** Lot 40 is removed from the lot list after it was traced
- **THEN** its shape is flagged in the editor
- **AND** it is left out of the map from the next publish

#### Scenario: Place photo too large
- **WHEN** an editor uploads a place photo over 5 MB or not a JPG or PNG
- **THEN** the photo is rejected with a clear message

### Requirement: Splitting a block into lots
The system SHALL let an editor outline a block with four corners and split it into 1 to 10 rows of 1 to 100 equal lots, up to 200 lots at once. Before anything is added, the editor SHALL show the lots with their numbers. Neighbouring lots SHALL share their corners, with no gap or overlap. Each lot SHALL be editable on its own afterwards.

#### Scenario: Admin splits a block
- **WHEN** an HOA Admin outlines a block, chooses 2 rows of 12 lots starting at "Block 5, Lot 1", and adds them
- **THEN** 24 lots are on the draft, linked to "Block 5, Lot 1" to "Block 5, Lot 24"
- **AND** each of them can be moved, relinked or taken off by itself

#### Scenario: Admin changes their mind
- **WHEN** the admin cancels at the preview
- **THEN** the draft is unchanged

#### Scenario: Unusable block
- **WHEN** the outline crosses itself, has a corner that points inward, or doesn't have four corners
- **THEN** the split is refused with a clear message and the draft is unchanged

#### Scenario: Unusable numbers
- **WHEN** the rows are not a whole number from 1 to 10, the lots in a row are not a whole number from 1 to 100, or together they make more than 200 lots
- **THEN** the split is refused with a clear message and the draft is unchanged

### Requirement: Numbering the lots of a block
The system SHALL let the editor number the lots of a split block by the block's name and a first lot number, or in the order of the lot list from a lot the editor picks. Both SHALL skip lots already on the map. Numbering by name SHALL use the lots that are on the lot list, and SHALL add the missing ones to it when the block is added. Before that, the editor SHALL say how many are new. The first lot SHALL go in the corner that was outlined first. The editor SHALL be able to turn the numbering around, or let it go around the block.

#### Scenario: New block
- **WHEN** an HOA Admin or Product Owner splits a block into 2 rows of 12 lots named "Block 1" from number 1, and none of them are on the lot list
- **THEN** the preview shows "Block 1, Lot 1" to "Block 1, Lot 24" and says they are new
- **AND** adding them puts all 24 on the lot list and on the draft
- **AND** the audit trail records who added them, how many, and the first and the last

#### Scenario: Adding the lots fails
- **WHEN** the new lots cannot be added, or a village or phase must be picked first
- **THEN** the editor says why, and the outlined block stays as it was filled in

#### Scenario: Undoing a new block
- **WHEN** a block with new lots is undone
- **THEN** its shapes are gone from the draft, and its lots stay on the lot list as lots that are not on the map

#### Scenario: Someone who is not the editor
- **WHEN** a person who does not hold the editing lock, or an admin of another HOA, tries to add the lots of a block
- **THEN** it is refused and the lot list is unchanged

#### Scenario: Numbering turned around
- **WHEN** the admin turns the numbering around
- **THEN** the preview shows the first lot at the other end of the first row, with the rest counting back from there

#### Scenario: Numbering goes around the block
- **WHEN** the admin chooses to number around the block
- **THEN** the preview shows the second row numbered back the other way

#### Scenario: More shapes than lots
- **WHEN** a block is split into 24 lots and only 20 lots are left to link
- **THEN** the admin is told before adding them
- **AND** the last 4 shapes are added without a lot and highlighted

#### Scenario: Lot already on the map
- **WHEN** "Block 5, Lot 3" is already on the map and a block is split starting at "Block 5, Lot 1"
- **THEN** "Block 5, Lot 3" is skipped and is not drawn twice

### Requirement: Help with the tools
The editor SHALL say, for each tool, what to do step by step, and mark the step that comes next. While a shape is being drawn, buttons on the map SHALL finish it, take back its last corner, and cancel it, so nobody needs to know a key or a second tap. The fourth corner SHALL finish the outline of a block.

#### Scenario: Finishing a lot
- **WHEN** an admin has placed four corners of a lot and presses "Finish lot"
- **THEN** the lot has those four corners, wherever the pointer is

#### Scenario: Too few corners
- **WHEN** a lot has fewer than three corners, or a road fewer than two points
- **THEN** there is no button to finish it yet

#### Scenario: Wrong corner
- **WHEN** the admin presses "Undo corner"
- **THEN** only the last corner is gone, and drawing goes on

#### Scenario: Changing their mind while drawing
- **WHEN** the admin presses "Cancel" while drawing
- **THEN** what was drawn is gone and the draft is unchanged

#### Scenario: Outlining a block
- **WHEN** the admin places the fourth corner of a block
- **THEN** the form to split it opens, and more taps on the map do not start another block

### Requirement: Undo in the editor
The system SHALL let an editor undo their changes to the draft one step at a time, the newest first, up to 50 steps, back to when they opened the editor. A split block SHALL be one step, and so SHALL what is typed in one field in one go. Once the editing lock is lost or a save is refused, the steps SHALL be gone. Undo SHALL NOT change the published map or anyone else's changes.

#### Scenario: Wrong drag
- **WHEN** an HOA Admin drags a corner of Lot 4 by mistake and presses Undo
- **THEN** Lot 4 has its earlier shape again, and that is saved

#### Scenario: Undo taking a lot off
- **WHEN** an HOA Admin takes Lot 4 off the map and presses Undo
- **THEN** Lot 4 is back with its shape, link and street name

#### Scenario: Lot drawn again after it was taken off
- **WHEN** an HOA Admin takes Lot 4 off the map, draws it again, and presses Undo twice
- **THEN** the first Undo removes the new shape and the second brings the old one back
- **AND** Lot 4 is never on the draft twice

#### Scenario: Undo a split block
- **WHEN** an HOA Admin adds a block of 24 lots and presses Undo once
- **THEN** all 24 are gone from the draft

#### Scenario: More than 50 steps
- **WHEN** an HOA Admin makes 51 changes and presses Undo until it is not available
- **THEN** the last 50 are undone and the first one stays

#### Scenario: Someone else changed the map
- **WHEN** another admin took over the editing lock, or a save is refused because the map was changed somewhere else
- **THEN** Undo is not available
- **AND** it still has nothing to undo after the latest map is loaded

#### Scenario: Nothing to undo
- **WHEN** the editor has just been opened
- **THEN** Undo is not available

### Requirement: Drawing the lots that are not on the map
The system SHALL let an editor pick a lot on the "not on map" list and draw it as a shape or a pin, linked to that lot. After each one, the next lot on the list SHALL be ready to draw until the editor stops or the list ends.

#### Scenario: Several lots in a row
- **WHEN** Lots 30 to 35 are not on the map and an HOA Admin picks Lot 30 and traces it
- **THEN** the shape is linked to Lot 30
- **AND** the editor is ready to trace Lot 31

#### Scenario: Pins in a row
- **WHEN** the admin picks Lot 30 with the pin tool and drops a pin
- **THEN** the pin is linked to Lot 30
- **AND** the editor is ready to drop a pin for Lot 31

#### Scenario: End of the list
- **WHEN** the admin draws the last lot on the list
- **THEN** no lot is waiting to be drawn, and the editor goes back to the select tool

#### Scenario: Admin stops
- **WHEN** the admin picks the select tool
- **THEN** no lot is waiting to be drawn

### Requirement: Finding the subdivision
The editor SHALL have a "my location" button that moves the map to where the device is. The location SHALL be asked for only when the button is used, SHALL NOT be sent to hoa-hub or saved, and SHALL NOT place or change anything on the map.

#### Scenario: New HOA with nothing drawn
- **WHEN** an HOA Admin at the subdivision opens an empty map, taps "my location" and allows it
- **THEN** the map moves to the area they are in

#### Scenario: Location refused or unknown
- **WHEN** the admin does not allow it, or the device can't tell
- **THEN** a short note says so and the map stays where it was

### Requirement: Optional plan image
The system SHALL let editors upload the subdivision plan as a JPG, PNG or PDF of up to 20 MB, and line it up over the street map by dragging, resizing and rotating it, with adjustable see-through. A PDF SHALL use its first page. Plan images SHALL be private to the HOA's signed-in active members and editors, served only through short-lived links, and never shown to visitors. The map SHALL work without a plan image.

#### Scenario: Admin uploads a plan
- **WHEN** an HOA Admin uploads a 6 MB PNG plan and lines it up
- **THEN** it shows as a see-through layer in the editor at the chosen position

#### Scenario: Wrong file type
- **WHEN** an editor uploads a file named plan.png that is really a different file type, or a file over 20 MB
- **THEN** the upload is rejected with a clear message and the draft is unchanged

#### Scenario: Upload fails
- **WHEN** the upload fails halfway
- **THEN** the draft is unchanged and the editor can try again

#### Scenario: No plan image
- **WHEN** an HOA Admin traces lots without uploading a plan
- **THEN** they trace on the street map and can publish normally

#### Scenario: Plan image from another HOA
- **WHEN** a member of HOA A requests HOA B's plan image link
- **THEN** the system responds as if it does not exist

### Requirement: One editor at a time
The system SHALL let only one editor (HOA Admin or Product Owner) change an HOA's draft at a time. Others SHALL see who is editing and a read-only view. The lock SHALL expire after 15 minutes without activity, and taking over an expired lock SHALL be recorded in the audit trail.

#### Scenario: Second admin opens the editor
- **WHEN** Ana is editing and Ben opens the editor
- **THEN** Ben sees "Ana is editing" and can only view the draft

#### Scenario: Stale tab tries to save
- **WHEN** Ben took over after Ana's lock expired, and Ana's old tab sends a save
- **THEN** Ana's save is refused and Ben's work is unchanged

#### Scenario: Product Owner while an admin edits
- **WHEN** an HOA Admin is editing and a Product Owner opens the editor
- **THEN** the Product Owner sees the admin is editing and can only view

### Requirement: Work isn't lost when saving fails
The system SHALL save the draft automatically. If a save fails, the editor SHALL keep the unsaved changes on the device for up to 7 days, show that they aren't saved yet, and retry.

#### Scenario: Network drops while tracing
- **WHEN** an HOA Admin traces three lots and the network drops
- **THEN** the three lots stay in the editor with a "not saved yet" note
- **AND** they are saved when the connection returns

### Requirement: Version history and restore
The system SHALL keep every published version of an HOA's map. An HOA Admin or Product Owner SHALL be able to restore an earlier version, which publishes it again as a new version and is recorded in the audit trail. The system SHALL ask before restoring, because changes to the draft since the last publish are lost, and the next draft SHALL start from the restored version.

#### Scenario: Admin undoes a bad publish
- **WHEN** an HOA Admin restores version 4 after publishing version 5 by mistake
- **THEN** members see the map from version 4 as version 6
- **AND** versions 4 and 5 remain in the history
- **AND** the restore is recorded in the audit trail

#### Scenario: Restore with unpublished changes
- **WHEN** an HOA Admin with unpublished changes in the draft presses Restore for version 4
- **THEN** they are told that those changes will be lost, and nothing happens until they confirm
- **AND** after they confirm, the draft starts from version 4's map

#### Scenario: Member tries to restore
- **WHEN** an HOA Member requests to restore a version
- **THEN** the request is refused and nothing changes
