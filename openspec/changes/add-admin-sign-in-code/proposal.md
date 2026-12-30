# Proposal: A sign-in code for admins (add-admin-sign-in-code)

## Why

An admin sees the names, homes and payments of a whole village. Today a stolen or guessed password is enough to see it all. On December 31, 2026 Mark looked at samples of a second step and said to build it, without anything that may not work on every phone.

## Who it is for

HOA Admins, Estate Admins and Product Owners. Residents and guards sign in as before.

## What Changes

- **Setting up**: an admin who has no sign-in code sets one up before anything else opens. They add the account to a free authenticator app, by scanning a QR code or by copying a key, and type the code it shows.
- **Backup codes**: 8 of them, shown once. Each lets the person in once without their phone.
- **Signing in**: after the password or Google, the app asks for the code. "Don't ask again here for 30 days" remembers this browser.
- **Account page**: how many backup codes are left, new backup codes, and moving to a new phone. Each needs a code first.
- **Help for someone who lost everything**: a Product Owner turns off the code of an admin, who then sets it up again.

## Out of scope

- A button that opens the authenticator app. It does not work on every phone.
- Codes by SMS or email, and passkeys.
- A sign-in code for residents and guards.
- Turning the code off for good. Every admin has one.

## Capabilities

### New Capabilities

- `auth/sign-in-code`: the second step of an admin's sign-in, and how to get back in without the phone.

### Modified Capabilities

- None. Passwords, Google sign-in, sessions and lockouts stay as `add-auth` says. This comes after them.

## What can go wrong

### Failures

- **The phone is lost.** A backup code works instead. Without those either, a Product Owner turns the code off.
- **The only Product Owner loses both.** `docs/HOSTING.md` says how to clear the code in the database.
- **The phone's clock is a little off.** The code before and the one after count too.
- **The page loads again halfway through setting up**, as phones do after a visit to another app. It shows the same key.
- **`AUTH_SECRET` changes.** The codes can no longer be checked. Each has to be set up again.

### Misuse and abuse

- **Guessing.** Five wrong codes in a row lock the codes of that account for 15 minutes, and the person gets an email.
- **A code seen over the shoulder.** Each code works once.
- **Someone who knows the password and sets it up first.** The person gets an email when a code is set up. This risk is there once, before the first setup.
- **Someone who pretends to be an admin and asks for the code to be turned off.** The page tells the Product Owner to call the admin first. It is in the audit trail, the admin gets an email, and the password is still needed.
- **A stolen copy of the database.** The keys are encrypted and the backup codes are hashed, with a secret that is not in the database.

### Permissions

- The server refuses every request of an admin who has not typed the code, other than setting up, typing the code, asking who is signed in and signing out.
- Everyone manages only their own code. Turning off someone else's is for Product Owners, and never for their own.

### Resident privacy

- No key, code or backup code is ever logged, emailed or put in the audit trail.
