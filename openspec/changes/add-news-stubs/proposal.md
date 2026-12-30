# Proposal: Notifications as gate stubs (add-news-stubs)

## Why

The Notifications page is a list of sentences with a thin colored bar. The time comes last, and everything before today is in one group called Earlier. On December 30, 2026 Mark asked for a better page, tried a page of samples and approved it.

## Who it is for

Members, HOA Admins and Estate Admins.

## What Changes

- Each notification is a stub, like the ones on the Passes page: the time on the stub, then who it was and where, then a stamp with what happened.
- What went wrong has a red edge: a refused visitor, a rejected or expired pass, and scanning that was paused.
- They are grouped by day: Today, Yesterday, and the date before that.
- One column on every screen.

## Out of scope

- New notifications, and who gets which.
- Marking notifications as read. The emails.

## Capabilities

### New Capabilities

- `app/notifications-page`: how the notifications look and how they are grouped.

### Modified Capabilities

None. What is told to whom stays as `gate-pass/passes` and `gate-pass/gate-check` say. A screen reader still reads a sentence.

## What can go wrong

### Failures

- **The list doesn't load.** The page says so with a way to try again, as before.

### Misuse and abuse

- None that is new.

### Permissions

- As before: the backend gives each person only their own notifications.

### Resident privacy

- A stub shows what the sentence showed: the visitor, the gate, how many people, and the reason of a refusal.

### Edge cases

- **The visitor's details were erased.** The stub says "Your visitor".
- **A phone in another time zone.** Days and times are those of the HOA.
- **A day that goes on to the next page** has its name there again.
- **Paused scanning** is about no pass, so that stub opens nothing and has no arrow.
- **A long name** goes on to the next line, also on a phone of 320.
