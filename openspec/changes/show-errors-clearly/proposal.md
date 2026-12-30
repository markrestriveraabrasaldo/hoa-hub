# Proposal: Show errors clearly (show-errors-clearly)

## Why

Mark asked for better errors on December 30, 2026. A look at every page found three problems. A long form that is sent with a mistake did not go to it, although the code for that existed: it looked before the browser had drawn the mistake. Without a connection, a page stayed on "Loading…" for ever and a button seemed to do nothing. "Not found." came with a "Try again" that could not help.

## Who it is for

Everyone who uses the app. It matters most for a guard at a gate with a weak connection.

## What Changes

- After something is sent and refused, the app goes to the first wrong field. If no field is wrong, it brings the message into view.
- Without a connection, a page and a button say so. A page loads by itself once the connection is back.
- What is not there, or not allowed, has no "Try again". The message says what may have happened.
- When the server gives no proper answer, such as while it starts again, the message says to wait a minute.

## Out of scope

- Keeping what was typed or sent to send it later by itself.
- The look of the messages.

## Capabilities

### New Capabilities

- `app/errors`: what a person sees when something goes wrong.

### Modified Capabilities

None.

## What can go wrong

### Failures

- **The connection drops right after a payment is sent.** The person sees "No connection" and does not know if it arrived. That was already so. Payments that look the same are flagged for the admin.

### Misuse and abuse

- None that is new. No request, limit or answer of the backend changes.

### Permissions

- Something that belongs to another HOA is still answered as not found. The message says the same for both, so it reveals nothing.

### Resident privacy

- The messages hold no names or details.

### Edge cases

- **Nothing is sent later by itself.** Before, a button pressed without a connection waited and was sent once there was one, without telling. A guard could check in a visitor minutes later.
- **A message that was already on the page** is not taken for the new one.
- **A form with several mistakes** goes to the first on the page.
