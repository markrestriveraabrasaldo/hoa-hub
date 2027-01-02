# Proposal: A Google button that people recognize (recognizable-google-button)

## Why

The button that signs in with Google looked like any other secondary button. People look for the colored G that they know from other apps. Google's branding rules ask for its logo too. On January 2, 2027 Mark saw a sample and said to build it.

## Who it is for

Everyone who signs in or asks to join.

## What Changes

- "Sign in with Google" and "Continue with Google" have Google's logo, and the line and word colors of Google's rules.
- After a press the button says "Opening Google" while it waits.

## Out of scope

- How signing in with Google works. Nothing of that changes.
- Google's font. The app keeps its own.
- Loading anything from Google on our pages. The logo is part of the app.

## Capabilities

### New Capabilities

- `auth/google-button`: how the button looks and what it says.

## What can go wrong

### Failures

- **Google is unavailable.** The button has its words and logo back, and the page says what to do instead, as before.

### Misuse and abuse

- None that is new. The button leads to the same page of Google.

### Permissions

- As before.

### Resident privacy

- Google learns nothing before someone presses the button, because the logo is not loaded from Google.

### Edge cases

- **A screen reader** reads the words, and skips the logo.
- **A second press** while it waits does nothing.
