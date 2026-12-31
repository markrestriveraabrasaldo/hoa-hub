# Proposal: Odd lots on one side, even on the other (add-odd-even-lots)

## Why

In many subdivisions the lots of a block stand back to back, with the odd numbers on one street and the even ones on the other. Split block only counts straight on, so an admin has to change the number of nearly every lot by hand. On December 31, 2026 Mark ran into this, tried a sample and said to build it.

## Who it is for

HOA Admins, and support when it edits the map of an HOA.

## What Changes

- **How the numbers go**: three pictures in the form of Split block, "Row by row", "Around the block" and the new "Odd and even". The second was a tick before.
- **Odd and even** gives one row the odd numbers and the other the even ones.
- **Swap the odd and even sides** puts them the other way around.

## Out of scope

- Odd and even over more than two rows. A back-to-back block has two.
- Changing the numbers of a block that is on the map already. Undo it, or take its lots off the map, and split it again.
- Blocks where a side skips numbers in another way.

## Capabilities

### New Capabilities

- `map/block-numbers`: the ways in which the numbers of a split block go.

### Modified Capabilities

- None. Which lots are used, skipped or added stays as `map/editing` in `add-map` says.

## What can go wrong

### Failures

- **The wrong side gets the odd numbers.** The map shows the numbers before anything is added, and one tick swaps them.
- **A lot is on the map already.** Its side goes on with its next odd or even number.
- **The lots are numbered in the order of the lot list.** Their names can be anything, so "Odd and even" is not offered there, and the form says why.

### Misuse and abuse

- None that is new.

### Permissions

- As before: only who may edit the map, and the backend checks every change.

### Resident privacy

- Lots only, no names of residents.
