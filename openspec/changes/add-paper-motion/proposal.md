# Proposal: Motion that behaves like paper (add-paper-motion)

## Why

Mark asked for better hover styles and animation on December 30, 2026, because the app felt very basic on the web and on a phone. He tried three styles on a page of samples and chose the second version of "Paper": things slide, get stamped and get printed.

## Who it is for

Everyone who uses the app. Hover is for people with a mouse. The rest is for phones too.

## What Changes

- Buttons have an edge. They come up under the mouse and go down when pressed.
- In a list, one light follows the mouse from row to row, and the arrow of the row grows.
- On a phone, the block under the bottom tabs slides to the next tab, the page comes in from that side, and More comes up as a sheet while the page steps back.
- A payment that was just approved gets a stamp. A new pass comes out of a printer, and then its QR code fills in.
- A mistake in a form shakes its field once, and the message unfolds.
- While a page loads there are soft lines instead of "Loading…". What was loaded settles one after the other.
- A balance counts to its new amount when it changes on the screen.

## Out of scope

- Sound and vibration.
- Motion on the map.
- A new library.

## Capabilities

### New Capabilities

- `app/motion`: what moves, and when nothing may.

### Modified Capabilities

None.

## What can go wrong

### Failures

- **A browser that does not know a newer rule** shows the same screen without that motion. Nothing waits for a motion to end.

### Misuse and abuse

- None. Nothing is sent, stored or decided by it.

### Permissions

- None. No page shows more than before.

### Resident privacy

- No data is added.

### Edge cases

- **People who get sick from motion** ask their device for less of it. Then nothing moves.
- **Pressing something that moves.** The part that takes the press stays where it is. Only what is drawn on it moves.
- **Coming back to a pass, or loading it again,** does not print it again.
- **A balance that is still counting** ends at the exact amount within a second. It never counts from one lot to another.
- **A page that slides in on a phone** does not make the page wider than the screen.
