# Proposal: Joining, the Product Owner's pages and the account (enhance-joining-and-owner)

## Why

Joining was one long form that asked for a lot, a phone number and a password on the same page. A Product Owner found everything about an HOA stacked under each other, and looked at its people as rows of details. On December 30, 2026 Mark tried samples of every page that was left, chose the first version of them, and said to build it.

This is the last of three pull requests. The ones before it are `enhance-gate-passes` and `enhance-gate-and-approvals`.

## Who it is for

Anyone who signs in, residents who join, people who were invited, Product Owners, and everyone who looks at their own account.

## What Changes

- **Signing in** has the gate of the opening screen above the form. What the app says about an email it sent, and an invite, is a letter.
- **Joining** has three steps: your home, about you, how you sign in. The picked lot shows as its number plate.
- **HOAs** are folders with the estate on the tab. Pressing one opens it beside the list, with a line for each thing to do.
- **Creating an HOA** has three steps: its name, what it looks after, its first admin.
- **The support view** has the people in groups, and a person opens as their card. Payments are slips.
- **The account** is the person's card. A guard's card says which gates they work at.

## Out of scope

- New rules. Who may do what, what is saved and what is recorded is as it was.
- The name of the app and its logo, which are not decided.
- Changing your own name, phone number or password from the account page.

## Capabilities

### New Capabilities

- `app/joining`: signing in, joining an HOA and accepting an invite.
- `app/product-owner`: the HOAs, creating one, and the support view.
- `app/account`: what the app knows about you.

### Modified Capabilities

- None. The rules stay in `add-auth`.

## What can go wrong

### Failures

- **The backend refuses a field.** The form goes to the first step with a problem and keeps the rest.
- **The email of an invite was not sent.** The HOA that opens says so, with a button to send it again, as before.
- **The gates of a guard do not load.** The card shows without them.

### Misuse and abuse

- **Guessing who has an account.** The letter after "Forgot password" says the same for every email, as before.
- **Joining as someone else.** The steps change nothing: an HOA Admin still approves each person.

### Permissions

- The list of HOAs has the name of each HOA's estate. Only a Product Owner can ask for that list, and they set the estates up.

### Resident privacy

- Opening a person in the support view shows no email or phone number yet. The button that does says that it is recorded, and each look loads once.
- Someone whose details were erased has nothing to open.

### Edge cases

- **An HOA without an area in an estate.** Its folder says "No estate".
- **An HOA with areas in two estates.** Its folder has both.
- **A link to one HOA.** It opens over the list, also when the HOA is on another page of the list.
- **Joining with Google.** Google gives the name, so the page says so where it asks for one.
