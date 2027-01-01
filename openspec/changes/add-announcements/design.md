# Design: add-announcements

## Context

A new module `announcements` in the backend and a new feature folder in the PWA. It follows what the other modules do: data of an HOA under row security through `HoaScope`, routes with `@Allow` and `@Needs('announcements')`, files through `FileStorage`, emails through `EmailSender`, jobs through `ScheduledJobs`.

## Decisions

1. **Two tables.** `announcements` (HOA, title, text, audience, important, pinned, ends on, ended at, photo key, who wrote it, created, edited, a request key) and `announcement_views` (announcement, account, when). Both have row security on the HOA, forced, like every other table of an HOA. Views are deleted with the post (cascade), and when a person is removed from the HOA, in the transaction that removes them.
2. **Audience is checked in the query.** The list, one post, its photo, the bell and the emails all read through one function that takes the caller's role. The bell joins its news to the post through it, so news of a post that was deleted or has ended does not show. A guard never gets a row for residents only, so nothing about it can leak through a count or a title.
3. **One action, one transaction (API-13).** Posting saves the post, the bell news for everyone who may see it, the email jobs and the audit entry together. A request key makes a second try return the first post. The key is unique for each HOA and admin together, and it is looked up under the row security of the caller's HOA, so a key that is reused or guessed never returns a post of another HOA or of another admin.
4. **Pinned.** A partial unique index allows one pinned post for each HOA. Pinning unpins the other one in the same transaction, so two admins at once end with one.
5. **Photo.** Checked by its first bytes, then re-encoded with `sharp` to at most 1600 pixels wide, which also drops its metadata. Stored under a random key, before the transaction (API-15). If the transaction then fails, the file is removed at once. On a delete the row goes first, and the file is removed after the transaction. A daily job removes files of announcements that no post points to and that are older than a day, for when that removal itself failed. The photo is served by a route that checks the audience, never by a public address.
6. **Emails.** One row for each reader in the notifications table, with the hourly retry and the 3 days that gate and payment emails already have. Just before each email, the sender checks again and skips it when the reader is no longer an active member of the HOA (removed, locked or not approved), when the reader has stopped these emails, when the reader may no longer see the post, when the post was deleted or has ended, and while the switch of the HOA is off. The limit of 3 Important posts a day is counted in the HOA's time. What is counted are the audit entries of today for an Important post that went out, so a post that was deleted since still counts. Posting an Important post locks the row of the HOA in the transaction before it counts, so two admins at once cannot both pass. Important and the audience are not part of what an edit accepts, so the bell news and the emails that were made when the post went out always fit who may see it.
7. **Seen.** Opening the list marks the posts on that page as seen by the caller, in one statement that ignores what is already there. A post is new for a person when it went out after they became active in the HOA (`joined at` of their membership) and they have no view of it. So someone who joins later finds the older posts without the mark. The count for an admin is one query: views of people who may see the post today, out of the people who may see it today.
8. **End date.** Nothing runs at midnight. The query of readers leaves out posts whose end date has passed in the HOA's time: it compares the end date with today's date in the time zone of the HOA, so a post with an end date of today shows until midnight there. A pinned post that has ended is left out in the same way, so nothing is first because of it. Admins get them under Ended. Ending a post by hand sets an `ended at` time, which the same query leaves out. Saving the post with an end date of today or later, or with none, clears it and shows the post again.
9. **The switch.** `announcements` is added to `HOA_FEATURES` in both apps with `startsOn: false`. Before it is turned off, the Product Owner sees how many posts are showing.
10. **Text.** Stored and returned as plain text, and rendered by React as text (WEB-10). No HTML and no links.
11. **Audit and logs.** The audit entry holds the action, the id of the post, the admin, and for a new post whether it was Important. Logs hold ids only (SEC-13).
12. **Support view.** A read-only route for Product Owners under the existing support view, which records each look.
13. **Stopping the emails.** A column on the membership says that the person wants no announcement emails. The sender skips them. Each email has a link with a token for that membership. The token is not stored. It is an HMAC of the membership id with a key that is derived from the server secret for this one purpose, the way `pass-codes.ts` derives its keys. So every email to a person carries the same working link, and the server checks a link by computing it again and comparing in constant time. Changing the server secret ends all links at once. The link opens a public page with one button. Pressing it sets the column and nothing else. The email also has the `List-Unsubscribe` and `List-Unsubscribe-Post` headers, so that the button of an email program works with one click. Opening the link with GET changes nothing, so a program that checks links does not stop anything. The token is never logged and does not end. Turning the emails on again is a route of the signed-in person only. The route with the token counts wrong tokens per network address: after more than 10 in 10 minutes, it refuses that address for 10 minutes, on the server (SEC-15).

## What can go wrong, and where it is handled

| From the proposal | Handled by |
| --- | --- |
| Network drops while posting, double posts | Decision 3 |
| Photo cannot be stored, or is left behind | Decision 5 |
| Email service down, plan limit | Decision 6. The plan limit is an accepted risk |
| Bad title, text, photo, end date | Strict input schemas (API-5) and Decision 5 |
| Text that runs as code | Decision 10 |
| Too many Important posts, also by editing or by two admins at once | Decision 6 |
| A guessed or forwarded link that stops the emails | Decision 13 |
| Naming a resident, bad links | Accepted risk, with the audit trail (Decision 11) and Decision 10 |
| Permissions | `@Allow`, `@Needs`, row security, and Decision 2 |
| Privacy of who has seen what | Decision 7: only a count is ever returned |
| Two admins at once | Decisions 3 and 4. Last save counts on an edit |
| Removed people, deleted posts, switch off | Decisions 1, 6 and 9 |
| Someone who joins later | Decision 7 |
| Very many posts | Pages of 10 |

## Open questions

- The size of the paid email plan for a real launch. It is a release decision.
