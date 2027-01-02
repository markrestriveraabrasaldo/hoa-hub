# Proposal: A map that is easier to move around in (make-map-easier)

## Why

On January 2, 2027 Mark looked at the map in every role, on a phone and on a computer, and asked how moving around in it could be better. This was in the way:

- Nothing led back after someone had moved the map away, and it could be moved to the other side of the world.
- Residents could not look up a lot or a place.
- On a phone the way a guard follows was too small to read, and a swipe over an admin's map did not scroll the page.
- A visitor got no help to reach the gate, where our map starts.
- On a phone a Product Owner saw four of the eight drawing tools. On a computer the map took two thirds of the width.
- Zoomed out, the icons of places lay over each other.

## Who it is for

Everyone who opens a map: members, guards, HOA Admins, visitors with a pass, and Product Owners who draw for an HOA.

## What Changes

- **The map fills the page.** The search and what was tapped lie on it, at the bottom on a phone and at the left on a wide screen. What is open can be closed.
- **Ways back.** "My home" and "Whole village", or "Whole way" while a route shows. The map can't be moved far away from the village.
- **Full screen**, and the same button or Escape to leave it.
- **Find a lot or a place**, for members too. A member sees what anyone in the HOA sees after a tap: the number and the street. It never finds a person.
- **Where am I.** A blue dot that follows the person, for members, guards, admins and visitors. The browser asks first. The position stays in the browser.
- **Directions to the gate** for a visitor: a button that opens Google Maps at the gate the pass is for.
- **Scrolling is never stuck.** On the visitor's page and after a check-in one finger scrolls the page and two move the map. Other map pages have nothing to scroll.
- **Places close together** become dots, until there is room for their icons. Gates keep theirs first.
- **The editor on a phone** has a shorter bar above the map, so that all eight tools show.
- **The credits of the map** close after three seconds, and a button opens them again.

## Out of scope

- Turn-by-turn directions, in the village or to it.
- A map that works without a connection, and satellite pictures.
- Sending, keeping or sharing anyone's position.
- Searching for people.

## Capabilities

### New Capabilities

- `map/moving-around`: the ways back, full screen, where one is, and scrolling past a map.

### Modified Capabilities

- `map/viewing` (from `add-map`): members can search too, places can be found, and a visitor gets directions to the gate.

This changes two things that `add-map` had decided: "My location" was in the editor only, and only Security and HOA Admins had a search.

## What can go wrong

### Failures

- **The browser or the device gives no position**: a note says what to do. The map stays as it was.
- **The signal is lost for a moment** after the dot showed: the dot stays where it was last.
- **No Google Maps app**: the page of Google Maps opens instead.
- **The street map does not load**: the buttons, the search and the dot still work on the plain ground.

### Bad input

- **Nothing matches** what was typed: the search says so.

### Misuse and abuse

- **Looking up who lives somewhere.** The search works on the published map, which has no names, so there is nothing to find.

### Permissions (who must NOT be able to do this)

- No new right. Members already had every lot and place of the map in their app. A member gets no route, which stays with guards, HOA Admins and a visitor's own pass.
- A guard who checked a visitor in gets no directions to the gate. They are at it.

### Resident privacy

- The position of a person is never sent to hoa-hub, stored or logged. The map follows the dot, so OpenFreeMap sees which part of the street map is asked for, as with any map that is moved.
- Google gets the place of the gate, and only when a visitor presses the button. It gets no name, no lot, no pass and not the address of the page.

### Edge cases

- **Someone far from the village**: a note says that they are not near it, and the position is no longer asked for.
- **GPS is off by several meters**: a light circle around the dot shows by how much.
- **A lot or place under a card**: the map moves until it is in sight.
- **A very low window**: the buttons at the side stand next to each other, and the page scrolls.
- **An HOA without a gate on its map**: no directions.

## Decisions

Mark saw the samples on January 2, 2027 (Manila time), was told of the limits of GPS and that Google Maps opens outside the app, and said "build it".

## Impact

- The PWA only. No change to the server, and no new library.
