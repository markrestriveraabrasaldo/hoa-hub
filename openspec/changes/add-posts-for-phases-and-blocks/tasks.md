# Tasks: add-posts-for-phases-and-blocks

Mark chooses the look of the new choice from samples before task 2.1 starts.

- [x] 1.1 The block of a lot, as a generated column; verify tests with "Block 3, Lot 12", "Blk 3 Lot 12", "Phase 1 Block 05 Lot 2", "Block 5A", "B3 L12" and "12", and after a rename
- [x] 1.2 The audience `places`, `guards_see` and the table of places by a generated migration, with forced row security; verify the test that lists every table of an HOA, and that a place of one HOA cannot be read or written under another
- [x] 1.3 The one rule for readers, by the lot of the caller; verify API tests for the list, one post by its number, the photo, the bell, the email and the phone, each for a member of the place, a member of another place, a guard with and without the switch, and an admin, also for Another HOA
- [x] 1.4 Posting to places, with the checks of the input and the count of people; verify API tests for one and several places, a phase with one of its blocks, nothing picked, an unknown place, a place of another HOA, more than 50, places with another audience, a second try, the switch for guards with another audience, an edit that tries to change them, Member or guard asks for places, and Announcements off
- [x] 1.5 Moving, joining, renaming and a place that is gone; verify API tests for each, that such a post never reaches everyone, and that a phase named by a post cannot be deleted
- [x] 1.6 The seen count of a small group, the audit entry and the support view; verify API tests, also with 4 and 5 residents, and with one resident beside several admins and guards, and that logs hold ids only
- [x] 2.1 The third choice in the form, with the places, the switch for guards and the count; verify unit tests, also for an HOA without phases and blocks, and for a list that does not load
- [x] 2.2 Who a post is for, for readers and admins; verify unit tests
- [x] 2.3 An admin posts to one block, a member there reads it and a member of another block does not see it; verify a browser test
- [x] 3.1 The look that Mark chose, in `docs/design/paper-pass.md`

Every scenario of the spec has a test named for it (TEST-1).

After the code is merged, archive `add-announcements` first, then this change with `/openspec-archive-change add-posts-for-phases-and-blocks`.
