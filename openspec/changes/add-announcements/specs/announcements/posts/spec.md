# Spec Delta: announcements/posts

## Purpose

Lets the HOA Admins of a village tell its residents and guards something in the app, and by email when it is important.

## ADDED Requirements

### Requirement: Posting an announcement
An HOA Admin SHALL be able to post an announcement for their own HOA with a title of at most 100 characters, a text of at most 2,000 characters and at most one photo. It SHALL go out at once. Nobody else SHALL be able to post.

#### Scenario: Admin posts
- **WHEN** an HOA Admin posts a title and a text
- **THEN** the post is in the list of their HOA, with the day and "HOA office" as the sender

#### Scenario: Member or guard tries to post
- **WHEN** a member, a guard, an Estate Admin or a Product Owner sends a post to the server
- **THEN** the server refuses, and nothing is saved

#### Scenario: Missing or too long
- **WHEN** the title or the text is empty or too long
- **THEN** the post is not saved, and the form says what to change

#### Scenario: Sent twice
- **WHEN** the same post is sent twice because the network dropped
- **THEN** there is one post

#### Scenario: Request key of someone else
- **WHEN** an admin sends a post with a request key that an admin of another HOA used
- **THEN** a new post is saved in their own HOA, and nothing of the other HOA is returned

#### Scenario: Request key of another admin of the same HOA
- **WHEN** an admin sends a post with a request key that another admin of their HOA used
- **THEN** a new post is saved as theirs, and the post of the other admin is not returned

#### Scenario: Text with code in it
- **WHEN** the text holds HTML or a script
- **THEN** readers see it as plain text, and nothing runs

### Requirement: Photo of an announcement
A post MAY have one photo, a JPEG or a PNG. The server SHALL check that it is a real picture, make it smaller and remove its hidden details before storing it. Only people who may see the post SHALL be able to load it.

#### Scenario: Post with a photo
- **WHEN** an admin adds a JPEG to a post
- **THEN** readers see the photo under the text

#### Scenario: File that is not a picture
- **WHEN** an admin adds a PDF, or a file that only has the name of a picture
- **THEN** the post is not saved, and the form says to use a JPEG or PNG

#### Scenario: Storage is down
- **WHEN** the photo cannot be stored
- **THEN** the post is not saved, what was typed stays, and the admin is told to try again

#### Scenario: Post fails after the photo was stored
- **WHEN** the photo is stored and the post is then refused
- **THEN** the photo is removed from storage

#### Scenario: Photo that was left behind
- **WHEN** the daily job finds a stored photo that no post points to and that is older than a day
- **THEN** it removes it, and a photo of a post is never removed by it

#### Scenario: Someone from another HOA asks for the photo
- **WHEN** a person who may not see the post asks the server for its photo
- **THEN** the server refuses

### Requirement: Who sees an announcement
For each post the admin SHALL choose Everyone or Residents only when they post it. An edit SHALL NOT change who sees a post. Members and HOA Admins SHALL see both kinds. Guards SHALL see only posts for everyone. Nobody outside the HOA SHALL see any post.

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
The app SHALL mark a post that a person has not seen yet, and the bell SHALL tell them about it.

#### Scenario: New post
- **WHEN** an admin posts, and a member opens the app
- **THEN** the bell has news with the title of the post, and the post is marked as new in the list

#### Scenario: Many posts
- **WHEN** an HOA has 25 posts and a member opens the list
- **THEN** they get the first 10, the pinned one and then the newest first, and can load the next 10

#### Scenario: Seen
- **WHEN** the member has opened the list
- **THEN** the post is no longer marked as new

#### Scenario: Posts from before someone joined
- **WHEN** a person is approved into an HOA that has posts from before that day, and opens the list for the first time
- **THEN** none of those posts is marked as new, and a post that goes out afterwards is

### Requirement: Important announcements
An admin SHALL be able to mark a post Important when they post it. Only then it SHALL also be emailed, once, to everyone who may see it and has not stopped these emails. An edit SHALL NOT change whether a post is Important. An HOA SHALL have at most 3 Important posts a day.

#### Scenario: Important post
- **WHEN** an admin posts an Important announcement
- **THEN** each person who may see it gets one email with the title, the start of the text and a link into the app, and without the photo

#### Scenario: Not important
- **WHEN** a post is not marked Important
- **THEN** no email is sent

#### Scenario: Email service is down
- **WHEN** the email service does not answer
- **THEN** the post shows in the app at once, and the emails are tried again every hour for at most 3 days

#### Scenario: Fourth Important post of a day
- **WHEN** an admin marks a fourth post of the same day Important
- **THEN** the post is not saved, and the form says to post it without Important or tomorrow

#### Scenario: Two admins post the third and fourth at once
- **WHEN** an HOA has 2 Important posts today, and two admins post an Important one at the same moment
- **THEN** one is saved and the other is refused

#### Scenario: Edited
- **WHEN** an Important post is edited
- **THEN** no second email is sent

#### Scenario: Edit tries to turn Important on or off
- **WHEN** an edit is sent to the server with a different value for Important
- **THEN** the server refuses it, the post is as it was, and no email is sent

#### Scenario: Removed before the email went out
- **WHEN** a person is removed, or the post is deleted, before their email was sent
- **THEN** that email is not sent

#### Scenario: Locked or not approved yet
- **WHEN** an Important post goes out while a person is locked or still waits for approval
- **THEN** no email about it is made for them, and one that waited from before they were locked is not sent

### Requirement: Stopping the emails
Every Important email SHALL have a link that stops these emails for the person it was sent to, without signing in. A signed-in person SHALL be able to stop them and get them again on their Account page. Someone who stopped them SHALL still see every post in the app. Nobody else SHALL see or change this choice. The server SHALL refuse a network address for 10 minutes after more than 10 wrong links in 10 minutes.

#### Scenario: Link in the email
- **WHEN** a member opens the link in an Important email and presses the button on that page
- **THEN** the next Important post is not emailed to them, and they still see it in the app and the bell

#### Scenario: Stopped while an email waits
- **WHEN** a person stops the emails while one to them has not been sent yet
- **THEN** that email is not sent

#### Scenario: Second email
- **WHEN** a person gets a second Important email
- **THEN** its link works like the one in the first

#### Scenario: Only opened
- **WHEN** the link is opened and the button is not pressed
- **THEN** nothing changes

#### Scenario: Wrong link
- **WHEN** someone opens a link with a token that is changed or unknown
- **THEN** the page says the link does not work, and nobody's choice changes

#### Scenario: Too many wrong links from one address
- **WHEN** one network address has sent more than 10 wrong links in 10 minutes
- **THEN** the server refuses every link from that address for 10 minutes, also a right one, and the page says to try again later

#### Scenario: Getting them again
- **WHEN** the member turns the emails on again on their Account page
- **THEN** the next Important post is emailed to them

#### Scenario: Link cannot turn them on
- **WHEN** someone uses the link of a person who stopped the emails
- **THEN** the emails stay stopped, and nothing else about the account can be read or changed

#### Scenario: Admin looks for who stopped
- **WHEN** an HOA Admin or a Product Owner reads a post, its count or the members
- **THEN** nothing says who stopped the emails

### Requirement: Reading only
Nobody SHALL be able to comment on or react to a post. Each post SHALL show the HOA office contact for questions.

#### Scenario: Member reads a post
- **WHEN** a member opens a post
- **THEN** there is no field to answer, and the HOA office contact is under it

#### Scenario: HOA without a contact
- **WHEN** the HOA has not filled in its contact
- **THEN** the post shows without it

### Requirement: End date
A post MAY have an end date. After the end of that day in the HOA's time, members and guards SHALL no longer see it. Admins SHALL still find it under Ended.

#### Scenario: Day after the end date
- **WHEN** the end date of a post has passed
- **THEN** a member does not see it, and an admin finds it under Ended

#### Scenario: Ended by hand
- **WHEN** an admin ends a post that has no end date, or a later one
- **THEN** members and guards no longer see it at once, the admin finds it under Ended, and the audit trail says who ended it

#### Scenario: Shown again
- **WHEN** an admin saves an ended post with an end date of today or later, or with none
- **THEN** members and guards see it again

#### Scenario: End date in the past
- **WHEN** an admin sets an end date before today
- **THEN** the post is not saved, and the form says to choose today or later

### Requirement: Pinned announcement
One post of an HOA at a time MAY be pinned. It SHALL be first in the list.

#### Scenario: Pinning another one
- **WHEN** an admin pins a post while another is pinned
- **THEN** only the new one is pinned

#### Scenario: Pinned post ends
- **WHEN** the end date of the pinned post has passed
- **THEN** members and guards do not see it, and no post is first because of a pin

#### Scenario: Pinning is recorded
- **WHEN** an admin pins a post or takes it down
- **THEN** the audit trail of the HOA says who did it and when

#### Scenario: Two admins pin at once
- **WHEN** two admins pin different posts at the same moment
- **THEN** one post is pinned

#### Scenario: Member tries to pin
- **WHEN** a member sends a pin to the server
- **THEN** the server refuses

### Requirement: Changing and deleting
An HOA Admin SHALL be able to edit, end or delete any post of their own HOA. An edited post SHALL say that it was edited. A deleted post SHALL be gone for everyone, with its photo and with who has seen it. Each of these SHALL be in the audit trail of the HOA.

#### Scenario: Edited post
- **WHEN** an admin changes the text of a post
- **THEN** readers see the new text with "Edited" and the day

#### Scenario: Deleted post
- **WHEN** an admin deletes a post
- **THEN** nobody sees it any more, its photo cannot be loaded, and the audit trail says who deleted it

#### Scenario: Post of another HOA
- **WHEN** an admin tries to edit, end or delete a post of another HOA
- **THEN** the server refuses, and the post is as it was

#### Scenario: Member or guard tries to change a post
- **WHEN** a member or a guard of the same HOA sends an edit, an end or a delete of a post to the server
- **THEN** the server refuses each of them, and the post is as it was

#### Scenario: Product Owner or Estate Admin tries to change a post
- **WHEN** a Product Owner or an Estate Admin sends an edit, a pin, an end or a delete of a post to the server
- **THEN** the server refuses each of them, and the post is as it was

### Requirement: How many have seen it
An HOA Admin SHALL see, for each post, how many of the people who may see it have seen it. The server SHALL never give out who they are.

#### Scenario: Count
- **WHEN** 84 of the 120 people who may see a post have opened the list
- **THEN** the admin sees "84 of 120 have seen it"

#### Scenario: Member asks for the count
- **WHEN** a member or a guard asks the server for the count
- **THEN** the server refuses

#### Scenario: No names
- **WHEN** an admin or a Product Owner reads a post by any route
- **THEN** the answer holds no names or ids of readers

### Requirement: Announcements as a feature of an HOA
Announcements SHALL be a feature with a switch, and SHALL start off for every HOA. While it is off, everyone in that HOA SHALL be refused, nothing about it SHALL show, and no email SHALL be sent. Nothing SHALL be deleted.

#### Scenario: HOA where nobody turned it on
- **WHEN** an admin or a member of such an HOA opens the app
- **THEN** there is nothing about announcements, and the server refuses its routes

#### Scenario: Turned off with posts
- **WHEN** a Product Owner turns it off while posts are showing
- **THEN** they first see how many, and after that the posts and their news in the bell are hidden

#### Scenario: Turned on again
- **WHEN** it is turned on again
- **THEN** the posts are back as they were

#### Scenario: Emails that waited
- **WHEN** it is turned off while emails of an Important post wait, and turned on again
- **THEN** the emails that are younger than 3 days are sent, and the older ones are not

### Requirement: Support view
A Product Owner SHALL be able to read the announcements of an HOA through the support view. They SHALL NOT be able to change them, and each look SHALL be recorded.

#### Scenario: Product Owner reads
- **WHEN** a Product Owner opens the announcements of an HOA in the support view
- **THEN** they see the posts, and the look is in the audit trail

#### Scenario: Product Owner tries to post
- **WHEN** a Product Owner sends a post for an HOA
- **THEN** the server refuses
