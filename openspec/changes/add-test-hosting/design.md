# Design: add-test-hosting

## Context

See the proposal for why. The PWA and the backend must share one address, because sign-in uses a cookie for that address only.

## Goals / Non-Goals

**Goals:** the app online at no cost, set up from files in this repository, with no secret in them and no person knowing another's password.

**Non-Goals:** hosting for the real launch.

## Decisions

### 1. The backend serves the PWA

With `WEB_APP_FOLDER` set, the backend hands out the built files. Any address outside `/api` whose last part has no dot is a page, and gets `index.html`. Hashed files are kept for a year; all others are asked about each time. The other choice was a separate static site, which would need a rule at the host to send `/api` on, and adds one more proxy in front of the sign-up limit.

### 2. The setup runs before each start

`dist/setup/run-setup.js` applies the migrations and then adds the first Product Owner. It is safe to repeat. Render's free plan has no step before a deploy, so it is part of the start command. If it fails, the app doesn't start.

### 3. The first Product Owner has no password

The account is added with a verified email and no password. Its owner sets one with "Forgot password", through a link only their inbox receives. So no password is typed into the host's settings or known to anyone else. The step does nothing once there is a Product Owner, and never changes an account that already uses the email.

### 4. Render, Cloudflare R2 and Resend

Render's free plan runs both the server and a PostgreSQL with PostGIS, in Singapore. It blocks the usual email ports, and Resend also listens on 2465. All three sit behind settings or classes that can be swapped.

## Risks / Trade-offs

- The free plan sleeps, has no backup and its database expires. Accepted for testing. `docs/HOSTING.md` says how to move to a paid plan.
- `TRUSTED_PROXIES` is 3, from another user's report. Too low, and all visitors share one sign-up limit. Too high, and a visitor can dodge it. It is checked on the live app.

## Migration Plan

There is nothing to move. Follow `docs/HOSTING.md`. To undo it, delete the service, the database and the bucket.
