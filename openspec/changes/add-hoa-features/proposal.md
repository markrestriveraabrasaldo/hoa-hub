# Proposal: Turn features on and off for each HOA (add-hoa-features)

## Why

Every HOA gets everything in the app. Mark wants to limit what an HOA can use, because some features may be paid for later. On January 1, 2027 he looked at samples, chose simple switches, and asked that every future feature of an HOA gets a switch too.

## Who it is for

Product Owners, who have the switches. HOA Admins, members, guards and visitors, who stop seeing what is off.

## What Changes

- **A part "Features" on the page of each HOA**, with a switch for each of: Dues and payments, Gate passes, Map.
- **Turning one off** first says what is still open there, such as unpaid bills or active passes. Then it stops at once.
- **What is off is hidden** from everyone in the HOA, and the server refuses it. An HOA Admin is not told that it exists.
- **Nothing is deleted.** Turning it on again brings everything back.
- **History**: who turned what on or off, and when. Only Product Owners see it.
- **A rule for later changes**: every new feature that an HOA could do without gets a switch. It starts off for every HOA, until a Product Owner turns it on. The three of today start on.

## What each feature is

| Feature | What goes with it |
| --- | --- |
| Dues and payments | Bills, payments, receipts, refunds, balances, the report, the dues view of the map, reminders and emails about money |
| Gate passes | Passes of visitors and household staff, approvals, gates, scanning, guards, the gate log and the logbook |
| Map | The village map and its editor for the HOA, finding a lot, and the way to a lot for visitors and guards |

Always on: joining, members, lots, HOA Admins, contact details, notifications, the audit trail, accounts.

## Out of scope

- Plans, prices, and charging an HOA for a feature.
- Turning a feature on or off on a date.
- Switches for an estate. Its gates and its log stay as they are.
- Telling an HOA by email or in the app that something was turned off.
- Hiding old entries from the audit trail. What happened stays there.

## Capabilities

### New Capabilities

- `auth/hoa-features`: the switches, what they close, and the rule for new features.

## What can go wrong

### Failures

- **Someone has the app open while a feature is turned off.** Their next request is refused, and the app loads their menu again without it.
- **The dues are off when a month begins.** No bills are made for that month, also not later.
- **Bills were unpaid before.** They are there again when the dues are turned on, and the reminders go on.
- **A visitor is inside when passes are turned off.** The guard cannot check them out. The visit is closed when its pass ends, as for any forgotten check-out.

### Misuse and abuse

- **Calling the server without the app.** The server refuses a feature that is off, on every route of it. A test goes through all of them.
- **Two Product Owners switch at the same moment.** The last one counts. Each change that did something is in the history once.

### Permissions

- Only Product Owners can see or change the switches. They can still open the support view and edit the map of an HOA that has it off, to help with it or to prepare it.

### Resident privacy

- The question shows counts only, no names. The history holds ids only.
- Retention goes on while a feature is off: old visitors and receipts are still erased on time.
