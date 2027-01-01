# Proposal: Announcements from the HOA (add-announcements)

## Why

An HOA has no way to tell its residents something in the app. News such as a water interruption, a meeting or a road closure goes through group chats and paper on the gate, and many people miss it. The bell in the app only knows about passes and payments.

This change lets the HOA Admins of a village post announcements that everyone there sees in the app. Mark asked for it on January 1, 2027 and answered the questions in the grill log below.

It builds on `add-auth` for roles, HOA isolation and the audit trail, on `add-hoa-contact-and-payment-news` for the bell and the HOA office contact, on the private file storage that receipts use, and on `add-hoa-features` for the switch.

## Who it is for

| Role | What they can do in this change |
| --- | --- |
| **HOA Admin** | Write, edit, pin, end and delete the announcements of their own HOA. Choose who sees each one. Mark one Important, so that it is also emailed. See how many people have seen it. |
| **HOA Member** (owner or tenant) | Read the announcements of their HOA, with what is new marked. Get an email for an Important one, and stop those emails if they want. |
| **Security** | Read the announcements that are for everyone. Never the ones for residents only. |
| **Product Owner** | Turn Announcements on or off for an HOA. Read them through the audited support view. They cannot post. |
| **Estate Admin**, **Visitor** | Nothing. They never see announcements. |

## What Changes

- **A post** has a title, a text and at most one photo. HOA Admins write it. It goes out at once.
- **Who sees it.** For each post the admin picks **Everyone** (residents, guards and admins) or **Residents only** (without the guards). Admins of the HOA always see every post. The choice is made when the post goes out, and an edit cannot change it. An admin who chose wrong deletes the post and writes it again.
- **In the app.** Residents and guards have a list of announcements, the newest first, with the pinned one on top. A new post is marked as new, and the bell says so.
- **Important.** The admin can mark a post Important. Only then it is also emailed, once, to everyone who may see it. The email has the title, the start of the text and a link into the app. It never has the photo. Important is set when the post goes out, and an edit cannot change it.
- **Stopping the emails.** Every Important email has a link that stops them for that person, without signing in. The Account page has a switch to stop them or get them again. Such a person still sees every post in the app and the bell.
- **Read only.** Nobody can comment or react. Under each post is the HOA office contact, for questions.
- **End date.** Optional. At the end of that day the post leaves the list of residents and guards. Admins still find it under Ended. An admin can also end a post by hand at any time, and show it again later.
- **Pinned.** One post at a time can be pinned on top. Pinning another one takes the first one down.
- **Edit and delete.** An admin can change or delete any post of the HOA. A changed post says "Edited" with the day. A deleted post is gone for everyone, with its photo.
- **Seen.** The admin sees a count under each post, such as "84 of 120 have seen it". Never names.
- **History.** Posting, editing, pinning, ending and deleting are in the audit trail of the HOA, with who did it and when.
- **A switch.** Announcements is a feature of an HOA (`add-hoa-features`). It starts off for every HOA until a Product Owner turns it on. While it is off it is hidden from everyone there, nothing is emailed, and nothing is deleted.
- **The look** is chosen by Mark from samples before anything is built.

## Out of scope

- Comments, reactions and replies.
- Posting at a later day and time.
- PDF files, several photos, and text with styles.
- Smaller groups, such as one phase, one block, or owners only.
- Names of who has read a post.
- SMS, and phone notifications while the app is closed.
- A message from Product Owners to every HOA, and announcements of an estate.
- Translating a post.
- An email for a post that is not Important.
- Stopping the emails about passes and payments. Those stay as they are.

## Capabilities

### New Capabilities

- `announcements/posts`: writing and reading announcements, who sees them, Important emails, the seen count, and the switch.

### Modified Capabilities

None as spec deltas. This change adds to what earlier changes built:

- `add-hoa-features`: one more feature, Announcements, that starts off.
- `add-hoa-contact-and-payment-news`: one more kind of news in the bell.

## What can go wrong

Each item says how the change handles it, or marks it as an accepted risk.

### Failures

- **The network drops while an admin posts.** The post is saved whole or not at all. What was typed stays in the form, and trying again never makes two posts. Handled.
- **The photo cannot be stored.** The post is not saved, and the admin is told to try again. Handled.
- **The email service is down or slow.** The post shows in the app at once. The emails are sent in the background and tried again every hour, for at most 3 days. Handled.
- **More emails than the plan allows in a day.** The free plan of the test site sends 100 a day, so one Important post to a big village takes several days, and after 3 days the rest is given up. Accepted risk for the test site. A real launch needs a paid email plan.
- **The photo cannot be loaded by a reader.** The title and text still show, with a way to try the photo again. Handled.

### Bad input

- Title required, at most 100 characters. Text required, at most 2,000 characters. Handled.
- The photo must be a real JPEG or PNG, of at most 10 MB, as for a receipt photo. Anything else is refused. It is made smaller and cleaned of its hidden details, such as where it was taken, before it is stored. Handled.
- An end date before today is refused. Handled.
- Text is shown as plain text. Nothing in it can run as code or change the page. Handled.

### Misuse and abuse

- **An admin fills inboxes with Important posts.** At most 3 Important posts a day for each HOA, and a post that was deleted still counts for its day. Editing a post never emails again, and an edit cannot turn Important on or off, so the limit cannot be got around. Two admins who post at the same moment cannot pass the limit together. Handled.
- **An admin names or shames a resident**, such as a list of who has not paid. The form says not to name residents, and every post is in the audit trail with who wrote it. Accepted risk: the app cannot judge what a post says. The rules of the HOA handle it.
- **A link in a post leads somewhere bad.** Web addresses are shown as text and cannot be pressed. Accepted risk: a reader can still copy one.
- **A false post in the name of the HOA.** Only HOA Admins can post, each post is in the audit trail, and admins sign in with a code (`add-admin-sign-in-code`). Handled.
- **Someone guesses or forwards a link that stops the emails.** The link holds a long code that only the server can make, and is made for one person. All it can do is stop the announcement emails of that person. It cannot sign in, read anything or turn the emails on. After more than 10 wrong links in 10 minutes from one network address, the server refuses that address for 10 minutes. Accepted risk: someone who gets a forwarded email can stop the emails of the person it was sent to, who can turn them on again on their Account page.
- **Calling the server without the app.** Every route checks the role, the HOA and the switch. Handled, with tests.

### Permissions (who must NOT be able to do this)

- A member or a guard must not post, edit, pin, end or delete. Handled, with tests.
- An admin must not see or change the posts of another HOA. Handled, with tests.
- A guard must not see a post for residents only, also not its title in the bell, its photo or its email. Handled, with tests.
- A person who waits for approval, was removed or is locked must not see any post or get any email. Handled, with tests.
- An Estate Admin and a visitor must not see any post. Handled, with tests.
- A Product Owner must not post. They read through the support view, and every look is recorded. Handled, with tests.
- Nobody but the person themselves can turn their emails on again, and no admin sees who stopped them. Handled, with tests.
- Nobody but an HOA Admin of that HOA sees the seen count, and nobody at all sees who has seen a post. Handled, with tests.

### Resident privacy

- A post holds what the admin typed. The app adds no personal data of residents to it.
- To mark what is new and to count, the app remembers which person has seen which post. Only the count ever leaves the server. These marks are deleted with the post, and when a person is removed.
- The photo is in private storage. Only people who may see the post can load it, through the app.
- Emails go one by one. No reader sees the address of another.
- Logs hold ids only, never a title, a text, an address or a link that stops the emails.
- Who stopped the emails is known to the server only. Admins and Product Owners never see it.
- Accepted risk: a reader can take a screenshot of a post, or forward the email.

### Edge cases

- **No posts yet.** The list says so. For an admin it has the button to write the first one.
- **Someone joins after a post went out.** They see every post that has not ended. They get no email for old ones, and old posts are not marked as new for them.
- **Someone is removed.** They see nothing any more, and emails that were not sent yet are not sent.
- **Two admins edit the same post at once.** The last one to save counts. Both changes are in the audit trail.
- **Two admins pin at the same moment.** One post ends up pinned.
- **A pinned post reaches its end date.** It leaves the list, and nothing is pinned.
- **A post is deleted while its emails go out.** The rest is not sent.
- **Someone stops the emails while one is on its way.** Emails that were not sent yet are not sent.
- **The link is pressed twice, or by an email program that checks links.** The emails stay stopped, and the page says so. An email program that only looks at the link changes nothing, because stopping needs one press on the page, or the one-click button of the email program.
- **A post fails after its photo was stored, or a post is deleted.** The photo is removed from storage, and a daily job removes any that was left behind.
- **The switch is turned off.** Posts and the bell news about them are hidden, and emails wait. Turned on again, everything is back, and emails younger than 3 days still go out.
- **Very many posts.** The list loads 10 at a time.
- **Time zones.** An end date ends at midnight in the time of the HOA.
- **The count.** It is out of the people who may see the post today, so it changes when people join or leave.

## Grill log

Mark answered these as multiple choice on January 1, 2027.

**Decisions**

- Who can post: HOA Admins only. Not Product Owners.
- Who sees a post: the admin chooses, everyone or residents only.
- How people find out: in the app and the bell for every post. An email only when the admin marks it Important.
- What a post has: a title, a text and one photo.
- Answers: none. Residents only read, and see the HOA office contact for questions.
- Timing: a post goes out at once, with an optional end date.
- Who read it: the admin sees a count only.
- Announcements start off for every HOA until a Product Owner turns them on (the rule of `add-hoa-features`).
- Stopping the emails: yes. A link in each Important email, and a switch on the Account page (Mark, after reading the pros and cons).

**Assumptions added while writing (please check in review)**

- One post can be pinned. Admins can edit and delete, a changed post says "Edited", and all of it is in the audit trail.
- Title at most 100 characters, text at most 2,000. Plain text, and web addresses cannot be pressed.
- The photo is a JPEG or PNG of at most 10 MB. PDF is out.
- At most 3 Important posts a day for each HOA. Important and who sees a post are fixed when the post goes out (from the review of this proposal).
- The link that stops the emails works without signing in and does not end. The limit on wrong links is 10 in 10 minutes from one network address. Getting the emails again needs the Account page.
- The email is sent once, when the post goes out. It has the title, the start of the text and a link, never the photo.
- A post counts as seen by a person once it was shown in their list or opened.
- A post without an end date stays until an admin ends or deletes it. Ended posts stay for admins until they delete them.
- Any HOA Admin can change or delete a post of another admin of the same HOA.
- Guards read the posts for everyone in their own app, where the samples will put them.

**Open risks**

- On the free email plan an Important post reaches a big village slowly or only in part.
- The app cannot stop an admin from writing something unfair about a resident. It only records who wrote it.
- Without phone notifications, a resident who does not open the app or the email learns nothing. That is a later change.

## Impact

- Depends on `add-auth`, `add-hoa-features`, `add-hoa-contact-and-payment-news` and the file storage of `add-manual-payment`.
- New data: posts, and which person has seen which post. One more kind of notification.
- New background work: sending the emails of an Important post.
- No new library and no new paid service.
