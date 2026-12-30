# Proposal: Name every way back (name-ways-back)

## Why

Small underlined links such as "All HOAs", "Exit support view" and "Open" were hard to find, and Mark had a hard time going back to a page (December 30, 2026). On the members' phone screens the way back was an arrow with no words. Mark compared four designs, asked for them to be improved from published design guides, and picked "A. Named back button" for the whole app.

## Who it is for

Everyone who uses the app: members, HOA Admins, Estate Admins and Product Owners, on a phone and on a computer. Guards have no page that is opened from another page.

## What Changes

- Every page that is opened from another page has a button above its title that names where it goes back to.
- A link to another page that stands by itself is a secondary button with an arrow.
- A row that opens something can be pressed anywhere.
- "Cancel" on Create an HOA and "Back to bills" under a payment go away. The button above the title does the same.

## Out of scope

- What anyone can see or do. No page, right or address changes.
- Links inside a sentence, "Forgot password?" and the titles in Notifications. They keep their look.
- The path at the top, the green buttons and the bar that stays, which were the other three designs.

## Capabilities

### New Capabilities

- `app/navigation`: going back, going on to another page, and rows that open something.

### Modified Capabilities

None.

## What can go wrong

### Failures

- **The page can't load its details**, such as without a connection. The way back doesn't wait for them. Where its name comes from those details, it says "the HOA", "the lot" or "the payment" instead.

### Misuse and abuse

- **Someone presses a row by mistake.** It only opens a page and changes nothing.

### Permissions

- The buttons lead to the same addresses as the links before them. What a person may open is still decided by the backend and the role of the page.

### Resident privacy

- A way back names a page, an HOA or a lot that the page itself already shows. It never holds a resident's name.

### Edge cases

- **A person opened the page from an email or a bookmark.** The way back still leads to the page it names, not to what was open before.
- **A long name.** The button gets a second line and never makes the page wider than the phone.
- **A row with another button in it.** That button stays above the row and can still be pressed.
- **Unsaved typing.** Leaving a form loses it, as with the links before. Accepted.
