# Proposal: No + and − on the map of a phone (no-zoom-buttons-on-phones)

## Why

On January 2, 2027 Mark said that + and − on the map serve no purpose where people zoom with their fingers. On a phone they also cover a part of the map.

## Who it is for

Everyone who looks at the map on a phone or a tablet: members, guards, HOA Admins and visitors.

## What Changes

- + and − are not in sight where the screen is used with fingers. Two fingers zoom, and two quick taps with one finger come closer.
- A screen reader, which keeps the fingers for itself, still finds both buttons. They show when a keyboard reaches them.

## Out of scope

- Computers. They keep the buttons, for people without a mouse wheel.
- The page that edits the map. While someone draws, taps add points and do not zoom.

## Capabilities

### Modified Capabilities

- `map/moving-around`: where + and − are in sight.

## What can go wrong

### Failures

- None that is new. Nothing is loaded or saved.

### Misuse and abuse

- None.

### Permissions

- As before.

### Resident privacy

- As before.

### Edge cases

- **Someone can use only one finger.** Two quick taps come closer. A tap, and then a second one that stays down and moves up, leads away. "Whole village" shows everything with one press.
- **A computer with a touch screen and a mouse** keeps the buttons, because the mouse is its main pointer.
