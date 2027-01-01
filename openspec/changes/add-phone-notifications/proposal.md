# Proposal: Notifications on the phone (add-phone-notifications)

## Why

Today a person learns that their visitor is at the gate, that a payment was rejected or that the HOA posted something only when they open the app or read an email. The proposals for gate passes, payment news and announcements each left "notifications on the phone" for later, and `add-announcements` lists it as an open risk: someone who does not open the app or the email learns nothing.

This change sends what is in the bell to the phone as well, also while the app is closed. Mark asked for it on January 2, 2027 (Manila time) and answered the questions in the grill log below.

It builds on `add-gate-pass`, `add-hoa-contact-and-payment-news` and `add-announcements` for the news itself, on `add-auth` for roles and sessions, and on `add-hoa-features` for the switch.

## Who it is for

| Role | What they can do in this change |
| --- | --- |
| **HOA Member** (owner or tenant) | Turn notifications on for their phone. Get on the phone what their bell gets: visitors and passes, payments and bills, announcements, and a change of the policy pages. Turn each group off. |
| **HOA Admin** | The same, for what the bell of an admin gets. |
| **Security** of an HOA | Turn notifications on, for the announcements they may see. A guard has no other news in the app. |
| **Product Owner** | Turn Phone notifications on or off for an HOA, and see how many people there have them on. They get no notifications themselves. |
| **Estate Admin**, guards of an estate, people who wait for approval, **Visitor** | Nothing in this change. |

## What Changes

- **On the phone.** What is saved for the bell of a person is also sent to every device on which that person turned notifications on. It shows on the locked screen and in the list of notifications of the phone, with the name of the HOA above it.
- **What it says.** What happened, without names and without amounts: "Your visitor checked in at North Gate", "Your payment was approved", "You have overdue bills". An announcement shows its title, with "Important" before it when it is. The full details are in the app.
- **A tap** opens the app at the thing it is about: the pass, the payments, the post or the policy page. Someone who is signed out signs in first and then lands there.
- **Turning it on.** After sign-in a card offers **Turn on notifications**, once, with **Not now**. The phone then asks its own question. The card is gone after either answer. The Account page has the switch for this device at any time.
- **iPhone.** An iPhone only allows this for an app that was added to the Home Screen, on iOS 16.4 or newer. In Safari the card says how to add the app, in two steps, instead of offering the button. On Android it works in Chrome right away, and it also works in a browser on a computer.
- **Groups.** The Account page has one switch for each group the person can get: **Visitors and passes**, **Payments and bills**, **Announcements**. All are on at first. A switch counts for all devices of the person. News about a change of the privacy policy or the terms has no switch: it is rare and about the person's own data.
- **A first notification.** Right after a device is turned on it gets "Notifications are on for this device", so the person sees that it works.
- **Devices.** A person can have notifications on at most 5 devices. Signing out turns them off for that device. **Turn off everywhere** on the Account page does it for all devices, such as for a phone that was lost.
- **Emails stay as they are.** Nothing that is emailed today stops being emailed.
- **A switch.** Phone notifications is a feature of an HOA (`add-hoa-features`). It starts off for every HOA until a Product Owner turns it on. While it is off nothing is sent, the card and the switches are hidden, and nothing is deleted.
- **The look** of the card and of the part on the Account page is chosen by Mark from samples before anything is built.

## Out of scope

- SMS and messaging apps.
- Quiet hours in the app. The phone's own Do Not Disturb or Focus does that.
- A number on the app icon, sounds, pictures in a notification, and buttons on a notification, such as approving a pass from the locked screen.
- One summary for many notifications.
- Choosing groups for each device on its own.
- Notifications for Estate Admins and the guards of an estate, who are in no HOA, and for Product Owners.
- Notifications for someone who waits to be approved. They keep the emails they get today.
- Sending fewer emails to people who have notifications on.
- News that is not in the bell today.

## Capabilities

### New Capabilities

- `notifications/phone`: turning notifications on for a device, what is sent and what it says, the groups, and the switch.

### Modified Capabilities

None as spec deltas. This change adds to what earlier changes built:

- `add-hoa-features`: one more feature, Phone notifications, that starts off.
- `add-announcements`: inside the server, a guard gets a row of news for every post they may see, not only for an Important one, so that it can be sent to their phone. No requirement of its spec changes: a guard still has no bell, and still gets an email for an Important post only. The spec of this change has a requirement and tests for exactly that, so its folder stays untouched.
- `add-auth`: signing out, a changed or reset password and removing a member also turn notifications off for the devices concerned.

## What can go wrong

Each item says how the change handles it, or marks it as an accepted risk.

### Failures

- **The service of Apple, Google or Mozilla that carries notifications is down or slow.** What happened is saved and shows in the bell as today. Sending never holds up a check-in, a payment or a post. News about money, announcements and the policy is tried again every hour for up to 24 hours. News from the gate is not tried again, because it would come too late to help. Handled.
- **The phone is off or has no signal.** The carrying service keeps a notification for a while: 1 hour for the gate, 24 hours for the rest. After that it is dropped, and the bell still has it. Handled.
- **A notification never arrives.** Battery savers, Focus modes and the carrying services can delay or drop one. Accepted risk: the phone is an extra way to find out, never the only record. The bell and the emails stay.
- **Sign out is pressed with no connection.** The device ends its own address first, so nothing shows on it any more, and our server takes it off the list at its next try. Handled.
- **A device stopped accepting notifications**, such as after the app was removed. The carrying service says so on the next try, and the device is taken off the list. Handled.
- **The server secret is changed.** Every device then has to be turned on again, because the key the devices trust is made from it. The app does that by itself the next time it is opened, as long as the phone still allows notifications. Accepted risk: until then nothing arrives.
- **An iPhone older than iOS 16.4, or a browser that cannot do this.** No card and no switch. The person uses the bell and the emails. Accepted risk.

### Bad input

- What a device sends when it is turned on (an address of the carrying service and two keys) is checked for its shape and length. Handled.
- The address must be a secure address at one of the known carrying services (Apple, Google, Mozilla, Microsoft). Anything else is refused, so nobody can make our server call an address of their choice. That includes a host that only looks like one of them, an address with a name and password in it, and a carrying service that answers with a redirect, which is never followed. Calling an address that a person's browser gave is an exception to the rule SEC-11, the only one, and the design says how narrow it is kept. Handled.
- A carrying service that answers something other than "taken" or "gone", such as a refused key, is not tried again every hour. A server that stops in the middle of sending tries that device again later. Handled.

### Misuse and abuse

- **Someone turns on a device for another person's account.** A device is always saved for the person who is signed in. There is no way to name another account. Handled.
- **A shared phone.** When a second person signs in on a device that still has notifications on for the first one, the device moves to the second person, and the first one gets nothing there any more. Handled.
- **A lost or sold phone that was never signed out.** It keeps getting sentences without names until the person presses **Turn off everywhere**, or changes their password, which does the same for all other devices. Accepted risk, kept small by what a notification says.
- **Too many notifications.** A household with many visitors gets one for each check-in and check-out. A later one about the same pass takes the place of the earlier one on the screen, and the group can be turned off. An HOA cannot send more than its announcements, which have their own limit of 3 Important ones a day. Accepted risk for what remains.
- **Calling the server without the app.** Every route needs a signed-in person in an HOA that has the feature on, and changes only that person's own devices and choices. Handled, with tests.

### Permissions (who must NOT be able to do this)

- Nobody must see or change the devices or the choices of another person. Also not an HOA Admin or a Product Owner. Handled, with tests.
- A guard must not get a notification about a post for residents only. Handled, with tests.
- A person who was removed, is locked or waits for approval must not get any notification. Handled, with tests.
- An Estate Admin, a guard of an estate and a Product Owner must not be able to turn notifications on. Handled, with tests.
- A notification must not go out for an HOA whose switch is off, or about a feature that is off there. Handled, with tests.

### Resident privacy

- **The locked screen.** Other people can read a phone that lies on a table. A notification never has the name of a visitor, a plate number, a reason, an amount or the text of a post. It has the gate, what happened, and for an announcement its title.
- **Apple, Google, Mozilla and Microsoft carry the notification.** It is locked with keys that only the phone has, so they cannot read it. They do learn that a device got something from our server, and when. Accepted risk: there is no other way to reach a closed app.
- **What the server keeps** for each device is the address and the keys the phone gave, and when it was turned on and last used. No location and no name of the phone.
- Who has notifications on, and which groups, is known to the server only. Admins and Product Owners see a count at most.
- Logs hold ids only, never the address of a device, its keys or the words of a notification.

### Edge cases

- **The same device is turned on twice.** It is on the list once.
- **A sixth device.** It takes the place of the one that was not used for the longest.
- **The person said "Don't allow" to the phone's question.** The app cannot ask again. The Account page says that notifications are blocked for this app in the settings of the phone, and how to allow them.
- **Not now.** The card does not come back on that device. The switch on the Account page is still there.
- **Someone is removed from the HOA.** Their devices are taken off the list at once, and nothing that waited is sent.
- **A post is deleted or ends, or the person may no longer see it**, before its notification went out. It is not sent. One that is already on a phone stays there, and its tap leads to a page that says the post is gone. Accepted risk.
- **The switch of the HOA is turned off.** Nothing is sent and the card and the switches are hidden. Devices and choices are kept, so turning it on again needs nothing from anyone. What happened while it was off is not sent later.
- **A feature is off for the HOA**, such as gate passes. There is no such news, and its group is not on the Account page.
- **An Important post to a very large village.** The notifications go out in the background, a few at a time, after the post is saved.
- **The app is open** when a notification arrives. The phone still shows it, because phones require that every message is shown.
- **Signed out, then a tap on an old notification.** The sign-in page opens first, then the page.

## Grill log

Mark answered these as multiple choice on January 2, 2027 (Manila time).

**Decisions**

- Who gets them: members, admins and guards, each for what they already see in the app.
- Which news: everything in the bell.
- On and off: one switch for each group, on the Account page, for all devices of the person.
- What it says on a locked screen: what happened, without names. An announcement shows its title.
- How the app asks: a card in the app, once, with Not now. The switch stays on the Account page.
- Emails stay as they are.
- Phone notifications start off for every HOA until a Product Owner turns them on (the rule of `add-hoa-features`).
- A tap opens the thing the notification is about.

**Assumptions added while writing (please check in review)**

- Three groups: Visitors and passes, Payments and bills, Announcements. News about a change of the policy pages has no switch of its own.
- No amounts either, and no reason for a refusal or a rejection. The name of the HOA is above each notification.
- A first notification says that it works.
- At most 5 devices for each person. Signing out turns the device off. A changed or reset password turns off every other device. "Turn off everywhere" is on the Account page.
- The carrying service keeps gate news for 1 hour and the rest for 24 hours. Our server tries the rest again every hour for 24 hours, and gate news once.
- Estate Admins, guards of an estate and Product Owners are not part of this. An estate has no feature switches.
- It also works in a browser on a computer, with the same card and switches.
- "Not now" is remembered on the device, not on the server.
- No new setting for Mark to fill in: the key that devices trust is made from the server secret.
- One new library, for the standard that carries notifications. Its name and the reason come with the pull request that adds it (SEC-16).

**Open risks**

- A notification can be late or lost, and on an iPhone it needs the app on the Home Screen. Some residents will never turn it on.
- Real phones behave differently from a test browser. Mark has to try it on an iPhone and on an Android phone on the test site before it is turned on for a real HOA.
- A person with notifications on gets an email and a notification for the same thing. Sending fewer emails is a later change.

## Impact

- Depends on `add-auth`, `add-hoa-features`, `add-gate-pass`, `add-hoa-contact-and-payment-news` and `add-announcements`.
- New data: the devices of a person, which groups a person turned off, and which device already got which notification.
- New background work: sending the notifications, and trying some of them again.
- The part of the app that runs while it is closed (the service worker) gets two more jobs: showing a notification and opening the app on a tap. It still stores only the app's own files (WEB-12).
- One new library on the server. No new paid service: the carrying services of Apple, Google, Mozilla and Microsoft are free.
- The server starts to call four outside services.
