# Proposal: Who you are signed in as (add-sign-in-details)

## Why

Someone who is signed in could not see which account they are using. Product Owners, HOA Admins and Estate Admins had no page about themselves at all, and nobody could see whether they sign in with Google or with a password. On December 31, 2026 Mark asked for this, looked at samples, chose "Name in the menu, Account page" with initials at the top on a phone, and said to build it.

## Who it is for

Everyone who signs in.

## What Changes

- **The menu** of Product Owners, HOA Admins and Estate Admins has the person's name and email above Sign out. On a phone it is under More.
- **The top bar on a phone** has a small badge with their initials, which opens their account. A wide screen has no badge, because the name is always in view there.
- **The account page** is there for every role. Its new part "How you sign in" says whether Google and a password are on.
- **The password** can be changed from the account page. The backend could do this already, but the app had no form for it. An account with no password gets a link by email to set a first one, the same link as after "Forgot password".

## Out of scope

- Changing your own name, email or phone number.
- Turning Google off for an account.
- A list of the phones and computers where someone is signed in.
- Which way was used for the current session. The app does not store it.

## Capabilities

### New Capabilities

- `app/sign-in-details`: who you are signed in as, how you sign in, and changing the password.

### Modified Capabilities

- None. The rules for passwords, sessions and lockout stay in `add-auth`.

## What can go wrong

### Failures

- **The details do not load.** The menu still leads to the account page, and that page says what is wrong with a way to try again.
- **The email with the link does not arrive.** The person can ask again after a minute, as with "Forgot password".

### Misuse and abuse

- **A phone left unlocked.** Changing the password needs the current one. Wrong tries count towards the same lockout as at sign-in.
- **Adding a password to someone's Google-only account from their unlocked phone.** The link goes to their email, so an unlocked app alone is not enough.

### Permissions

- The backend answers only about the account of the session. Nobody can ask about someone else's.

### Resident privacy

- The answer says which ways are set up. It never has the password hash or Google's id for the person.
- Admins see a resident's name, email and mobile as before, and not how they sign in. The account page says so.
