# Proposal: Long passes for household staff (add-household-staff-passes)

## Why

A helper, a driver or a nanny comes nearly every day. A gate pass lasts at most 7 days, so a resident has to make a new one every week, and the guard gets a new code each time. On December 31, 2026 Mark saw a sample of a pass that works for months, asked to leave out what may not work on every phone, and said to build it.

## Who it is for

HOA Members with household staff, the HOA Admin who approves the pass, and the guards at the gates.

## What Changes

- **A fifth type of pass, Household staff.** The resident gives a name, the days of the week, the hours, and how long: 1, 3 or 6 months. It has one QR code for the whole time.
- **An HOA Admin approves it once.** It always waits for that, in every HOA, like a construction pass.
- **The guard sees whether today is a work day**, checks an ID every day, and lets the person in once a day.
- **The resident can pause it and turn it on again, or stop it.** An HOA Admin can stop it.
- **"Days they came"** on the page of the pass: each day, with when they came in and left.
- **It stops by itself** when the resident who made it leaves the HOA.

## Out of scope

- Changing the days or hours of a pass. Stop it and make a new one, so that an admin sees every change.
- Hours that go past midnight, and other hours on some days.
- Passes for contractors that work for months.
- An ID card or a photo of the person.

## Capabilities

### New Capabilities

- `gate-pass/household-staff`: a pass that works on some days of the week, for months.

### Modified Capabilities

- None. The other types of passes work as they did (`add-gate-pass`).

## What can go wrong

### Failures

- **An admin takes days to approve.** The pass can still be approved until its last day. It does not end as "Not approved" at its start, like the others.
- **Someone is still inside after their hours, or when the pass is paused or stopped.** The guard can always check them out.
- **Nobody checked them out yesterday.** They can come in today, and yesterday says "not recorded".

### Misuse and abuse

- **A pass for household staff to get around the 7 days.** An admin approves every one, sees the days, hours and last day first, and can stop it later.
- **The QR code is given to someone else.** The guard checks an ID against the name every day.
- **Sending it through the form for visitors.** The backend refuses the type there.

### Permissions

- A member makes one only for their own lot. Only the person who made it can pause it. That person and an HOA Admin can stop it.
- A guard sees the days, the hours and the last day, and nothing about pausing or who made it.

### Resident privacy

- The days someone works at a house say when people are home. Only the lot, its HOA's admins, and the guard who scans the pass see them.
- When staff come and go is shown in the app and not sent by email, so it does not pile up in a mailbox.
- The name is erased like that of any visitor, 90 days after the pass ends.
