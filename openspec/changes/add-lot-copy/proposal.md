# Proposal: Copying a lot, and how far the map is (add-lot-copy)

## Why

Split block draws a whole block at once. The lots that do not fit in one, such as a few at the end of a street, have to be traced corner by corner. And the editor says how many lots are left, but not which block is unfinished. The map editor left both for later (`add-map`, December 2026). On December 31, 2026 Mark tried a sample of them and said to build it.

## Who it is for

HOA Admins, and support when it edits the map of an HOA.

## What Changes

- **Copy this lot**: a lot with four corners can be copied. A **+** shows on each free side, and pressing it puts the same shape there, against the first one. The copy is copied next, so one can keep pressing.
- **The next copy is**: the next number of the block, or another lot that is picked. With "Skip every other number" a side stays odd or even.
- **Lots on the map**: the bar over the map says how many of all lots are on it. The list that was "Not on map" is now "Lots", and shows the same for each block.

## Out of scope

- Copying a lot that does not have four corners, a place or a road.
- Copying the street name, because the lot behind is often on another street.
- Moving a copy somewhere else. Its corners can be moved, as those of every lot.

## Capabilities

### New Capabilities

- `map/lot-copy`: copying a lot, and how many lots are on the map.

### Modified Capabilities

- None. The "not on map" list of `map/editing` in `add-map` stays, under the counts.

## What can go wrong

### Failures

- **The side is taken.** It has no +, so a copy never lands on another lot. Publishing still refuses lots that overlap.
- **The lot is not on the lot list.** As with Split block, it is added to the list, and the form says so before anything is pressed. The backend asks for its village or phase when there is more than one.
- **One copy too many.** Undo takes it off the map, and copying goes on from the lot before. A new lot stays on the lot list, as after a split.
- **Lots with names that have no block.** They count in the total, and as "Other lots" when other lots do have one.

### Misuse and abuse

- None that is new.

### Permissions

- As before: only who may edit the map, and the backend checks every change.

### Resident privacy

- Lots only, no names of residents.
