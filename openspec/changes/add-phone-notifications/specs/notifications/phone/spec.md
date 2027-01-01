# Spec Delta: notifications/phone

## Purpose

Sends what is in a person's bell to their phone as well, also while the app is closed, without showing names on a locked screen.

## ADDED Requirements

### Requirement: Turning notifications on for a device
A member, an HOA Admin or a guard of an HOA SHALL be able to turn notifications on for the device they use, and off again. A device SHALL always be saved for the person who is signed in. Nobody else SHALL be able to see or change it.

#### Scenario: Member turns it on
- **WHEN** a member presses Turn on notifications and allows them on the phone
- **THEN** the device is saved for that member, and it gets "Notifications are on for this device"

#### Scenario: Turned off on the Account page
- **WHEN** the person turns the switch of this device off
- **THEN** the device is taken off the list, and it gets nothing any more

#### Scenario: Same device twice
- **WHEN** a device that is already on is turned on again
- **THEN** it is on the list once

#### Scenario: Sixth device
- **WHEN** a person who has 5 devices turns on a sixth
- **THEN** the sixth is saved, and the one that was not used for the longest is taken off

#### Scenario: Shared phone
- **WHEN** a second person signs in on a device that is still on for a first person, and turns notifications on
- **THEN** the device belongs to the second person only, and news of the first person is never sent to it again

#### Scenario: Someone else's devices
- **WHEN** a person, an HOA Admin or a Product Owner asks the server for the devices or the choices of another person
- **THEN** the server refuses, and there is no route that lists them

#### Scenario: Not in an HOA
- **WHEN** an Estate Admin, a guard of an estate, a Product Owner or someone who waits for approval tries to turn notifications on
- **THEN** the server refuses, and the app offers them nothing

#### Scenario: Not signed in
- **WHEN** a device is sent to the server without a session
- **THEN** the server refuses, and nothing is saved

### Requirement: The address of a device
The server SHALL only accept a device whose address is a secure address of a known carrying service, and SHALL never call another address.

#### Scenario: Known carrying service
- **WHEN** a device gives an address at the carrying service of Apple, Google, Mozilla or Microsoft
- **THEN** it is saved

#### Scenario: Address of someone's choice
- **WHEN** a device is sent with an address on another host, an inside address or an address without `https`
- **THEN** the server refuses, nothing is saved, and the server calls nothing

#### Scenario: Wrong shape
- **WHEN** the address or a key is missing, too long or not in the shape of the standard
- **THEN** the server refuses, and nothing is saved

#### Scenario: Look-alike host
- **WHEN** a device is sent with a host that only holds the name of a known carrying service, such as `push.apple.com.example.net` or `notpush.apple.com`
- **THEN** the server refuses, nothing is saved, and the server calls nothing

#### Scenario: Name, password or port in the address
- **WHEN** a device is sent with an address that has a user name or password in it, or a port other than the usual one
- **THEN** the server refuses, and nothing is saved

#### Scenario: Carrying service redirects
- **WHEN** a carrying service answers a notification with a redirect to another address
- **THEN** the server does not call that other address, and does not try that notification for that device again

### Requirement: What is sent
What is saved for the bell of a person in an HOA SHALL also be sent to each device that person turned on. Nothing else SHALL be sent.

#### Scenario: Visitor at the gate
- **WHEN** a guard checks in the visitor of a member who has a device on
- **THEN** the device gets a notification, also while the app is closed, and the bell has the same news

#### Scenario: Payment decided
- **WHEN** an admin approves or rejects the payment of a member who has a device on
- **THEN** the device gets a notification

#### Scenario: Announcement
- **WHEN** an admin posts for everyone
- **THEN** every member, admin and guard of that HOA who has a device on gets a notification

#### Scenario: Two devices
- **WHEN** a person has a phone and a computer on
- **THEN** both get the notification

#### Scenario: Nobody turned it on
- **WHEN** something happens for a person who has no device on
- **THEN** nothing is sent, and the bell and the emails are as before

#### Scenario: Guard and a post for residents
- **WHEN** an admin posts for residents only
- **THEN** no guard gets a notification, and nothing about the post is sent to a device of a guard

#### Scenario: Another HOA
- **WHEN** something happens in one HOA
- **THEN** no device of a person of another HOA gets anything about it

#### Scenario: Emails stay
- **WHEN** news that is emailed today happens for a person who has a device on
- **THEN** the email is still sent

### Requirement: Guards and announcements
A guard SHALL get a notification for every post they may see. Nothing else about announcements SHALL change for a guard: no email for a post that is not Important, and no bell.

#### Scenario: Post that is not Important
- **WHEN** an admin posts for everyone without marking it Important, and a guard has a device on
- **THEN** the guard gets the notification, and no email

#### Scenario: Guard asks for the bell
- **WHEN** a guard asks the server for the news of the bell or its number
- **THEN** the server refuses, as it did before this change

#### Scenario: Count of readers
- **WHEN** an admin looks at how many have seen a post
- **THEN** the count is as before: the rows made for guards change nothing in it

### Requirement: What a notification says
A notification SHALL say what happened and where, under the name of the HOA. It SHALL never hold the name of a visitor, a plate number, a note, a reason, an amount or the text of a post.

#### Scenario: Visitor checked in
- **WHEN** Ana Cruz, with plate NAB 5521, is checked in at North Gate
- **THEN** the notification says "Your visitor checked in at North Gate." and holds no name and no plate

#### Scenario: Payment approved
- **WHEN** a payment of ₱1,500.00 is approved
- **THEN** the notification says "Your payment was approved." and holds no amount

#### Scenario: Entry refused or payment rejected
- **WHEN** a visitor is refused or a payment is rejected, with a reason
- **THEN** the notification says that it happened, and holds no reason

#### Scenario: Announcement title
- **WHEN** an admin posts "No water on Saturday" and marks it Important
- **THEN** the notification says "Important: No water on Saturday" and holds none of the text of the post

#### Scenario: New kind of news without a sentence
- **WHEN** a later change adds a kind of news to the bell and gives it no sentence
- **THEN** a test fails, so that nothing is ever sent with the details of the bell by default

### Requirement: Tapping a notification
A tap SHALL open the app at the thing the notification is about, and SHALL never open another site.

#### Scenario: Tap on a visitor notification
- **WHEN** a signed-in member taps the notification about a visitor
- **THEN** the app opens at that pass

#### Scenario: Signed out
- **WHEN** someone who is signed out taps a notification
- **THEN** the sign-in page opens, and after signing in the page the notification was about

#### Scenario: Post is gone
- **WHEN** someone taps the notification of a post that was deleted or has ended
- **THEN** the app says that the post is not there any more

#### Scenario: Address outside the app
- **WHEN** a message reaches the device with an address that is not a path of the app
- **THEN** the tap opens the first page of the app instead

### Requirement: Groups
A person SHALL be able to turn off each group of notifications they can get: Visitors and passes, Payments and bills, Announcements. A choice SHALL count for all their devices, and SHALL be theirs only.

#### Scenario: Group turned off
- **WHEN** a member turns Visitors and passes off, and their visitor is checked in
- **THEN** no device of that member gets a notification, and the bell still has the news

#### Scenario: Other groups stay on
- **WHEN** a member turned Visitors and passes off, and an admin posts an announcement
- **THEN** the member gets the notification of the announcement

#### Scenario: Groups of a guard
- **WHEN** a guard opens the Account page
- **THEN** it has the switch for Announcements only

#### Scenario: Feature that is off
- **WHEN** gate passes are off for the HOA
- **THEN** the Account page has no switch for Visitors and passes

#### Scenario: Policy pages changed
- **WHEN** the privacy policy or the terms change, and a person turned every group off but has a device on
- **THEN** the device gets the notification about it

#### Scenario: Choice of another person
- **WHEN** a person sends the server a choice for another person
- **THEN** the server refuses, and nothing changes

### Requirement: Asking to turn them on
The app SHALL offer notifications with a card, once for each device, and SHALL keep the switch on the Account page. It SHALL only ask the phone's question after a press.

#### Scenario: Card after sign-in
- **WHEN** a member of an HOA that has the feature on signs in on a phone that can show notifications
- **THEN** the first page has a card with Turn on notifications and Not now

#### Scenario: Not now
- **WHEN** the person presses Not now
- **THEN** the card is gone and does not come back on that device, and the Account page still has the switch

#### Scenario: iPhone in Safari
- **WHEN** a member opens the app in Safari on an iPhone, where it is not on the Home Screen
- **THEN** the card says how to add the app to the Home Screen, and has no button that cannot work

#### Scenario: Phone says no
- **WHEN** the person answered "don't allow" to the phone's question
- **THEN** there is no card, and the Account page says that notifications are blocked in the settings of the phone and how to allow them

#### Scenario: Cannot show notifications
- **WHEN** the browser or the phone cannot do this, such as an iPhone older than iOS 16.4
- **THEN** there is no card and no switch, and nothing else in the app changes

### Requirement: When nothing is sent
The server SHALL check again just before it sends, and SHALL NOT send to a person who may no longer get the news.

#### Scenario: Removed member
- **WHEN** a member is removed from the HOA
- **THEN** their devices are taken off the list at once, and nothing that waited is sent

#### Scenario: Locked or waiting for approval
- **WHEN** news is due for a person whose account is locked, or who is not approved yet
- **THEN** nothing is sent to them

#### Scenario: Post deleted before sending
- **WHEN** a post is deleted or ends before its notification went out
- **THEN** the notification is not sent

#### Scenario: Signed out
- **WHEN** a person signs out on a device
- **THEN** that device gets nothing any more, and their other devices still do

#### Scenario: Signed out without a connection
- **WHEN** a person presses Sign out while the server cannot be reached, or after their session has ended
- **THEN** the device ends its own address, nothing shows on it any more, and the server takes it off the list at its next try

#### Scenario: Password changed
- **WHEN** a person changes or resets their password
- **THEN** every other device of theirs is taken off the list, with the other sessions

#### Scenario: Turn off everywhere
- **WHEN** a person presses Turn off everywhere
- **THEN** none of their devices gets anything any more, also a phone they no longer have

### Requirement: Carrying services that fail
Sending SHALL never hold up or undo what happened. The server SHALL try again for news that is still useful later, and SHALL take a device off the list when its carrying service says it is gone.

#### Scenario: Carrying service is down
- **WHEN** a payment is approved while the carrying service cannot be reached
- **THEN** the payment is approved, the bell has the news, and the notification is tried again every hour for up to 24 hours

#### Scenario: Gate news is not sent late
- **WHEN** a visitor is checked in while the carrying service cannot be reached
- **THEN** the check-in is saved, the bell has the news, and the notification is not tried again

#### Scenario: Device is gone
- **WHEN** the carrying service answers that a device no longer exists
- **THEN** the device is taken off the list, and the other devices of the person still get the notification

#### Scenario: Job runs twice
- **WHEN** the job that tries again runs twice at the same moment
- **THEN** each device gets the notification once

#### Scenario: One of two devices failed
- **WHEN** a person has two devices, and the carrying service of one could not be reached for news about a payment
- **THEN** the later try goes to that one device only, and the other device does not show the notification twice

#### Scenario: Answer that will not change
- **WHEN** the carrying service refuses a notification with an answer other than "gone", such as a refused key or a message that is too large
- **THEN** it is not tried again for that device, the device stays on the list, and the log has a line with ids only

#### Scenario: Too many at once
- **WHEN** the carrying service answers that there are too many requests, for news about a payment
- **THEN** it is tried again later, like a carrying service that is down

#### Scenario: Server stops in the middle
- **WHEN** the server stops after it started a try for a device and before the answer came, for news about a payment
- **THEN** a later run tries that device again, and the phone shows the notification once

#### Scenario: Large post
- **WHEN** an admin posts for 2,000 people
- **THEN** the post is saved at once, and the notifications go out afterwards in the background

### Requirement: Phone notifications as a feature of an HOA
Phone notifications SHALL be a feature with a switch, and SHALL start off for every HOA. While it is off, nothing SHALL be sent for that HOA, its routes SHALL be refused, and nothing about it SHALL show. Nothing SHALL be deleted.

#### Scenario: HOA where nobody turned it on
- **WHEN** a member of such an HOA signs in
- **THEN** there is no card and no switch, and the server refuses the routes

#### Scenario: Turned off with devices on
- **WHEN** a Product Owner turns it off while people have devices on
- **THEN** they first see how many people, as a count, and after that nothing is sent

#### Scenario: Turned on again
- **WHEN** it is turned on again
- **THEN** the devices and the choices are as they were, and what happened while it was off is not sent

#### Scenario: Admin looks for who has it on
- **WHEN** an HOA Admin or a Product Owner looks at a member, at the audit trail or at the support view
- **THEN** nothing there says whether that person has notifications on

### Requirement: Logs without content
Logs SHALL hold ids only for devices and notifications.

#### Scenario: Notification in the logs
- **WHEN** a notification is sent, fails or is skipped
- **THEN** the log line holds the ids and the answer code, and never the address of the device, its keys or what the notification says
