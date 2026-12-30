# Proposal: Who to contact at the HOA, and payment news in the bell (add-hoa-contact-and-payment-news)

## Why

The app often says "tell your HOA Admin", and never says how. Someone who waits to be approved has nobody to ask at all. And the bell only knows about visitors: news about a payment comes only by email, which is easy to miss, and nothing shows that there is something new. On December 31, 2026 Mark looked at samples of both and said to build them, without anything that may not work.

## Who it is for

Residents and guards of an HOA, people who asked to join one, and HOA Admins. The number of new notifications is also for Estate Admins.

## What Changes

- **HOA office** on the Account page of residents and guards, and on the page of someone who is not let in yet: a phone number to call, an email address to write to, the office hours and the place.
- **Contact details**, a new page of the HOA Admin, to fill these in and see what residents will see.
- **The bell** also has payment news: approved, rejected, reversed, a refund that was sent or reversed, and bills that are overdue. It is what members are already emailed.
- **A number** on the bell and in the menu says how many notifications are new. Opening the list clears it.

## Out of scope

- "Open now". The app does not know about holidays, so it could be wrong. It shows the hours only.
- Push notifications on the phone.
- News in the bell that is not emailed today, such as a member who asks for a refund. The number at Payments counts that.
- More than one phone number or office.

## Capabilities

### New Capabilities

- `app/hoa-contact`: how residents reach their HOA, and who can change that.
- `app/payment-news`: payment news in the app, and what counts as new.

### Modified Capabilities

- None. When an email about a payment is sent stays in `add-manual-payment`.

## What can go wrong

### Failures

- **A computer has no app for calls or email.** Call and Email then do nothing, so each has a button to copy it.
- **The contact details do not load.** The page says so in that place, with a button to try again. The rest of the page works.
- **The number does not load.** The bell is there without one.
- **The old notifications.** What came in before this change counts as seen, so nobody starts with a large number.

### Misuse and abuse

- **A wrong number.** Only an HOA Admin can change the details, and each change is in the audit trail.

### Permissions

- Reading the contact details: everyone who is in the HOA, and whoever asked to join it, for that HOA only. Changing them: its HOA Admins.
- Notifications: each person sees and clears only their own.

### Resident privacy

- The page asks the admin for the number of the office, not their own.
- The audit trail says that the details changed, not what they were, because a number can be someone's own.
- The bell never says why a payment was rejected or reversed. That is on the page of the payment.
