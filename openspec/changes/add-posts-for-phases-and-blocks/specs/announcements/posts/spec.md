# Spec Delta: announcements/posts

## MODIFIED Requirements

### Requirement: Who sees an announcement
For each post the admin SHALL choose Everyone, Residents only, or some phases or blocks when they post it. An edit SHALL NOT change who sees a post. HOA Admins SHALL see every post of their HOA. Members SHALL see posts for everyone, posts for residents, and posts for the phase or block of their lot (`announcements/places`). Guards SHALL see posts for everyone, never posts for residents, and posts for phases or blocks only when the admin chose so. Nobody outside the HOA SHALL see any post.

#### Scenario: Post for everyone
- **WHEN** a post is for everyone
- **THEN** members, guards and admins of that HOA see it

#### Scenario: Guard and a post for residents
- **WHEN** a post is for residents only
- **THEN** a guard does not see it in the list, in the bell or by its address, cannot load its photo, and gets no email about it

#### Scenario: Edit tries to change who sees it
- **WHEN** an edit is sent to the server with a different choice of who sees the post
- **THEN** the server refuses it, the post is as it was, and what guards see in the list, the bell and by email does not change

#### Scenario: Another HOA
- **WHEN** a person of another HOA asks for the posts of this HOA
- **THEN** they get nothing of it

#### Scenario: Estate Admin or visitor
- **WHEN** an Estate Admin, or a visitor with the link of a pass, asks for the list, one post, its photo or the count
- **THEN** the server refuses each of them

#### Scenario: Not approved, removed or locked
- **WHEN** a person who waits for approval, was removed or is locked asks for the posts
- **THEN** the server refuses

#### Scenario: Joined later
- **WHEN** a person is approved after a post went out
- **THEN** they see the post while it has not ended, not marked as new, and get no email about it

### Requirement: New announcements
The app SHALL mark a post that a person has not seen yet, and the bell SHALL tell them about it. The bell SHALL only hold news of posts that the person may see now. For a post for phases or blocks that depends on the lot the person has now.

#### Scenario: New post
- **WHEN** an admin posts, and a member opens the app
- **THEN** the bell has news with the title of the post, and the post is marked as new in the list

#### Scenario: News of a post that is gone
- **WHEN** a post is deleted, or has ended
- **THEN** the bell of a member no longer has news about it

#### Scenario: No posts yet
- **WHEN** an HOA has no posts
- **THEN** the list says so, and for an admin it has the button to write the first one

#### Scenario: Many posts
- **WHEN** an HOA has 25 posts and a member opens the list
- **THEN** they get the first 10, the pinned one and then the newest first, and can load the next 10

#### Scenario: Seen
- **WHEN** the member has opened the list
- **THEN** the post is no longer marked as new

#### Scenario: Posts from before someone joined
- **WHEN** a person is approved into an HOA that has posts from before that day, and opens the list for the first time
- **THEN** none of those posts is marked as new, and a post that goes out afterwards is

#### Scenario: News after moving to another block
- **WHEN** a member has news of a post for Block 5 only, and moves to a lot in Block 6
- **THEN** their bell no longer has that news

### Requirement: How many have seen it
An HOA Admin SHALL see, for each post, how many of the people who may see it have seen it, except for a post for phases or blocks with fewer than 5 residents in them (`announcements/places`). The server SHALL never give out who they are.

#### Scenario: Count
- **WHEN** 84 of the 120 people who may see a post have opened the list
- **THEN** the admin sees "84 of 120 have seen it"

#### Scenario: Someone who has seen it is removed
- **WHEN** 84 of 120 people have seen a post, and one of those 84 is removed from the HOA
- **THEN** what the server knew about which posts they had seen is deleted, and the count is 83 of 119

#### Scenario: Member asks for the count
- **WHEN** a member or a guard asks the server for the count
- **THEN** the server refuses

#### Scenario: No names
- **WHEN** an admin or a Product Owner reads a post by any route
- **THEN** the answer holds no names or ids of readers
