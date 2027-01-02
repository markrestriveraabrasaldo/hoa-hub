# Proposal: See an announcement first, and search old ones (announcement-preview-and-search)

## Why

A post goes out at once, and an Important one is also emailed, so a mistake is seen by the whole village. An HOA Admin could not see how it looks before that. And a resident who remembers a post about the water has to turn the pages to find it. On January 2, 2027 Mark saw samples of both and said to build them.

## Who it is for

- HOA Admins who write a post.
- Everyone who reads announcements.

## What Changes

- **See it first.** A button in the form of a new post shows it as residents will see it, on the list and when opened, with its photo. Nothing is sent.
- **Search announcements.** A field over the list finds posts by words in their title or text. Residents and guards find the posts that they can see now. HOA Admins can also search the ones that ended.

## Out of scope

- A preview of the email, or of an edit.
- Saving a post to send it later.
- A search for residents in posts that ended. They don't see those.
- A search in the support view.

## Capabilities

### New Capabilities

- `announcements/preview`: seeing a post before it goes out.
- `announcements/search`: finding a post by its words.

## What can go wrong

### Failures

- **The photo can't be shown by this browser.** The rest of the preview stays, and the server decides about the photo, as before.
- **The search fails.** The page says so and offers to try again. What was typed stays.

### Misuse and abuse

- **Finding posts that someone may not see.** The search looks only through the list that the person already gets. A guard does not learn that a post for residents exists, not even from the count.

### Permissions

- As before: only HOA Admins write, and only they reach the posts that ended.

### Resident privacy

- What someone searches for is not logged, audited or shown to an admin.

### Edge cases

- **Nothing written yet.** The button asks for a title and a text first.
- **New posts.** Only posts that the search lists count as seen.
- **Signs such as % or _** are searched for as they are.
- **No post at all.** The field is not there.
