# Spec Delta: gate-pass/estates

## Purpose

Describes where gates sit and what they serve: optional estates that contain villages, villages split into phases, which HOA owns which areas, gates that cover a list of areas, the Estate Admin role, and which guards work which gate.

## ADDED Requirements

### Requirement: Area tree
The system SHALL let a Product Owner set up areas as a tree of Estate, Village and Phase. A village MAY have no estate above it, and MAY have no phases. Every lot SHALL belong to exactly one area: a phase if its village has phases, otherwise the village.

#### Scenario: Village inside an estate
- **WHEN** a Product Owner creates the estate "Greenwoods Estate" and the villages "Westwood" and "WC Village 3" inside it
- **THEN** both villages show Greenwoods Estate as their estate

#### Scenario: Village with no estate
- **WHEN** a Product Owner creates the village "Maple Grove" with no estate
- **THEN** Maple Grove works with its own gates only and has no outer gates

#### Scenario: Lot with no area
- **WHEN** an HOA Admin tries to save a lot without an area in a village that has phases
- **THEN** the lot is not saved and they are asked to pick a phase

#### Scenario: Non-Product Owner tries to create an estate
- **WHEN** an HOA Admin or Estate Admin tries to create an estate, village or phase
- **THEN** the action is refused

### Requirement: Deleting what is not used
The system SHALL let a Product Owner delete an estate that has no villages, gates or people, and a village or phase that belongs to no HOA and has no phases, lots or gates, after asking first. Anything in use SHALL NOT be deleted. Audit entries about it SHALL stay, and the deletion itself SHALL be recorded.

#### Scenario: Village made by mistake
- **WHEN** a Product Owner deletes the village "Maple Grvoe", which has no phases, HOA or lots
- **THEN** it is gone, its name can be used again, and the deletion is recorded

#### Scenario: Estate with an open invite
- **WHEN** a Product Owner deletes an estate with no villages whose first Estate Admin has not accepted yet
- **THEN** the estate is gone and the invite link no longer works

#### Scenario: Still in use
- **WHEN** a Product Owner tries to delete an estate with a village, or a village with a phase, an HOA or lots
- **THEN** it is refused with the reason, and nothing changes

#### Scenario: Someone else tries to delete
- **WHEN** an HOA Admin or Estate Admin tries to delete an estate, village or phase
- **THEN** the action is refused

### Requirement: HOAs own areas
Each HOA SHALL own one or more areas, and each village or phase SHALL be owned by at most one HOA. Only a Product Owner SHALL link an HOA to areas. An HOA Admin SHALL only assign their lots to areas their HOA owns.

#### Scenario: One HOA owns a whole village
- **WHEN** a Product Owner links the Westwood HOA to the Westwood village
- **THEN** Westwood HOA's admins can assign its lots to any Westwood phase

#### Scenario: Several HOAs in one village
- **WHEN** a Product Owner links HOA "WC-3A" to phase 3A and HOA "WC-3B" to phase 3B of WC Village 3
- **THEN** each HOA can only assign lots to its own phase

#### Scenario: Admin assigns a lot to another HOA's area
- **WHEN** WC-3A's admin tries to assign a lot to phase 3B
- **THEN** the change is refused and the lot keeps its area

#### Scenario: Area already owned
- **WHEN** a Product Owner tries to link a second HOA to a phase already owned by another HOA
- **THEN** the link is refused with "this area already belongs to an HOA"

### Requirement: Gates cover areas
The system SHALL let a gate be owned by an HOA or by an estate, and give each gate a list of the areas it covers. An HOA-owned gate SHALL only cover areas that HOA owns. A gate covering several HOAs' areas, or the whole estate, SHALL belong to the estate. A pass SHALL be valid at a gate when the gate covers the lot's area or any area above it.

#### Scenario: Gate for some phases
- **WHEN** Westwood's North Gate covers phases 4 and 5 and a pass is for a lot in phase 5
- **THEN** the pass is valid at the North Gate

#### Scenario: Outer gate covers the estate
- **WHEN** an outer gate covers Greenwoods Estate and a pass is for a lot in WC Village 3, phase 3B
- **THEN** the pass is valid at the outer gate

#### Scenario: Gate does not cover the lot
- **WHEN** a pass for a lot in Westwood phase 6 is scanned at the North Gate, which covers phases 4 and 5 only
- **THEN** the pass is not valid there and the guard is told which gate covers phase 6

#### Scenario: HOA gate covering another HOA's area
- **WHEN** WC-3A's admin tries to make their gate cover phase 3B
- **THEN** the change is refused

### Requirement: Estate Admin role
The system SHALL provide an Estate Admin role for an estate association. An Estate Admin SHALL manage the estate's gates and the guards assigned to them and see the gate log for those gates. An Estate Admin SHALL NOT see or change any HOA's members, lots list, dues, map, passes not scanned at their gates, or HOA-owned gates. The first Estate Admin SHALL be invited by a Product Owner; later ones by an Estate Admin.

#### Scenario: Estate Admin manages an outer gate
- **WHEN** an Estate Admin of Greenwoods Estate adds a guard to the East Outer Gate
- **THEN** the guard can scan passes at the East Outer Gate

#### Scenario: Estate Admin tries to see an HOA's members
- **WHEN** an Estate Admin requests the member list or dues of Westwood HOA
- **THEN** the request is refused as not found

#### Scenario: Estate Admin tries to manage a village gate
- **WHEN** an Estate Admin tries to change Westwood's North Gate, which Westwood HOA owns
- **THEN** the change is refused

#### Scenario: Estate Admin of another estate
- **WHEN** an Estate Admin of Greenwoods Estate requests a gate of another estate
- **THEN** the request is refused as not found

### Requirement: Erasing the details of an estate's former guards and admins
The system SHALL let an Estate Admin erase the name, email and phone of a guard or an Estate Admin that their estate removed, after asking first. Erasing SHALL NOT be undoable. The records they appear in SHALL stay, shown as "Former guard" or "Former admin". The details of someone who still belongs to the estate SHALL NOT be erased.

#### Scenario: Former guard asks for erasure
- **WHEN** an Estate Admin erases the details of a guard their estate removed
- **THEN** the guard's name, email and phone are gone, the estate's audit trail shows "Former guard" in their place, and the erasure itself is recorded

#### Scenario: Guard still works there
- **WHEN** an Estate Admin tries to erase the details of a guard who was not removed
- **THEN** it is refused and nothing changes

#### Scenario: Someone of another estate or an HOA
- **WHEN** an Estate Admin tries to erase the details of someone another estate or an HOA removed
- **THEN** the request is refused as not found

### Requirement: Guard assignments
The system SHALL let HOA Admins assign their Security users to their HOA's gates, and Estate Admins assign guards to the estate's gates. A guard MAY be assigned to several gates. A guard SHALL choose an assigned gate as their on-duty gate before scanning, and SHALL only scan at that gate.

#### Scenario: Guard picks their gate
- **WHEN** a guard assigned to the North and South Gates signs in on the gate phone
- **THEN** they choose North or South as their on-duty gate

#### Scenario: Guard not assigned to the gate
- **WHEN** a guard tries to go on duty at a gate they aren't assigned to
- **THEN** it is refused

#### Scenario: Guard removed from a gate
- **WHEN** an admin removes a guard from the North Gate while the guard is on duty there
- **THEN** the guard's next scan at the North Gate is refused

### Requirement: Estates are optional
The system SHALL let a village use passes with only its own gates, without an estate or Estate Admin. Adding a village to an estate, or adding another village, SHALL NOT change existing villages' gates, lots or passes.

#### Scenario: Village joins without its estate
- **WHEN** Westwood joins hoa-hub but Greenwoods Estate does not
- **THEN** Westwood's passes work at Westwood's gates and no outer gates exist

#### Scenario: Another village joins later
- **WHEN** a Product Owner adds Woodcrest to Greenwoods Estate
- **THEN** Westwood's gates, lots and passes are unchanged

### Requirement: Area and gate changes are audited
The system SHALL write area links, gate changes, coverage changes and guard assignments to the owning HOA's audit trail, or the estate's audit trail for estate gates, with who did it and when.

#### Scenario: Coverage change recorded
- **WHEN** Westwood's admin adds phase 6 to the North Gate's coverage
- **THEN** Westwood's audit trail shows the change, the admin and the time

#### Scenario: Audit entries can't be edited
- **WHEN** anyone tries to edit or delete an audit entry
- **THEN** it is refused
