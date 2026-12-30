# Proposal: A date picker, and gate passes for residents (enhance-gate-passes)

## Why

Dates were typed into the browser's own field, which looks and works differently on every phone and let people pick days that were then refused. Making a pass was one long form, and the page of a pass had everything on it at once. On December 30, 2026 Mark tried samples of every page that was left, chose the first version of them, asked for a real date picker on every date, and said to build it.

This is the first of three pull requests. The guard's pages, the approvals and the gate log come next, then joining, signing in and the Product Owner's pages.

## Who it is for

The date picker is for everyone who fills in a date. The pass pages are for HOA Members, and for HOA Admins who open or make a pass for a lot.

## What Changes

- **One date picker** on every date: the start and end of a pass, the date paid, the due date of a charge, the day of the gate log and the times of a logbook visit. Days that would be refused can't be pressed.
- **A new pass in three steps**: the visitor, the visit, anything else. The ticket fills in above them.
- **The list of passes** has the next visitor as a ticket on top, and the others after it.
- **The page of a pass** is the ticket, the button to share it, and three lines that open: the visit, what the visitor sees, and changing or cancelling.

## Out of scope

- New rules for passes. How far ahead, how long and how many is as it was, and the backend still checks all of it.
- Remembering visitors who come often.
- The new look of the gate log and the logbook. Here they only get the date picker.

## Capabilities

### New Capabilities

- `app/date-picker`: how a date, or a start and an end, is picked.
- `app/resident-passes`: how a member makes, finds and opens a pass.

### Modified Capabilities

- None. What a pass is and who may do what is as it was (`add-gate-pass`).

## What can go wrong

### Failures

- **The backend refuses a pass.** The form goes to the step of the first problem and says it there. What was typed in the other steps is kept.
- **The start has passed** while someone was filling in the form. The backend says so at Starts.

### Misuse and abuse

- **Sending a date that can't be pressed.** The backend checks every date, as before. The calendar only helps.

### Permissions

- As before. The link for the visitor shows only to those who could already see it.

### Resident privacy

- The note and the times at the gates open only when asked for, and are no longer in view of someone looking along.

### Edge cases

- **A pass that starts late in the day.** The end may be on the next day.
- **A new start after the end.** The end moves along with it.
- **Changing from several days to one visit.** An end that is now too late moves to a day after the start.
- **After check-in** only people can be added, so the line says "Add people".
