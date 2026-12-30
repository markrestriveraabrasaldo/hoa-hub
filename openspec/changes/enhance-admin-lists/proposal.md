# Proposal: Lots, Members, Guards and gates and the Audit trail (enhance-admin-lists)

## Why

These four pages were long lists with buttons on every row. A form to add something was always open, and an admin scrolled past all of it to reach the next part. On December 30, 2026 Mark asked for something better, tried two pages of samples, and chose the second.

## Who it is for

HOA Admins, and Estate Admins for the gates, the people and the audit trail.

## What Changes

- **Press to open.** A row, a lot or a gate has no buttons. Pressing it opens what can be done with it: from below on a phone, beside the list on a wide screen. A form to add something opens only when its button is pressed.
- **Lots** are drawn phase by phase like a site plan, with their numbers. Those that still need a phase come first. Removing a lot asks first.
- **Members** stand lot by lot under their phase, and those who were removed have a tab of their own. A person opens as an ID card.
- **Guards and gates** has the tabs Gates, People and Invites. A gate is a card with a drawing, what it covers and who works there. An invite is a letter with a stamp.
- **The audit trail** is a logbook with a calendar leaf for each day. A refusal and a locked sign-in have a red edge.
- The backend keeps the lots and the people of one phase together, also over pages, and says which phase a person's lot is in.

## Out of scope

- Anything new to do on these pages. They do what they did.
- Looking for a person, or for one kind of audit entry.

## Capabilities

### New Capabilities

- `app/admin-lists`: how an HOA Admin and an Estate Admin read and change these four lists.

### Modified Capabilities

- None. What each list holds and who may see it is as it was (`add-auth`, `add-gate-pass`).

## What can go wrong

### Failures

- **Saving or removing fails.** What is open stays open and says why.
- **The phases can't be loaded.** The list says so and can be tried again. It never shows lots under the wrong name.

### Misuse and abuse

- **A wrong press on Owner or Tenant.** It is saved at once, as before with its button. Pressing the other one puts it back, and the audit trail has both.

### Permissions

- As before. The phase of a person's lot goes only to those who can already see that person's lot, email and phone.

### Resident privacy

- A person's email and phone are no longer in the list, only on the card of the person who was pressed.
- When details are erased, the old name is nowhere on the page.

### Edge cases

- **A lot that goes by a name**, such as "Corner lot", gets a wider place with the whole name.
- **A lot whose name says another phase than it is in** keeps its whole name.
- **An HOA with one village and no phases** has one sheet, and nothing "needs a phase".
- **A phase that goes on over the page** has its name again on the next page.
- **More than 50 gates.** The People tab then leaves out who works where, because it would only know a part.
