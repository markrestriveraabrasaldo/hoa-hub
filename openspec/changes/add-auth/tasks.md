# Tasks: add-auth

Before any of these start, the team must pick the tech stack and fill in the Stack and Commands sections of `AGENTS.md`. Every task that changes behaviour includes its tests, including the negative scenarios from the specs.

## 1. Foundation

- [x] 1.1 Choose and install an auth library, a password hashing library and an email service client for the chosen stack; verify the app starts and the test runner runs an empty test
- [x] 1.2 Create the `Hoa`, `Lot`, `Account`, `Membership`, session, link-token and audit tables (design Decision 1); verify migrations run on an empty database and the unique email and one-active-membership constraints reject duplicates in a test
- [x] 1.3 Add a fake email sender for tests and a log helper that masks emails, passwords and tokens; verify with a test that a masked log line contains no email address or token
- [x] 1.4 Add fake seed data (two HOAs, a few lots and accounts per role, all fictional); verify the seed script runs and contains no real resident data

## 2. HOA scoping and roles

- [x] 2.1 Build the shared HOA-scoped data access layer (Decision 2); verify with tests that records from another HOA come back as "not found"
- [x] 2.2 Add server-side role checks for Product Owner, HOA Admin, HOA Member and Security (Decision 3); verify with tests that members and guards are refused admin actions, and pending, removed or locked accounts are refused all HOA data

## 3. Sign-in

- [x] 3.1 Implement password rules and hashing; verify tests for the 10-character minimum, common-password rejection and no readable password in storage
- [x] 3.2 Implement email and password sign-in with server-side sessions in secure cookies; verify tests for correct sign-in, the identical message for wrong password and unknown email, unverified email and removed account
- [x] 3.3 Implement lockout after 5 wrong passwords with the alert email and audit entry; verify tests for the fifth wrong try, correct password during lockout, unknown-email lockout looking the same, and the count resetting after success
- [x] 3.4 Implement email verification and resend; verify tests for valid, used and expired links, email service failure and resending within a minute
- [x] 3.5 Implement password reset; verify tests for a valid reset ending other sessions, unknown email, expired, used and altered links, and another user's link
- [x] 3.5a Say at once that a reset link no longer works, and let the tab that asked for a link say when it is done (Mark, December 30, 2026); verify tests for used, expired and altered links and for both waiting pages
- [x] 3.6 Implement session limits by role and sign-out on password change; verify tests for the 30-day member session, the 12-hour admin idle limit and the password-change sign-out
- [x] 3.7 Implement Google sign-in (Decision 5); verify tests with a faked Google response for matching an existing account, no account without a join link, Google unavailable and an unverified Google email

## 4. HOA setup and invitations

- [x] 4.1 Implement Product Owner HOA creation and first-admin invite; verify tests that only Product Owners can create an HOA and that extra role fields in sign-up or invite forms are ignored
- [x] 4.1a Lead a Product Owner through the setup (Mark, December 30, 2026): estates and villages first in the menu, a note when no village is free, HOAs in name order, a way to see who the HOA Admins are, and a "Done." message when a form closes; verify tests for each
- [x] 4.1b Let a Product Owner delete an HOA that nobody ever joined (Mark, December 30, 2026); verify tests for its area being free again, its links no longer working, and an HOA with a person, a lot or a map being refused
- [x] 4.2 Implement admin invites for HOA Admins and Security; verify tests for accepting within 7 days, expired and used invites, members and guards being refused, and email failure with resend
- [x] 4.3 Implement the lot list for HOA Admins and the searchable lot picker; verify tests that residents only see their HOA's lots, an empty list blocks sign-up, and a lot from another HOA is rejected

## 5. Member sign-up and approval

- [x] 5.1 Implement join links, including regenerating a join link; verify tests for a valid sign-up, invalid details, double submit, an unknown or replaced link, the sign-up rate limit, and the same email joining a second HOA
- [x] 5.2 Implement the pending page and admin approve/reject with the lot's member count; verify tests for pending members seeing nothing, approve, reject, two admins at once, members being refused, and an admin of HOA A refused on HOA B's request
- [x] 5.3 Implement the 3-day reminder and 30-day expiry for pending requests; verify tests with a controlled clock for both
- [x] 5.4 Implement admin changes to owner or tenant status; verify a test that a member cannot change their own status

## 6. Leaving and privacy

- [x] 6.1 Implement removal with instant sign-out and the last-admin rule; verify tests for removal ending sessions, a removed user's open page being refused, history keeping the name, the last admin being protected and members being refused
- [x] 6.2 Implement erasure of a removed person's details; verify tests that history shows "former resident" and that erasing an active account is refused
- [x] 6.3 Implement profile views by role: own profile, admin view, Security name-and-lot view, audited Product Owner support view; verify tests that a member viewing a neighbour gets "not found" and that support access is recorded
- [x] 6.4 Let a removed person come back to the same HOA with the same email; verify tests that a new approval or invite is needed, that history keeps the old name, that another HOA can't take them and that the admin sees "removed before"

## 7. Audit trail

- [x] 7.1 Implement the append-only audit trail and the admin audit view; verify tests that each listed event is recorded, an admin can't see another HOA's trail and entries can't be edited or deleted

## 8. Integration check

- [x] 8.1 Run an end-to-end check across two seeded HOAs: a resident signs up, is approved, signs in, is removed and is signed out, while every attempt from HOA A to reach HOA B fails; verify the full test suite and lint pass and report the real output

## Workflow follow-up

- After the proposal PR is approved, create one beads epic `add-auth` and one bead per task above.
- Build with `/openspec-apply-change add-auth` in Implementation PRs reviewed by a teammate.
- After the code is merged, archive with `/openspec-archive-change add-auth`.
