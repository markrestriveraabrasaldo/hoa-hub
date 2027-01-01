# Tasks: add-second-hoa

Mark chooses the look of the switcher and of joining from samples before task 2.1 starts. Group 1 changes nothing that people see, and nobody can have two places until 1.5.

- [x] 1.1 Places: the indexes, the open place of a session, when it was last used, and the one function that makes a place; verify tests for doubles at the same moment, the limit of 5, and a guard, an Estate Admin and a Product Owner who are refused
- [x] 1.2 Who is calling, from the session, and every query that finds a membership by account; verify the test that lists such files, and for each kind of data (bills, payments, receipts, passes, log, map, posts, photos, bell, members, audit trail) a person in two HOAs who sees only the open one, and that nobody can ask for the HOAs of someone else, a Product Owner included
- [x] 1.3 The role of the open place for what someone may do, and any admin place for the code and the 12 hours; verify tests for an admin of one HOA who is a resident in another, on every route of admins, for 12 idle hours with the resident HOA open, for a resident in two HOAs who stays signed in, for a resident who becomes an admin while signed in, and for someone who is not an admin any more
- [x] 1.4 Changing HOA, and the HOA that a page says it is for; verify tests for an HOA the person is not in, a place that waits, features that differ, a changing request from a tab of the other HOA, one that does not say which HOA it is for, and the list of routes outside this check, with signing out from an old tab
- [x] 1.5 Asking to join and accepting an invite with an account that is there; verify tests for signed in, signed out (the same answer for every email), Google, an invite for another person, already in that HOA, an invite as a guard for an account with a place elsewhere, the same answer to the admin for every email, a lot of another HOA, a replaced join link, a request that arrives twice, one that is approved, one that is rejected, joining a third HOA, one that runs out, someone with no active place yet, a guard who asks to join, the limit on sign-ups, and a guard, an Estate Admin and a Product Owner who accept an invite as HOA Admin
- [x] 1.6 Removing and erasing with another place left, and without; verify tests that the answers to the admin and the numbers they see are the same, that the other HOA is not touched, that a request that waits ends with the last place, and for coming back to an HOA while in another, also after erasing
- [x] 1.7 Emails, the bell, choices, devices and the audit trail for two HOAs; verify tests that news goes once, with the right name and link, that signing out or losing the last place ends it on the phone, and that no trail names the other HOA
- [x] 2.1 The switcher, with one HOA (the app looks as before), two, and one that waits; verify unit tests, also for no connection, a filled-in form, features that differ and map changes that wait on the device
- [x] 2.2 The join page and the invite page for an account that is there; verify unit tests, also for a connection that drops
- [x] 2.3 Links and taps that open the other HOA, with the one value of the address that the service worker keeps, and the message after being removed from the open one; verify unit tests, also for an HOA the person is not in and a link that names none, and that the worker still stores no answer of the server (WEB-12)
- [x] 2.4 In a browser: a resident joins a second HOA, is approved, changes between the two, and an old tab is refused; verify a browser test
- [x] 3.1 The look that Mark chose, in `docs/design/paper-pass.md`, and the lines in `AGENTS.md` about who is calling

Every scenario of the spec has a test named for it (TEST-1). Tests of `add-auth` for scenarios that change here change with them.

After the code is merged, archive `add-auth` and `add-product-owners` first, then this change with `/openspec-archive-change add-second-hoa`.
