# Proposal: Find a member by name (find-members)

## Why

The Members page shows 50 people at a time, lot by lot. In a village of some hundred homes an HOA Admin turned the pages to find one person, while lots and dues already have a search. On January 2, 2027 Mark saw a sample and said to build it.

## Who it is for

HOA Admins, on a phone or a computer.

## What Changes

- The Residents and Removed tabs of the Members page have the field "Find a person". It finds people by any part of their name or lot. Every word must be there, so "ana 2" finds Ana Reyes of Lot 2.
- The backend searches, so it finds people on every page of the list.

## Out of scope

- Searching by email or phone number.
- A search in the list of guards and admins, which is short.
- Any search for members or guards.

## Capabilities

### Modified Capabilities

- `app/admin-lists`: a search in the lists of people.

## What can go wrong

### Failures

- **The search fails.** The page says so and offers to try again, as for the list itself.

### Misuse and abuse

- **Someone without the right asks the backend directly.** It answers only the admins who can already open the list.

### Permissions

- As before. The search looks only through the list that the admin can already see, in their own HOA.

### Resident privacy

- A person whose details were erased can't be found by their old name.
- The backend does not log or audit what was typed.

### Edge cases

- **Signs such as % or _** are searched for as they are.
- **A person is open while the admin types on.** They close when they are not in the list any more.
