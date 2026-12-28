# Security standards

Applies to all code, and most of all to sign-in, permissions, resident data, payments and uploads. Status: draft. How these files work: [README.md](README.md).

The proposals set the security requirements (lifetimes, limits, who sees what). These rules are how to build them without leaving a gap. Where a rule and a proposal differ, the proposal wins.

## Who can do what

**SEC-1 (Review). Check permission on the server, every time.** Every request is checked for who is asking, their role and their HOA. The default is to refuse. A hidden button in the PWA is not a permission check.
Why: broken access control is first on the OWASP Top 10 and first on its API list.

**SEC-2 (Review). Check the object, not only the route.** When a request names a thing by ID, load it by ID and HOA together, and by owner where a proposal says a member sees only their own. If it belongs elsewhere, answer not found.
Why: changing an ID in a request is the simplest attack there is, and add-auth requires the not found answer.

**SEC-3 (Review). List the fields allowed in and out.** A request can set only the fields its schema names. A response holds only the fields that role may see. Never copy a request body straight into a database write.
Why: an extra field, such as a role or an HOA ID, is how a member becomes an admin.

## Sign-in and sessions

**SEC-4 (Review). Passwords go through the auth library only.** Hashing is Argon2id at no less than OWASP's minimum (19 MiB of memory, 2 iterations, parallelism 1). No code of ours hashes, compares, logs or returns a password.
Why: add-auth says to use a maintained library for this and not to write it by hand.

**SEC-5 (Review). Sessions live on the server.** The cookie is `HttpOnly`, `Secure` and `SameSite`, with no `Domain`. A new session ID is issued at sign-in. Sign-out, removal and password reset end sessions on the server. Lifetimes come from add-auth.
Why: a session the server cannot end is one a removed member keeps.

**SEC-6 (Review). Only non-GET requests change anything, and they are protected from other sites.** A `GET` never changes data. Every request that changes data checks that it came from our own site.
Why: with cookie sign-in, another site can make a signed-in person's browser send a request.

**SEC-7 (Review). Link tokens are single-purpose secrets.** Tokens in verification, reset, invite and pass links are random, stored hashed, expire as the proposals say, and are never written to logs.
Why: a token in a log file is a working link for whoever reads the log.

**SEC-8 (Review). Do not reveal who has an account.** Sign-in, lockout and password reset give the same answer whether or not the email exists, as add-auth specifies.
Why: a different message lets anyone test which residents are registered.

## Input, output and files

**SEC-9 (Review). Treat all input as hostile.** Check it at the edge (`API-5`), pass values to SQL only as parameters (`DB-8`), and render text only as text (`WEB-10`). Never use `eval` or build code from strings.
Why: injection is still on the OWASP Top 10, and each of these closes one form of it.

**SEC-10 (Review). Uploads are checked by content.** Check a file's real type from its bytes, not its name or the type the browser claims. Enforce the size limits in the proposals. Store it under a random name in private storage, and serve it only to someone allowed to see it. Never serve an upload as a page the browser will run.
Why: the payment and map proposals require real type and size checks, and a receipt is personal data.

**SEC-11 (Review). The server does not fetch addresses a user supplies.**
Why: that turns our server into a way to reach things the user cannot.

## Secrets, logs and errors

**SEC-12 (Review). No secrets in the repo, the logs or the browser.** Keys and passwords come from the environment at run time. `.env` files are never committed. Anything built into the PWA is public.
Why: `AGENTS.md` forbids it, and a secret in git history stays there.

**SEC-13 (Review). Log the event, not the data.** Record sign-in failures, lockouts, refused permissions and admin actions. Never log passwords, tokens, session IDs, whole email addresses, payment references or ID details. Use the masking log helper.
Why: without the events nobody notices an attack, and with the data the log becomes the leak.

**SEC-14 (Review). Fail closed and say little.** When something goes wrong, refuse and roll back. The person sees a plain message. Stack traces, SQL and internal IDs stay on the server.
Why: mishandled errors are a category of their own on the 2025 OWASP list.

**SEC-15 (Review). Limits are enforced on the server.** Rate limits, lockouts and caps are implemented exactly as the proposals state them, on the server.
Why: a limit in the PWA stops only people who use the PWA.

## Dependencies and data

**SEC-16 (Review). Add a dependency only when it earns its place.** It must be maintained, widely used and needed. Commit the lockfile. Say in the pull request why a new package was added.
Why: supply chain failures are third on the 2025 OWASP list.

**SEC-17 (Review). Keep less.** Store and show only the personal data a proposal lists, and delete it when the proposal says to. Never put real resident data or secrets into test data, a prompt to an AI tool or an outside service.
Why: `AGENTS.md` forbids sending resident data out, and data never kept cannot leak.

## Sources

- [OWASP Top 10:2025](https://top10.owasp.org/2025/0x00_2025-Introduction/): access control, supply chain, injection, logging, exceptional conditions.
- [OWASP API Security Top 10](https://owasp.org/projects/api-security-project): object, property and function level authorization.
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html): Argon2id settings.
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html): cookie attributes, renewal, server-side end of session.
- `openspec/changes/`: the requirements these rules implement.
