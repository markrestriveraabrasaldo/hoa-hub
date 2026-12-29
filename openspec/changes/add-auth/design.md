# Design: add-auth

## Context

There is no app code yet and the tech stack is not chosen (see `AGENTS.md`). This design therefore picks approaches, not libraries. Whoever picks the stack should choose a well-maintained auth library or service that supports everything below, rather than writing password hashing or OAuth by hand.

See `proposal.md` for why, who it is for, and what is out of scope. The behaviour is defined in `specs/auth/sign-in/spec.md` and `specs/auth/membership/spec.md`.

## Goals / Non-Goals

**Goals:**

- One account model that every later feature (payments, map, gate pass) can rely on: each request knows the user, their HOA, their lot and their role.
- HOA data isolation enforced in one shared place, not re-implemented by each feature.
- Room to add authenticator codes and multi-HOA membership later without rewriting accounts.

**Non-Goals:**

- Choosing a framework, database or hosting.
- Fine-grained permissions for features that don't exist yet. This change defines the four roles; later changes decide what each role may do in their feature.

## Decisions

### 1. Data model: membership is its own record

Entities: `Hoa`, `Lot` (belongs to an HOA), `Account` (one per email, holds name, email, phone, password hash, verified flag), and `Membership` (links an account to one HOA, a role, optionally a lot, owner or tenant, and a status: pending, active, rejected, removed, expired). Product Owners are a flag on `Account` with no membership.

- **Why:** keeping membership separate from the account means "one person in two HOAs" later is just a second membership row, not a schema rewrite. For now, a uniqueness rule allows one membership per account, not counting removed, rejected and expired ones: someone whose request was rejected or expired, or whom this HOA removed, can sign up again.
- **Alternative considered:** putting `hoa_id` and `role` directly on the account. Simpler today, but blocks multi-HOA later.

### 2. HOA isolation: every query is scoped by HOA

Each request resolves the signed-in user's active membership once, and data access goes through a shared layer that always filters by that membership's `hoa_id`. Any record whose HOA doesn't match is treated as "not found" (not "forbidden"), so IDs from other HOAs reveal nothing. If the chosen database supports row-level security, turn it on as a second layer.

- **Why:** cross-HOA leakage is the biggest risk in a SaaS app. Relying on every developer to remember a `WHERE hoa_id = ?` is how leaks happen.
- **Alternative considered:** a separate database per HOA. Strong isolation, but heavy to run for small HOAs and makes Product Owner support harder.

### 3. Roles checked on the server for every action

Role checks (Product Owner, HOA Admin, HOA Member, Security) run on the server for every action, after the HOA scope. Hiding buttons in the page is only cosmetic. Sign-up and invite handlers set the role from the invite or join link, never from submitted form fields.

### 4. Passwords and lockout

Passwords are hashed with a slow, salted, modern algorithm (Argon2id or bcrypt) through the chosen library. Common passwords are checked against a bundled list (for example the top 100,000 leaked passwords). The wrong-password counter and lockout time are stored per account. Unknown emails go through the same code path and timing so they can't be told apart.

### 5. Google sign-in

Google sign-in uses OpenID Connect. Only Google accounts with a verified email are accepted. The match to an existing account is by that verified email. A brand-new Google user must come through a join link, which carries the HOA, so Google never creates an account without an HOA and a pending approval.

### 5a. Signing up with an email that is already known

The sign-up page gives the same answer whether or not the email has an account, because anyone can type any address there. When it has one, no account is made and the owner of the address gets an email that says so, without naming the other HOA. Someone who signs up with Google has just proved that the email is theirs, so the page tells them directly.

An account that nobody has verified, or whose request was rejected or expired, does not hold the email: signing up again replaces its password, its details and its unanswered request, and the email must be verified again. Otherwise anyone could keep a resident out by signing up first with their address.

### 6. Sessions: server-side and revocable

Sessions are stored on the server and referenced by a secure, HTTP-only, same-site cookie, never by a token in the page address. Session lifetime depends on role (30 days for members and guards, 12 hours idle for admins and Product Owners).

- **Why:** removal and password changes must sign a person out *everywhere at once*. Server-side sessions can be deleted instantly.
- **Alternative considered:** long-lived signed tokens (JWT). They can't be revoked before expiry without extra machinery, which conflicts with instant sign-out.

### 7. Links: random, single-use, stored hashed

Verification, reset and invite links carry a long random token. Only a hash of the token is stored, with its expiry and a used flag. Join links are a random HOA-specific code that an admin can regenerate, which invalidates the old one.

A reset link is checked when it is opened, with the token in the request body, never in the address of a request. The check does not use the link up, and saving the password checks it again. The tab the link opened tells the browser's other tabs only that the password changed or the email is verified, never for whom.

### 8. Email sending

Emails go through a transactional email service behind a small interface, so the service can be swapped and faked in tests. A send failure is reported to the user and never marks a step as done. The exceptions are resending the verification email and asking for a password reset: anyone can use these with any address, so they always give the same answer, and a failure is only logged. Resend is limited to once a minute per account and action.

### 9. Steps are atomic and repeatable

Sign-up, approval and removal each run in a single database transaction. Approval and rejection use a "only if still pending" condition, so double clicks and two admins at once apply only one decision. Account creation relies on a unique email constraint, so a double submit creates one account.

### 9a. Leaving

Removal sets the membership to removed and deletes the person's sessions in one transaction, after locking the HOA's admin rows, so two admins who remove each other cannot leave the HOA without one. A request on a session that slipped through is refused as signed out.

Erasure keeps the rows and replaces what they hold: the name becomes "Former resident", the email becomes a placeholder on the reserved `.invalid` domain, the phone is emptied, and passwords, Google links and the person's email on invites go too. The real email is then free, so that person can sign up again as someone new.

A removed person can come back to the same HOA with the same email: a resident through the join link and a new approval, a guard or an admin through a new invite. They get a second membership on the same account, so the removed one stays in the history. Their old password, Google link and sessions are gone. They keep the name the HOA knew them by, because anyone can type a name on the sign-up page before the email is verified. For the same reason their phone number stays as it was, unless they come back with Google, which proves the email at once. Only the HOA that removed them can take them back: another HOA would share the account, and the person's details with it. Someone who moves to another HOA needs their old details erased first.

### 9b. Support view

A Product Owner's list of an HOA's people shows name, role, lot and status. Email and phone take one more step per person. Both are written to the HOA's audit trail in the same transaction that reads them.

### 10. Audit trail is append-only

Audit entries (HOA, actor, action, target, time) are only ever inserted. There is no edit or delete path in the app, and a database trigger refuses both. Entries hold ids, not names, so an erased person is erased here too and shows as "former resident". HOA Admins see a Product Owner's support visits with the name of the Product Owner. The audit view is HOA-scoped like everything else.

An entry's HOA or estate id has no foreign key. A Product Owner can delete an HOA or an estate that nobody uses (Mark, December 30, 2026), and the entries about it stay.

### 11. Logging

Log a user ID, HOA ID and an event name, never passwords, tokens, or full email addresses. A shared log helper masks these fields so individual features can't forget.

## How each "What can go wrong" item is handled

| Proposal item | Handled by |
| --- | --- |
| Email service down or slow | Decision 8: failure is shown, step not completed, resend once a minute. |
| Google sign-in down | Decision 5: Google is optional; password sign-in is a separate path. |
| Failure halfway through a step | Decision 9: each step is one transaction. |
| Double clicks and retries | Decision 9: unique email, "only if still pending" updates. |
| Bad input | Validated on the server per the specs; lots chosen from the HOA's list (Decision 2 scopes the lookup). |
| Expired, used or tampered links | Decision 7: hashed single-use tokens with expiry. |
| Password guessing | Decision 4: per-account lockout plus alert email. |
| Revealing which emails exist | Decision 4: same message and code path for unknown emails. |
| Stranger claiming a house | Pending status (Decision 1) blocks all data until approval; admin sees the lot's member count. |
| Leaked join link | Decision 7: admin regenerates it; it only creates pending requests. |
| Spam sign-ups | Rate limit by network address, counted with a keyed hash that is deleted after an hour; requests expire after 30 days. |
| Malicious or careless admin | Decision 10: audit trail. **Accepted risk:** admins can still misuse their own HOA's access. |
| Cross-HOA access | Decision 2: HOA-scoped data layer, "not found" for other HOAs. |
| Members or guards doing admin actions | Decision 3: server-side role checks. |
| Pending, removed or locked accounts | Decisions 1 and 6: only active memberships pass; removal deletes sessions. |
| Self-granting Product Owner or Admin | Decision 3: role comes from the invite or join link only. |
| Removing the last admin | Checked in the removal transaction (Decision 9). |
| Stolen admin password | Decisions 4 and 6 limit it (lockout, alert, 12-hour idle). **Accepted risk** until authenticator codes ship. |
| Privacy of personal details | Decisions 2 and 3 limit who sees them; Decision 11 keeps them out of logs; erasure replaces them with "former resident". |
| Several people per lot | Decision 1: many memberships can point to one lot. |
| Two admins acting at once | Decision 9: conditional update. |
| Zero or thousands of lots | Searchable lot list scoped to the HOA; empty list blocks sign-up with a message. |
| Same email via Google and password | Decision 5: one account per verified email. |
| One person in two HOAs | **Accepted risk:** not supported yet; Decision 1 leaves room for it. |

## Risks / Trade-offs

- [Server-side sessions add a database read per request] → Cache the session lookup if it becomes slow. Instant sign-out is worth it.
- [Lockout can be used to lock a real resident out on purpose] → Lockout lasts only 15 minutes, and the owner can still reset their password by email. Accepted.
- [Rate limiting by network address can block a whole household on one Wi-Fi] → The limit (10 sign-ups an hour) is well above what one household needs.
- [Treating other HOAs' records as "not found" can make support debugging harder] → Product Owners use a separate, audited support view.
- [No second sign-in step for admins] → Accepted for now; tracked as a future change.

## Migration Plan

This is the first feature, so there is nothing to migrate. Before launch, create the first Product Owner accounts with a one-off script (no sign-up page). Keep email service and Google credentials in the hosting platform's secret store, never in the repo.

Rollback: auth can't be switched off without taking the site down, so ship it behind the site's first release rather than as a toggle.

## Open Questions

- Which tech stack, auth library and email service. This doesn't change the specs or tasks, only the tools used to carry them out.
- Whether Security guards on a shared gate device need a shorter session than 30 days. Can be tuned during build without changing the design.
