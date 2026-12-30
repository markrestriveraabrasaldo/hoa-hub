# Proposal: Put the app online for testing (add-test-hosting)

## Why

The four features are built, but the app only runs on a developer's own computer. The QR scanner, the map and the emails have to be tried on real phones before residents use them. Mark asked for this and picked Render's free plan on Dec 29, 2026.

## Who it is for

The team and people they invite to test, all using made-up details. It is not for residents yet.

## What Changes

- One server runs the backend and hands out the PWA, on one address.
- Before each start, a setup step brings the database up to date. If a first Product Owner is named in the settings and there is none yet, it adds the account. `add-auth` asks for such a script (design, "Migration Plan").
- `render.yaml` describes the server and the database at Render. Cloudflare R2 keeps the files and Resend sends the email. `docs/HOSTING.md` has the steps a person does by hand.
- Google sign-in, which `add-auth` built, is turned on with two keys (Mark, December 31, 2026).

## Out of scope

- Hosting for the real launch: a paid plan, backups and monitoring.
- Any new page or feature in the app.

## Capabilities

### New Capabilities

- `hosting/test-version`: one server for the app, the setup before each start, and the first Product Owner.

### Modified Capabilities

None.

## What can go wrong

### Failures

- **The database can't be reached, or a migration fails.** The setup stops and the app doesn't start.
- **The PWA wasn't built.** The app refuses to start and says why.
- **The server sleeps** after 15 minutes without a visit. Accepted for testing: the next visit takes about a minute, and hourly work waits.
- **The database expires after 30 days** and has no backup. Accepted, because it holds made-up data only.
- **Email or file storage is down.** The app already handles both, as `add-auth` and `add-manual-payment` say.

### Misuse and abuse

- **Someone signs up first with the first Product Owner's email.** That account never gets the role. The log says `email_in_use`.
- **Someone signs in with a seeded account**, whose password is public. The seed refuses any database that is not on the developer's computer.
- **Another site shows our pages in a frame** to trick a person into tapping. Browsers are told not to allow it.
- **A visitor makes up a network address** to dodge the sign-up limit. `TRUSTED_PROXIES` must match the host. Render doesn't document the number, so it is checked on the live app. Until then this is an accepted risk of the test version.

### Permissions

- Nobody becomes a Product Owner through a page. Only someone who can change the host's settings can name the first one, and only while there is none.
- The database accepts connections from our own server only.

### Resident privacy

- No real residents' details go into the test version. This is a rule for people; the app can't check it.
- Keys are kept in the host's settings, never in this public repository. The setup step never logs the Product Owner's name or email.

### Edge cases

- **The setup runs again, or two copies run at once.** Nothing is added twice.
- **An old file of the PWA is asked for after an update.** The answer is "not found", never a page in its place.
