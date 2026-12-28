# Proposal: Add authentication and HOA membership (add-auth)

## Why

hoa-hub is a SaaS app that many HOAs will share, and every planned feature (manual payments, the map, gate pass QR codes) needs to know who is using the site, which HOA and lot they belong to, and what their role allows. Without that, one HOA's residents could see another HOA's data, or a stranger could claim a house. Auth is the first feature, so it has to come first.

## Who it is for

| Role | Who they are | How they get an account |
| --- | --- | --- |
| **Product Owner** | The hoa-hub platform team. Sets up HOAs and helps with support. | Created by hand by the team. No sign-up page. |
| **HOA Admin** | Board members or managers who run one HOA on hoa-hub. | Invited by email: the first admin by a Product Owner, later admins by an existing HOA Admin. |
| **HOA Member** | Residents: owners and tenants of a lot. | Sign up through their HOA's join link, then wait for their HOA Admin to approve them. |
| **Security** | Guards at the HOA gate. | Invited by an HOA Admin only. |

## What Changes

- Product Owners can create an HOA and invite its first HOA Admin.
- HOA Admins can keep a list of their HOA's lots, so residents pick a real lot instead of typing one.
- Each HOA gets a join link. Residents sign up through it with email and password or with Google, choose their lot and say whether they are an owner or a tenant.
- New members can't see any household or HOA data until their HOA Admin approves them.
- HOA Admins can invite Security guards and other HOA Admins, and remove anyone from their HOA.
- Sign-in with email and password (verified email) or Google, with "forgot password", lockout after repeated wrong passwords, and session time limits by role.
- Removing someone signs them out everywhere at once and locks their account. Their history stays, and their personal details can be erased on request.
- An audit trail of account events (approvals, removals, role changes, lockouts, password resets) for each HOA.

## Out of scope

- A second sign-in step (authenticator app codes). Planned as a later change.
- One person belonging to more than one HOA. Each account belongs to exactly one HOA for now; the design must not block adding this later.
- Sign-in by SMS code or magic link.
- A resident directory or neighbour list. Members can't see each other's details.
- Payments, the map, gate pass QR codes and their permissions. Those changes will build on the roles defined here.
- HOA subscription billing and self-service HOA sign-up for the SaaS.
- Choosing the tech stack. The design describes approaches, not libraries.

## Capabilities

### New Capabilities

- `auth/sign-in`: how people prove who they are: email and password, Google, email verification, password rules, lockout, password reset and sessions.
- `auth/membership`: which HOA, lot and role each account has: HOA setup, invitations, join-link sign-up, admin approval, removal, data isolation between HOAs, privacy and the audit trail.

### Modified Capabilities

None. There are no existing specs yet.

## What can go wrong

Each item says how the change handles it, or marks it as an accepted risk. The design explains the "how" for each one.

### Failures

- **Email service is down or slow** (verification, invite, reset or alert emails don't arrive): the person is told the email couldn't be sent and can resend it, at most once a minute. Nobody is let in without a verified email. Handled.
- **Google sign-in is down**: email and password sign-in still works. Handled.
- **Database or network fails halfway through sign-up or approval**: each step either completes fully or not at all, so there are no half-created accounts or half-approved members. Handled.
- **Double clicks and retries** (signing up twice, approving twice): repeating the same action has no extra effect. An email address can only have one account. Handled.

### Bad input

- Empty, too long or badly formatted names and emails are rejected with a clear message. Handled.
- Weak passwords: at least 10 characters, and common passwords are rejected. Handled.
- A lot that doesn't exist: residents pick from the HOA's lot list instead of typing it. Handled.
- An expired, used or tampered join link, invite link, verification link or reset link is rejected. Handled.

### Misuse and abuse

- **Password guessing**: after 5 wrong passwords the account waits 15 minutes and the owner gets an alert email. Handled.
- **Finding out who lives there**: sign-in, sign-up and reset messages never reveal whether an email has an account. Handled.
- **A stranger claiming a house**: new members see nothing until their HOA Admin approves them, and the admin sees how many members a lot already has. Handled.
- **A leaked join link**: it only lets people request to join, and the HOA Admin can replace it with a new link at any time. Handled.
- **Spam sign-ups**: sign-up and email sending are rate-limited. Pending requests expire after 30 days. Handled.
- **A malicious or careless HOA Admin**: every approval, removal and role change is in the audit trail with who did it and when. Accepted risk: an admin can still misuse their own HOA's access; the board is responsible for choosing admins.

### Permissions (who must NOT be able to do this)

- An HOA Admin of one HOA must not see, approve, invite or remove anyone in another HOA. Handled, with tests.
- A Member must not approve members, invite people, change roles or see other households' details. Handled, with tests.
- Security must not see member details beyond name and lot, and only when checking a gate pass (the gate pass change will use this). Handled.
- A pending, removed or locked account must not see any HOA data. Handled, with tests.
- Nobody can make themselves a Product Owner or an HOA Admin through sign-up. Handled.
- The last HOA Admin of an HOA can't be removed; a Product Owner must appoint another first. Handled.
- **Accepted risk:** without a second sign-in step, a stolen admin password exposes that one HOA. Mitigated by lockout, alert emails, a 12-hour idle sign-out for admins and the audit trail. Authenticator codes are a planned later change.

### Resident privacy

- We collect only full name, email, lot, owner or tenant, and an optional phone number.
- The person and their HOA Admins can see these details. Product Owners only for support. Security only name and lot at the gate. Members can't see each other.
- Passwords are never stored in readable form. Emails, passwords, reset links and session tokens never appear in logs or page addresses.
- Removed accounts are locked, not deleted, so HOA history stays correct. On request, the person's name, email and phone are erased and the account shows as "former resident".

### Edge cases

- **Several people in one lot** (spouses, adult children, tenants): allowed, each approved separately.
- **A house is sold or a tenant moves out**: the HOA Admin removes those accounts. They are signed out at once.
- **Someone who was removed comes back**: they ask to join the same HOA again with the same email, or an admin invites them again. An HOA Admin decides, and sees that they were removed before. (Added on 2026-12-28, decided by Mark.)
- **An admin never approves someone**: pending requests show on the admin dashboard, the admin gets a reminder after 3 days, and the request expires after 30 days.
- **An HOA with zero lots or thousands of lots**: the lot list must be searchable, and sign-up says "your HOA hasn't set up lots yet" when it's empty.
- **Two admins acting on the same request at once**: only the first decision counts; the second admin sees that it was already handled.
- **Someone with a Google account and a password account using the same email**: there is only one account per email; signing in with Google uses the existing account once the email is verified by Google.
- **One person in two HOAs**: not supported yet (accepted risk). They're told the email already has an account.

## Grill log

The `/grill` session was run with Mark on 2026-12-09. Items marked ★ were defaults filled in by the agent at the end of the session and accepted by Mark.

**Decisions**

- Who: a SaaS app with many HOAs. Roles: Product Owner, HOA Admin, HOA Member, Security.
- Accounts: Product Owners are created by hand. Product Owners invite each HOA's first admin. HOA Admins invite Security. Members sign up through their HOA's join link and wait for that HOA's admin to approve them.
- Tenancy: each account belongs to exactly one HOA. No HOA can see another's data.
- Sign-in: email and password (verified email) plus Google. Google sign-ups still need the join link and approval.
- Passwords: at least 10 characters, common ones rejected. 5 wrong tries means a 15-minute wait and an alert email. Errors never reveal whether an email exists. Reset links last 1 hour and work once.
- Households: several accounts per lot, marked owner or tenant. Lots are picked from the HOA's list. The admin is warned when a lot already has members.
- Leaving: a removed account is signed out everywhere at once and locked, not deleted. On request, personal details are erased and it shows as "former resident".
- Privacy: we collect name, email, lot, owner or tenant, and an optional phone. The person and their HOA Admins can see it, Product Owners only for support, Security only name and lot at the gate. No neighbour list. No personal data in logs or URLs.
- Stuck cases: a resend button (once a minute) when email is down. Email sign-in still works when Google is down. Pending requests get a reminder at 3 days and expire at 30. The last HOA Admin can't be removed.
- ★ Sessions: members stay signed in for 30 days. Admins and Product Owners are signed out after 12 hours idle. Changing a password signs out other devices.
- ★ Audit trail: approvals, rejections, removals, role changes, lockouts and password resets are recorded with who did it and when, visible to that HOA's admins.
- ★ Testing: every failure case becomes an automated test, including "an admin of HOA A cannot see or approve a member of HOA B".

**Open risks**

- No second sign-in step for admins yet, so a stolen admin password exposes one HOA. Planned for later.
- One person in two HOAs isn't supported yet. Planned for later.
- The tech stack isn't chosen, so the design names approaches, not specific libraries.

**Assumptions added while writing (please check in review)**

- HOA Admins can invite other HOA Admins, not only Product Owners.
- HOA Admins keep the lot list themselves (add, rename, retire lots).
- An HOA Admin can replace a leaked join link.
- Verification links expire after 24 hours, invite links after 7 days.
- More than 10 sign-ups an hour from one network address are refused for a while.
- Names are limited to 100 characters.
- Security guards stay signed in for 30 days like members. If guards share a gate device, a shorter limit may be better.

## Impact

- This is the first feature, so there is no existing code to change. It adds the HOA, lot, account and audit data that later changes (payments, map, gate pass) will build on.
- New external services: an email sending service and Google sign-in. Both need secrets that must stay out of the repo.
- Every later feature must check the user's HOA and role on each request, following the rules in `auth/membership`.
