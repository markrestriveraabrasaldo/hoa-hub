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
The system SHALL let editors trace a lot as a shape or drop a pin for it, link it to one lot from the HOA's lot list, and add an optional street name. Editors SHALL be able to add places (gate, guardhouse, clubhouse, pool, park, court, chapel, playground, parking or other) with a name, optional photo, opening hours and note, mark one gate as the main gate, and draw internal roads as lines. Lots not yet on the map SHALL be listed in the editor as "not on map".

#### Scenario: Pin first, shape later
- **WHEN** an HOA Admin drops a pin for Lot 20 and publishes
- **THEN** members see Lot 20 as a pin
- **AND** the admin can later replace the pin with a traced shape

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
The system SHALL keep every published version of an HOA's map. An HOA Admin or Product Owner SHALL be able to restore an earlier version, which publishes it again as a new version and is recorded in the audit trail.

#### Scenario: Admin undoes a bad publish
- **WHEN** an HOA Admin restores version 4 after publishing version 5 by mistake
- **THEN** members see the map from version 4 as version 6
- **AND** versions 4 and 5 remain in the history
- **AND** the restore is recorded in the audit trail

#### Scenario: Member tries to restore
- **WHEN** an HOA Member requests to restore a version
- **THEN** the request is refused and nothing changes
