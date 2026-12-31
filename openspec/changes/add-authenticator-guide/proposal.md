# Proposal: A guide for the authenticator app (add-authenticator-guide)

## Why

The step where an admin adds the account to an authenticator app showed a QR code and a key, each with one short line. It did not say which of the two is for whom, or what to press in the authenticator app. On December 31, 2026 Mark set up his own code on the test site and had to ask how to scan the QR code, how to use the key, and whether a key that pastes as one line is right. He asked for a guide for both, saw a sample and said to build it.

## Who it is for

HOA Admins, Estate Admins and Product Owners, the first time they sign in and when they move their sign-in code to a new phone.

## What Changes

- **Two tabs**, "Scan the QR code" and "Use the key". Each has its own numbered steps, which name what to press in the authenticator app. Only the steps of the picked tab are shown.
- **Which tab is open first**: the key on a phone, because a phone cannot scan its own screen, and the QR code on a computer.
- **A note under the QR code** for someone who has the authenticator app on the same phone, with a way to the key.
- **An example** on the step where the code is typed, of how the account looks in an authenticator app, and a hint that the numbers change.

## Out of scope

- The name that the authenticator app shows after a scan. It stays the address of the site, as `add-admin-sign-in-code` made it.
- The page where the code is typed at a later sign-in. It stays as it is.
- Steps for each authenticator app on its own. The words follow Google Authenticator, and the step for the key gives the other common name.

## Capabilities

### New Capabilities

- `auth/sign-in-code-guide`: what the setup tells an admin to do in their authenticator app.

### Modified Capabilities

- None. What is asked, checked and stored stays as `auth/sign-in-code` in `add-admin-sign-in-code` says.

## What can go wrong

### Failures

- **An authenticator app uses other words.** The steps give the two common names for typing a key, and the tab says what the step is for.
- **A phone that is turned sideways, or a small computer window.** The other tab is one press away.
- **Someone types the numbers of the example.** It says that it is an example, and a wrong code is refused as before.
