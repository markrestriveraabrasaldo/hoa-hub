# Proposal: Bottom tabs for admins (add-admin-tabs)

## Why

On a phone, an admin's menu was one row that slides sideways. Three or four of the ten pages of an HOA Admin were in view, and nothing said there were more. Sign out stood out more than the menu. On a computer, Sign out was at the very end of the page: on a long audit trail it was four screens down, and the menu scrolled away too. Mark raised both on December 30, 2026, compared four designs and picked "B. Bottom tabs".

## Who it is for

HOA Admins, Estate Admins and Product Owners on a phone. On a computer, everyone who is signed in.

## What Changes

- On a phone, an admin has bottom tabs, like members and guards. The pages they open most have a tab: Join requests, Payments, Gate passes and Map for an HOA Admin, Gates and guards and Gate log for an Estate Admin, and both pages of a Product Owner.
- The last tab, More, opens the other pages and Sign out.
- On a computer, the side menu stays in view while the page scrolls.

## Out of scope

- What anyone can see or do. No page, right or address changes.
- Numbers on the tabs, such as how many requests wait.
- The phone screens of members and guards.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app/navigation`: the menu of each role.

## What can go wrong

### Failures

- **Sign out fails**, such as without a connection. The message shows beside the button, inside More, as it did in the header.

### Misuse and abuse

- **A press beside the open sheet** closes it and does not reach the page under it, so it can't press Remove or Approve by mistake.

### Permissions

- The menu only leads to addresses the role already had. The backend still checks every request.

### Resident privacy

- The menu holds names of pages only.

### Edge cases

- **The page has no tab of its own.** More is marked, and the page is marked inside it.
- **A low window.** The side menu and the sheet scroll by themselves.
- **Something is brought into view**, such as a field reached with Tab. It stops above the tabs, not under them.
- **A keyboard or a screen reader.** More says whether it is open, its pages come right after it, and Escape closes it.
