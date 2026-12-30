# Proposal: Better loading and error screens (improve-loading-and-errors)

## Why

The app opened with a blank screen, and then grey lines that were the same on every page. When the server starts again, which takes up to a minute on the test site, nothing said why. One problem could show twice on a page, with two buttons. On December 30, 2026 Mark asked for better loading and error screens, tried a page of samples and chose the gate.

## Who it is for

Everyone who uses the app.

## What Changes

- While the app loads, a white gate opens and closes on Pine. After 5 seconds it says that the app is still starting up. When there is something to see, the gate opens.
- The gate has no name and no letter in it, because the name of the app is not decided.
- While a page loads, grey shapes stand where its rows, stubs or bills will be. These then fill in from left to right, in the same place.
- When nothing on a page could load, the page says it once, with one "Try again" for all of it.
- No connection, a server that is starting, an address that is not there and a page that broke each have a round stamp. While the server starts, the page asks again by itself.
- The tabs and the menu stay when a page breaks.

## Out of scope

- The name and the icon of the app.
- Showing old data without a connection.

## Capabilities

### New Capabilities

- `app/loading`: what a person sees while the app or a page loads.

### Modified Capabilities

- `app/errors` (`show-errors-clearly`): saying it once, and the screens with a stamp.
- `app/motion` (`add-paper-motion`): shapes like what is coming, instead of soft lines.

## What can go wrong

### Failures

- **The server never answers.** The gate stays with its line until the request fails. Then the page says what went wrong.
- **The app's own files don't load.** The gate stays with its line. Before, the screen stayed blank.
- **Only one list of a page fails.** The rest shows, and the message is in the place of that list.

### Misuse and abuse

- None that is new. While the server starts, an open page asks once in 5 seconds, and not in a tab that is hidden.

### Permissions

- As before. What is not there and what belongs to another HOA still get the same answer.

### Resident privacy

- The screens hold no names or details. A session that ended leaves nothing on screen.

### Edge cases

- **The app is there at once.** The gate fades without opening, so that nobody waits for it.
- **Someone presses a button while the gate opens.** It works: the gate takes no presses.
- **Less motion.** The gate stands still and is then gone.
- **An error that is not from the backend and would not go away**, such as a file that is too large, no longer says to wait a minute.
