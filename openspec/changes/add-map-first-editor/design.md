# Design: add-map-first-editor

## Decisions

1. **The map never changes its size.** What opens lies over the map and the tools. A map that gets smaller moves everything one was looking at.
2. **The tools stay in the page.** The mark is one block that slides behind the tool in hand, so no tool is drawn again.
3. **One card for everything that opens.** Going from one lot to another changes what is in it, without closing and opening.
4. **The layout follows the room there is, not the window.** The side menu takes a part of a tablet.
5. **Other pages can use the same frame.** `FullPage` in `desk.tsx` has the bar and gives the rest to what is in it.
6. **A card is almost solid, at 99.9%.** With a solid card Chrome left a hole in the map as large as the card, on its other side.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| The notes cover what one draws | Only one step is shown, and a tap between the notes goes to the map |
| The keyboard gets lost when a list closes | Closing goes back to the button that opened it |
| Someone doesn't find a list that was always there | The number of lots that are left is on its button, and what has to be fixed is red |
