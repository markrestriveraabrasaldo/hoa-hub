# Proposal: The gate, the approvals and the gate log (enhance-gate-and-approvals)

## Why

A guard has a few seconds for each visitor, and had to read a card and work through lists of ID types. An HOA Admin had every waiting pass, the types that need approval and a search for lots on one page, and approved from rows that showed little of what they said yes to. On December 30, 2026 Mark tried samples of every page that was left, chose the first version of them, and said to build it.

This is the second of three pull requests. The first is `enhance-gate-passes`. Joining, signing in and the Product Owner's pages come last.

## Who it is for

Guards of a village and of an estate, HOA Admins, and Estate Admins for the gate log and the logbook.

## What Changes

- **At the gate**: pressing a gate goes on duty there. The answer to a scan is a wide green or red band. Each person is a row that opens a short list of IDs. The button to check in says what is still missing.
- **Today, for a guard**: two large numbers, and the visitors who are still inside on top.
- **Join requests** are letters. Pressing one opens the person's card with Approve and Reject. The join link opens the same way.
- **Payments to review** are slips that open beside the list, so that an admin can go through them one after the other.
- **Gate passes, for an admin**, has four tabs: To approve, By lot, Rules, Log. A pass opens as its ticket before the decision.
- **The gate log** shows one day, with a button for the day before and the day after and a calendar behind the date. Each visitor has the way they went as a line with a stop at each gate.
- **The logbook** asks who and where first, and then when.

## Out of scope

- New rules. Who may do what, what is saved and what is recorded is as it was.
- Finding a visitor by name in the gate log.
- Joining, signing in, the Product Owner's pages and the account.

## Capabilities

### New Capabilities

- `app/gate`: choosing a gate, checking a visitor and the day of a guard.
- `app/approvals`: how an HOA Admin decides on requests, payments and passes.
- `app/gate-log`: the log of a day, and adding a visit from the paper logbook.

### Modified Capabilities

- None. The rules stay in `add-auth`, `add-manual-payment` and `add-gate-pass`.

## What can go wrong

### Failures

- **A check-in is not saved.** The page says so and keeps the IDs that were picked, as before.
- **Another admin was first.** The page says so and loads the list again. A pass stays open with the reason.
- **The backend refuses a logbook visit.** The form goes to the step of the first problem and keeps the rest.

### Misuse and abuse

- **Checking in without looking at the IDs.** The button stays off until every person has an ID type and the name was matched. The backend checks the number too, as before.
- **Approving the wrong one.** There is no Approve in the list any more. It is on what was opened.

### Permissions

- As before. The gate log of the support view still loads once, because each look is recorded.

### Resident privacy

- The list of join requests has no email address any more. It shows on the card that was opened.
- The guard still saves the type of an ID only. The page says so where it is picked.
- The page of a guard keeps nothing on the phone.

### Edge cases

- **One gate, or many.** With one there is no choice. With up to five they stand side by side. More are a list.
- **A visit that goes on after midnight.** The time has its day when that is another day than the log is about.
- **No day after today.** That button is off.
