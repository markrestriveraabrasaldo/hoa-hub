# Spec Delta: announcements/places

## Purpose

Sends an announcement to the phases and blocks it is about, and to nobody else.

## ADDED Requirements

### Requirement: Sending a post to phases and blocks
An HOA Admin SHALL be able to send a post to one or several phases and blocks of their own HOA. The places SHALL be fixed when the post goes out.

#### Scenario: Post to two places
- **WHEN** an admin picks Phase 2 and Phase 1, Block 5, and posts
- **THEN** every active member with a lot in Phase 2, or in Block 5 of Phase 1, sees the post, and nobody else but the admins does

#### Scenario: Phase and one of its blocks
- **WHEN** an admin picks Phase 2 and also Block 3 of Phase 2
- **THEN** a member in that block gets the news once, and counts once in the number of people

#### Scenario: Number of people
- **WHEN** an admin picks places in the form
- **THEN** the form says how many people the post reaches before it goes out

#### Scenario: Nobody lives there yet
- **WHEN** the places have no active member
- **THEN** the form says that it reaches nobody now, and the admin can still post

#### Scenario: Nothing picked
- **WHEN** an admin chooses Some phases or blocks and picks none
- **THEN** the post is refused, with what to do

#### Scenario: Place that is not there
- **WHEN** a request names a phase or block that does not exist or belongs to another HOA
- **THEN** the server refuses it, with the same answer for both, and saves nothing

#### Scenario: Too many places
- **WHEN** a request names more than 50 places
- **THEN** the server refuses it

#### Scenario: Places with another choice
- **WHEN** a request for Everyone or Residents only also names places
- **THEN** the server refuses it

#### Scenario: Guards switch with another choice
- **WHEN** a request for Everyone or Residents only also has the choice about guards
- **THEN** the server refuses it

#### Scenario: Edit tries to change the places
- **WHEN** an edit of a post names places or the choice about guards
- **THEN** the server refuses it, and the same people see the post as before

#### Scenario: HOA without phases and blocks
- **WHEN** the HOA has no phases, and no lot name has a block
- **THEN** the form has the two choices of before, and no third one

#### Scenario: Places do not load
- **WHEN** the list of phases and blocks cannot be loaded
- **THEN** the form says so, and Everyone and Residents only still work

#### Scenario: Member or guard asks for places
- **WHEN** a member or a guard asks the server for the places or for how many people they reach
- **THEN** the server refuses

### Requirement: Who sees such a post
A post for places SHALL be seen only by active members whose lot is in one of them, by the admins of the HOA, and by guards when the admin chose so. This SHALL hold for the list, the post itself, its photo, the bell, the email and notifications on phones.

#### Scenario: Member of another block
- **WHEN** a member whose lot is in no place of a post opens the list, asks for the post by its number, or asks for its photo
- **THEN** the post is not in the list, and the server answers as for a post that does not exist

#### Scenario: News of a post for others
- **WHEN** an Important post goes out for Block 5
- **THEN** a member of Block 6 gets no news in the bell, no email and no notification on a phone

#### Scenario: Guards chosen
- **WHEN** an admin turns on Guards see it too
- **THEN** the guards of the HOA see the post

#### Scenario: Guards not chosen
- **WHEN** an admin leaves that switch off
- **THEN** no guard sees the post, its title or its photo, and none gets an email or a notification

#### Scenario: Another HOA
- **WHEN** a member of another HOA, also one in a block with the same number, asks for the post
- **THEN** the server answers as for a post that does not exist

#### Scenario: Who it is for
- **WHEN** a member opens a post for their block
- **THEN** it says which phases and blocks it is for

### Requirement: Following the lot
Who sees a post for places SHALL follow the lot a person has now.

#### Scenario: Moved to another block
- **WHEN** a member moves from a lot in Block 5 to one in Block 6
- **THEN** they see the posts for Block 6 that still show, and no longer those for Block 5 only

#### Scenario: Moved before the email went out
- **WHEN** a member moves out of Block 5 while an email or a notification for Block 5 waits
- **THEN** it is not sent to them

#### Scenario: Joined later
- **WHEN** a person is approved for a lot in Block 5 after a post went out
- **THEN** they see it while it shows, without the mark New, and get no email for it

#### Scenario: Place that is gone
- **WHEN** no lot is in the place of a post any more
- **THEN** only the admins see the post, and it never goes to everyone

#### Scenario: Deleting a phase that a post names
- **WHEN** a Product Owner deletes a phase that belongs to no HOA any more and that a post still names
- **THEN** it is refused because the phase is in use, and the places of the post stay as they are

### Requirement: The block of a lot
The app SHALL read the block of a lot from its name. The same block in two phases SHALL be two blocks.

#### Scenario: Names with a block
- **WHEN** lots are named "Block 3, Lot 12", "Blk 3 Lot 12" and "BLOCK 03 LOT 12"
- **THEN** all three are in Block 3

#### Scenario: Block with a letter
- **WHEN** a lot is named "Block 5A, Lot 1"
- **THEN** it is in Block 5A, and not in Block 5

#### Scenario: Same block in two phases
- **WHEN** an admin picks Block 3 of Phase 1
- **THEN** members in Block 3 of Phase 2 do not see the post

#### Scenario: Name without a block
- **WHEN** lots are named "B3 L12" or "12"
- **THEN** they have no block, the form says how many such lots there are, and a post for their phase reaches them

#### Scenario: Renamed lot
- **WHEN** an admin renames a lot from "Block 3, Lot 12" to "Block 4, Lot 1"
- **THEN** it is in Block 4 from then on

### Requirement: Count of a small group
For a post for places, the server SHALL NOT give the seen count while fewer than 5 active members have a lot in its places. Admins and guards SHALL NOT count towards the 5.

#### Scenario: Four residents
- **WHEN** an admin looks at a post whose places have 4 active members
- **THEN** there is no count, and it says that the group is too small for one

#### Scenario: One household with admins and guards
- **WHEN** a post goes to a block with one resident, guards see it too, and the HOA has 4 admins and guards
- **THEN** there is no count, whoever has seen it

#### Scenario: Five residents
- **WHEN** an admin looks at a post whose places have 5 active members, in an HOA with 1 admin, and 2 of these 6 people have seen it
- **THEN** it says 2 of 6

### Requirement: Limits and records
A post for places SHALL follow the limits and records of every other post.

#### Scenario: Fourth Important post
- **WHEN** 3 Important posts went out today and an admin sends one to a single block
- **THEN** the server refuses it

#### Scenario: Audit trail
- **WHEN** a post for places goes out
- **THEN** the audit trail of the HOA says who posted it and for which places, and logs hold ids only

#### Scenario: Support view
- **WHEN** a Product Owner opens the announcements of an HOA in the support view
- **THEN** each such post says which places it is for and whether guards see it, and the look is in the audit trail of the HOA

#### Scenario: Announcements off
- **WHEN** Announcements is off for the HOA
- **THEN** the places cannot be asked for, and no such post shows
