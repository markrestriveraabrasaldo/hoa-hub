# Proposal: What all lots owe, and who is on duty (show-dues-totals-and-duty)

## Why

An HOA Admin has to add up every lot by hand to know what the HOA is still owed, and has to look for the late ones page by page. And an admin who opens a gate sees who may work there, not who is there now. On December 31, 2026 Mark looked at samples of both, also with 320 lots, and said to build them.

## Who it is for

HOA Admins, and Estate Admins for the gates of their estate.

## What Changes

- **Dues** has a sheet above the list with what all lots still owe: how much of it is overdue, how much is not due yet, and for how many lots. Pressing one of the two shows only those lots.
- **The list of lots** on Dues shows 10 at a time instead of 50, and says since when a lot is overdue or by when it has to pay.
- **A gate** says who is on duty there, since when, and when they last used the app. Pressing a gate shows this first, with a button to change the gate.
- **People** says at which gate each guard is now.

It all comes from what the app stores already. No rule about dues or duty changes, and the database stays as it is.

`show-what-is-waiting` left the total of what all lots owe out of its scope. This change adds it.

## Out of scope

- A button for a guard to end their shift. The app knows when a guard picks a gate, not when they go home.
- A label for a guard who has not used the app for long.
- Reminders to all late lots at once.

## Capabilities

### New Capabilities

- `app/at-a-glance`: what all lots owe together, and who is on duty at each gate.

### Modified Capabilities

- None. The rules stay in `add-manual-payment` and `add-gate-pass`.

## What can go wrong

### Failures

- **The totals do not load.** The list of lots is there without them, and the sheet says so.
- **Who is on duty is old.** It loads again every minute while the page is open.
- **A guard goes home without signing out.** They still count as on duty. The time they last used the app is beside their name, so an admin can tell.

### Misuse and abuse

- **Watching guards.** An admin sees the time of the last use only for a guard who is on duty now, and no list of earlier times.

### Permissions

- The totals are for HOA Admins, about their own HOA. Who is on duty is for the admins of the HOA or the estate that the gate belongs to.

### Resident privacy

- The totals are sums and counts. No name of a resident is in them.
