# Proposal: What waits, what to pay, what happened (show-what-is-waiting)

## Why

Three places leave people guessing. An HOA Admin has to open each page to find out if something waits there. A resident sees a balance, but not what is late, by when to pay, or that a payment they sent is still being checked. And a payment says "Approved" without when, or which bills it paid. On December 31, 2026 Mark asked where the app could tell people more, looked at samples of these three, and said to build them.

## Who it is for

HOA Admins and residents.

## What Changes

- **The menu of an HOA Admin** has a number on Join requests, Payments and Gate passes: how many things wait there. There is no number when nothing waits.
- **Bills of a resident** has a line under the balance with the one thing to do next: what is overdue, what to pay by when, that a payment is being checked, or that there is nothing to pay and when the next dues come.
- **A payment of a resident** shows what happened to it, step by step, with the bills it paid.

It all comes from what the app stores already. No rule about dues or payments changes, and the database stays as it is.

`add-admin-tabs` left numbers on the tabs out of its scope. This change adds them.

## Out of scope

- Numbers for Estate Admins, Product Owners and guards. Nothing waits for their approval.
- News in the app when a payment is approved or rejected. The email stays the only one.
- A total of what all lots owe.
- Saying which admin reviewed a payment.

## Capabilities

### New Capabilities

- `app/what-to-do-next`: what waits for an admin, what a resident should pay next, and what happened to a payment.

### Modified Capabilities

- None. The rules stay in `add-auth`, `add-manual-payment` and `add-gate-pass`.

## What can go wrong

### Failures

- **The numbers do not load.** The menu is there without them.
- **The numbers are old.** They load again every minute, when the app comes back into view, and after everything the admin does.

### Misuse and abuse

- **Sending a payment to make "overdue" go away.** Bills and balance stay as they are until an admin approves it, and so do the reminders. Only the line under the balance says that it is being checked.

### Permissions

- The numbers are for HOA Admins, about their own HOA. A resident gets what to pay and the steps of a payment for their own lot only.

### Resident privacy

- The numbers are counts. No name is in the answer.
- A payment never says which admin reviewed or reversed it.
- A new resident of a lot sees no payment of the people before them, also not one that still waits.
