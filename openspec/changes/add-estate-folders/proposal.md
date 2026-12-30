# Proposal: Estates and areas as folders (add-estate-folders)

## Why

On "Estates and areas" every village and every phase shows all its buttons at once. With a few villages the page is mostly buttons, and it is hard to see which village still needs an HOA. On December 30, 2026 Mark asked for a better page with fewer buttons, tried a page of samples and approved it.

## Who it is for

The Product Owner. Nobody else can open this page.

## What Changes

- Each estate is a folder with its villages inside. A village is one row, without buttons: its name, its HOA, and how many phases it has.
- A village or phase that still needs an HOA says so in blue.
- Pressing a village opens it: beside the folders on a wide screen, and as a drawer from below on a phone. Everything that can be done with it is there: link or unlink its HOA, add a phase, delete it.
- Pressing a phase in an open village opens the phase the same way.

## Out of scope

- New actions, new data or changes in the backend.
- Changes in who may do what, or in what may be deleted.
- The other pages.

## Capabilities

### New Capabilities

- `app/estates-page`: how the Product Owner finds a village and what is shown when it is open.

### Modified Capabilities

None. What the actions do stays as `gate-pass/estates` says.

## What can go wrong

### Failures

- **The list doesn't load.** The page says so with a way to try again, as today.
- **An action fails.** The reason shows beside it, in the open village, and what was typed or picked stays.

### Misuse and abuse

- None that is new. The backend still checks every action.

### Permissions

- Only a Product Owner opens the page and may use its actions, as before.

### Resident privacy

- No resident data is on this page.

### Edge cases

- **The open village is deleted**, here or in another tab. It closes.
- **Some phases of a village have an HOA and some don't.** The row says how many still need one.
- **A village whose HOA owns all of it.** Its phases have nothing to do, so they can't be pressed.
- **A page of 50 villages** has a second page. Going to it closes the village that was open.
- **A keyboard or a screen reader.** Opening a village moves to it. Escape or Close goes back to its row.
