# Proposal: Dues in three tabs (add-dues-tabs)

## Why

The Dues page puts the balances of all lots, the settings and a form that charges every lot under each other. On a phone with 24 lots that is more than three screens of scrolling to reach the settings, and the settings are open for editing all the time. On December 30, 2026 Mark asked for a better page, tried a page of samples and approved it.

## Who it is for

HOA Admins.

## What Changes

- Three tabs, each with its own address: Balances, Monthly dues, and Charge every lot.
- Balances: a lot that still owes says so in red, and the others are quiet.
- Monthly dues: shows what is set. The form opens after pressing Change.
- Charge every lot: a preview of what each lot gets, which follows what is typed.
- The email that reminds admins to set the monthly amount opens the Monthly dues tab.

## Out of scope

- What is charged, when, and by whom. The rules of billing stay as they are.
- The page with the bills of one lot.

## Capabilities

### New Capabilities

- `app/dues-page`: how an HOA Admin reads and changes the dues.

### Modified Capabilities

None.

## What can go wrong

### Failures

- **The settings don't load.** The tab says so with a way to try again. The other tabs still work, and the preview then shows no amount.
- **Saving fails.** The form stays open with what was typed, and the reason is beside the field.

### Misuse and abuse

- **Charging every lot by mistake.** The question before it stays, now with the preview beside it.

### Permissions

- Only HOA Admins open these addresses, as before. The backend still checks every change.

### Resident privacy

- The page shows lots and amounts, no names, as before.

### Edge cases

- **An amount that is not valid** shows no amount in the preview. The backend decides what is valid.
- **No monthly amount yet.** The tab says it is not set and that no monthly bills are made until it is.
- **Lots with an amount of their own** pay that instead, and the tab says so.
- **Two admins change the settings at once.** Only what one admin changed is sent, as before.
- **Older emails** open the Balances tab, with Monthly dues one press away.
