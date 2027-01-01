# Proposal: Announcements for some phases or blocks (add-posts-for-phases-and-blocks)

## Why

Today an announcement goes to everyone in the HOA, or to all residents. News that is only about a few streets, such as water work in one block, then reaches the whole village. People learn to ignore posts that are not for them, and miss the one that is.

This change lets an HOA Admin send a post to the phases and blocks it is about. `add-announcements` left it out on purpose. Mark asked for it on January 2, 2027 and answered the questions in the grill log below.

It builds on `add-announcements` for posts, on `add-gate-pass` for the phases of an HOA, and on `add-phone-notifications`, which sends the news of a post to phones.

## Who it is for

| Role | What they can do in this change |
| --- | --- |
| **HOA Admin** | Pick one or several phases and blocks for a new post, see how many people that reaches, and choose whether guards see it too. They still see every post of their HOA. |
| **HOA Member** (owner or tenant) | See the posts for their own phase and block, with who each is for. Never a post for another phase or block only. |
| **Security** | See such a post only when the admin turned on "Guards see it too". |
| **Product Owner** | See in the support view who a post was for. They cannot post. |
| **Estate Admin**, **Visitor** | Nothing, as today. |

## What Changes

- **A third choice for who sees a post.** Beside Everyone and Residents only, the form has **Some phases or blocks**. The admin ticks any phases and blocks. A phase covers all its lots.
- **How the app knows the block.** From the name of the lot: "Block 3, Lot 12" and "Blk 3 Lot 12" are both in Block 3. Nothing has to be filled in. The same block number in two phases is two blocks, shown as "Phase 1, Block 3" and "Phase 2, Block 3".
- **Lots without a block in their name** can be reached by their phase only. The form says how many there are.
- **Guards.** A switch **Guards see it too**, off at first. It is there for this third choice only.
- **How many it reaches.** The form shows the number of people before the post goes out, as it does for the other two choices.
- **On the post.** Readers see who it is for, such as "For Phase 2 and Block 5", so they know it concerns their part.
- **Everything else follows.** The bell, the emails of Important posts, notifications on phones, the photo and the count of who has seen it go to the same people as the post, and to nobody else.
- **Fixed once it is out.** The places and the switch for guards cannot be changed by an edit, like who sees a post today.
- **The look** of the new choice is chosen by Mark from samples before anything is built.

## Out of scope

- A post for one street, one lot, or chosen people.
- A post for owners only or tenants only.
- A Block field on the lot list, and renaming lots in bulk.
- Changing who sees a post after it went out.
- Groups that an admin saves to use again.
- A list of posts filtered by phase or block.
- A switch of its own. It is part of Announcements and goes on and off with it.

## Capabilities

### New Capabilities

- `announcements/places`: sending a post to phases and blocks, who then sees it, and which block a lot is in.

### Modified Capabilities

- `announcements/posts`, from `add-announcements`, which has to be archived before this change:
  - "Who sees an announcement" gets the third choice. Guards still never see a post for residents only.
  - "New announcements": what the bell holds also depends on the reader's lot.
  - "How many have seen it": no count for a post for phases or blocks with fewer than 5 residents.

The two choices of today work as before.

## What can go wrong

Each item says how the change handles it, or marks it as an accepted risk.

### Failures

- **The network drops while an admin posts.** As today: the post is saved whole, with its places, or not at all, and trying again never makes two. Handled.
- **The list of phases and blocks does not load.** The form says so, and the other two choices still work. Handled.
- **Emails or phones fail.** As today, with the second tries they already have. Handled.

### Bad input

- **Nothing is picked.** The form says to pick at least one phase or block. Handled.
- **A phase or block that does not exist, or is of another HOA.** The server refuses it. Handled, with tests.
- **More than 50 places.** Refused. An admin with so many picks whole phases, or Residents only. Handled.
- **Places sent with Everyone or Residents only.** The server refuses it, so a post never says one thing and does another. Handled.

### Misuse and abuse

- **Posting to many blocks to get around the limit of 3 Important posts a day.** One post counts as one, whatever it reaches, and the limit is for the whole HOA. Handled.
- **Singling out a home.** A block with one household can be picked, so a post could be aimed at one family. Accepted risk: every post is in the audit trail with who wrote it, and the form says not to name residents.
- **Calling the server without the app.** Every route checks the role, the HOA, the switch and the place of the reader. Handled, with tests.

### Permissions (who must NOT be able to do this)

- A member must not see a post for another phase or block: not its text, its title in the bell, its photo, its email or a notification on a phone, also when they know its number. Handled, with tests.
- A guard must not see such a post unless the admin chose it. Handled, with tests.
- Nobody but an HOA Admin of the same HOA can choose places or see how many they reach. Handled, with tests.
- An admin must not pick or learn about the phases and blocks of another HOA. Handled, with tests.

### Resident privacy

- **The count of a small group gives away who read.** "1 of 1 has seen it" names a person in all but the name. With fewer than 5 residents in its places the admin sees no count, only that it is a small group. Admins and guards do not count towards the 5. Handled.
- The number of people a choice reaches tells an admin nothing new: admins have the list of members.
- A reader sees which phases and blocks a post is for, and nothing about who lives there.
- The audit trail holds which places were chosen. Logs hold ids only.

### Edge cases

- **An HOA with no phases, and no blocks in its lot names.** The third choice is not there. Handled.
- **Someone moves to a lot in another block, or joins later.** What they see follows their lot now. They see the posts of their new place that still show, without the mark New and with no old emails, and no longer those of the old place. Handled.
- **A lot is renamed.** It belongs to the block of its new name from then on. Handled.
- **The last lot of a block is renamed, or a phase is taken from the HOA.** A post that was only for that place is seen by admins only. It never goes to everyone instead. A phase that a post names cannot be deleted, as one with lots cannot today. Handled.
- **A phase and one of its blocks are both picked.** People there get the post once. Handled.
- **Nobody lives there yet.** The form says that it reaches nobody now. The admin can still post, for people who join. Handled.
- **Block names with letters, such as Block 5A, or a zero in front, such as Block 05.** 5A is a block of its own, and 05 is the same as 5. Handled.
- **A lot name that says it another way, such as "B3 L12" or only "12".** It has no block for the app. The admin renames the lot, or picks the phase. Accepted risk, and the form says how many such lots there are.
- **A village with hundreds of blocks.** They are listed under their phase, which opens and closes. Handled.
- **Posts from before this change.** They stay as they are. Handled.

## Grill log

Mark answered these as multiple choice on January 2, 2027.

**Decisions**

- How many places one post can go to: one or several, phases and blocks together.
- How the app knows the block of a lot: from the lot name. Not a field that someone fills in.
- Guards: the admin chooses each time, off at first.

**Assumptions added while writing (please check in review)**

- The words the app reads are Block and Blk, in capitals or not, with a number or letters after them.
- The places and the switch for guards are fixed once a post is out, like who sees it today.
- At most 50 places for a post.
- Readers see who a post is for.
- With fewer than 5 residents in the places, not counting admins and guards, there is no count of who has seen it. This is for posts to phases and blocks only. The other posts keep their count.
- It is part of Announcements and has no switch of its own.

**Open risks**

- Lots that are not named with a block cannot be reached by block. How many there are in a real village is only known once its lot list is in.

## Impact

- Depends on `add-announcements`, `add-gate-pass` and `add-phone-notifications`, all built.
- New data: the places of a post, and the block of a lot, worked out from its name.
- No new library and no new paid service.
