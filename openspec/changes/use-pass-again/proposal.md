# Proposal: Use a pass again (use-pass-again)

## Why

Many visitors come more than once: the same cleaner, the same relatives on Sunday. Each time the member types the name, the type, the number of people, the plate and the note again. On January 2, 2027 Mark asked for a way to make a pass again, saw samples of it, and said to build it.

`enhance-gate-passes` left "remembering visitors who come often" out of scope. This adds no list of visitors. It only reads a pass that the member can open already.

## Who it is for

HOA Members, for the passes of their own lot.

## What Changes

- A pass that is over has a button, "Use again". It opens the form for a new pass at the second step, filled in from the old one.
- Only the day is left to pick. The hours come from the old pass, and everything can still be changed.

## Out of scope

- A list of saved visitors.
- The same button for HOA Admins.
- Passes that repeat by themselves.

## Capabilities

### Modified Capabilities

- `app/resident-passes`: a pass that is over can be used to make a new one.

## What can go wrong

### Failures

- **The old pass can't be loaded.** The form does not open half filled. The page says what is wrong instead.
- **The hours of the old pass have begun already on the day that was picked.** The new pass starts at the next quarter of an hour and is as long as the old one.

### Misuse and abuse

- **Someone changes the number of the old pass in the address.** The backend gives a pass only to who may see it, as on its own page.
- **Getting around an approval or the limit of active passes.** The new pass is made like any other, so both still count.

### Permissions

- As before. Nothing new can be read or made.

### Resident privacy

- A visitor is still erased 90 days after the visit. From then on the button is gone.
- The old pass is named in the address by its number only, never by the visitor.

### Edge cases

- **The wrong day by pressing on.** Both dates are empty until the member picks the day.
- **A pass for several days** becomes one that is as long.
- **Household staff** keep their days and hours, and an admin approves the new pass as always.
- **A pass that was rejected** has no button. It was not fine as it was.
