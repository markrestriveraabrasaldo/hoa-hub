# Proposal: The map fills the editor (add-map-first-editor)

## Why

On the Edit map page the tools, their steps, the map, the details of a lot, the lots that are not on the map and the versions stand under each other. On a phone one scrolls past the tools to reach the map, and back for the next tool. On December 30, 2026 Mark asked for a better page, tried a page of samples and approved it. He asked that the tools stay still when one of them is pressed.

## Who it is for

HOA Admins, and hoa-hub support when it edits the map of an HOA.

## What Changes

- The map fills the page. Nothing has to be scrolled to reach it.
- On a phone the tools are two lines of four under the map. On a wide screen they float at its left side.
- Pressing a tool moves a mark to it. The tools don't come in again.
- A note on the map says the next step only.
- What belongs to one thing opens over the map and can be closed: the details of a lot or a place, the form of a block, the plan image, the lots that are not on the map, and the versions. One is open at a time.
- A button on the map says how many things have to be fixed, and opens the list of them.
- While something is drawn on a phone, its buttons take the place of the tools.

## Out of scope

- New tools, or changes in what a tool does.
- Changes in what is saved, published or checked.
- The page for someone who can only look because another admin is editing.
- The map that members and guards see.

## Capabilities

### New Capabilities

- `app/map-editor-page`: where the map, the tools and the details are on the Edit map page.

### Modified Capabilities

None. What the tools do stays as `map/editing` says.

## What can go wrong

### Failures

- **A change is not saved.** The bar says "Not saved.", and a warning on the map says why, as before.
- **Publishing is refused.** What is in the way shows under the bar, across the whole page.

### Misuse and abuse

- None that is new.

### Permissions

- As before: only the admins of the HOA and hoa-hub support open this page, and the backend checks every change.

### Resident privacy

- The page shows no more than before: lots and places, no names of residents.

### Edge cases

- **A lot that is drawn low on a phone's map** would lie under its own details. The map moves it to the part that is free.
- **The plan image** gets the same: its handles are moved out from under its form.
- **Lots drawn one after another** have a lot already, so their details don't open over the next one.
- **Something from the list is opened and closed.** The list is there again for the next one.
- **The plan image is closed while it is lined up.** Its handles stay on the map, and pressing Plan image opens it again.
- **A tablet beside the side menu** has little room, so it gets the layout of a phone.
- **A very low window**, such as a phone on its side. The map keeps a height of 260, and the page scrolls.
