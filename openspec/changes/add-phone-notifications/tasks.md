# Tasks: add-phone-notifications

Mark chooses the look of the card and of the part on the Account page from samples before task 2.1 starts. Task 3.1 writes that look down.

- [ ] 1.1 The feature `phone_notifications` in both apps, starting off. The three tables and the column by a generated migration, with forced row security on the HOA for `push_choices` and `push_sends`; verify the test that lists every table of an HOA, a test that a row of `push_sends` or `push_choices` of one HOA cannot be read or written under another, and the test that goes through all routes with the switch off
- [ ] 1.2 Turning a device on and off, for the signed-in person only: the public key, saving the device, the same device twice, the limit of 5, a device that moves to the person who signs in on it, and Turn off everywhere; verify API tests for each, that nothing is sent to any device after Turn off everywhere, also for an Estate Admin, a guard of an estate, a Product Owner, a signed-out caller, and for another person's devices
- [ ] 1.3 The address of a device, as the one exception to SEC-11: only `https`, only the known carrying services by whole labels, no name, password or other port, never a redirect, checked on the parsed address when saved and before every call, with a strict schema for what a device sends; verify API tests with an inside address, another host, a look-alike host (the name of a carrying service in front of or inside another host), a host written as numbers, plain `http`, a name and password in the address, another port, values that are too long, and a stand-in carrying service that redirects (the other address is never called)
- [ ] 1.4 What a notification says for every kind of news in the bell, without a name, a plate, a reason, an amount or the text of a post, and where its tap leads; verify a test that goes through every kind and fails for a kind without a sentence, and a test that no such detail is in what is sent
- [ ] 1.5 Sending after the transaction through `PushSender`, with how long each lives and its tag, the second tries for 24 hours but not for gate news, once for each device through `push_sends`, a job that can run twice, a device removed when its carrying service says it is gone, and a large post that is saved at once and sent in the background in small groups; verify API tests for a visitor at the gate, a decided payment and an announcement for a member, an admin and a guard, with two devices (both get it), with nobody turned on (nothing is called), that every email still goes out as before, with the stand-in sender down, slow, answering gone, answering too many requests (tried again), answering a refused key or a message too large (given up, device stays), stopped in the middle of a try (tried again by a later run), with the job run twice, with two devices of which one failed (the later try reaches that one only), with a post for many people (saved before anything is sent), and that no device of a person of another HOA gets anything (TEST-2)
- [ ] 1.6 The checks just before sending: removed, locked or waiting person, the switch of the HOA, the feature of the news, a group that is off, and a post the person may no longer see; verify API tests for each, and that a guard gets nothing for a post for residents only
- [ ] 1.7 The groups: the choices of a person for all their devices, which groups a role and an HOA have, and policy news that always goes out; verify API tests, also that nobody else can read or change them
- [ ] 1.8 Guards get a row for every post they may see; verify API tests that a guard with a device on gets the notification of a post that is not Important and no email for it, that the bell routes answer a guard as before, that a post for residents only makes no row for a guard, a test named for "Count of readers" (an admin posts for everyone without Important, a guard has a device on and gets the notification, and the count of that post is what it is without the guard's row, before and after a member opens it), and that the tests of `add-announcements` for the bell, the emails and the count pass unchanged
- [ ] 1.9 Signing out, a changed or reset password and removing a member turn devices off; verify API tests for each, that the other devices of the person still get news after a sign-out, and a unit test of the app that Sign out ends the address of the device first, also when the server cannot be reached or refuses
- [ ] 1.10 The first notification of a device, the count of people for the Product Owner before turning off, turning the switch off with devices on (nothing more is sent and the devices are kept), what happened while the switch was off is not sent after it is turned on again, and logs with ids only; verify API tests for each, a test that reads the log lines, and a test that the answers for a member, the audit trail and the support view hold nothing about who has notifications on
- [ ] 2.1 The service worker as our own file: the same stored files as today, showing a notification, and opening the app on a tap at a path of the app only; verify unit tests of the two handlers, also for an address outside the app, and that the built app still stores no answer of the API
- [ ] 2.1a Where a tap leads in the app: someone who is signed out signs in first and then lands on the page of the notification, and a post that is gone has a page that says so; verify unit tests for both
- [ ] 2.2 The card after sign-in: when it shows, the button, Not now, the two steps on an iPhone in Safari, and a browser that cannot do it; verify unit tests for each, also for an HOA where the feature is off
- [ ] 2.3 The part on the Account page: the switch of this device, the groups, on how many devices, Turn off everywhere, and the line for "don't allow"; verify unit tests, also for what the server refuses
- [ ] 2.4 A device whose key is no longer the server's turns itself on again; verify a unit test
- [ ] 2.5 The Features page with Phone notifications and its count; verify unit tests
- [ ] 2.6 The card and the switches in a browser, with a stand-in for the carrying service: a member turns notifications on, turns a group off, and signs out; verify a browser test
- [ ] 3.1 The look that Mark chose, in `docs/design/paper-pass.md`; verify that the screens of 2.2 and 2.3 use only tokens of the theme, in review
- [ ] 3.2 Mark tries it on the test site with a real iPhone (app on the Home Screen) and a real Android phone: turn on, get the first notification, get one for a visitor and one for an announcement with the app closed, tap it, turn a group off. What he finds is written into this folder before the feature is turned on for a real HOA

## Where the scenarios of each requirement are tested

Every scenario of the spec has a test named for it (TEST-1). This list says which task holds them, so that none is lost when the tasks become tickets.

| Requirement | Task |
| --- | --- |
| Turning notifications on for a device | 1.2 |
| The address of a device | 1.3 |
| What is sent | 1.5, and 1.6 for "Guard and a post for residents" |
| Guards and announcements | 1.8 |
| What a notification says | 1.4 |
| Tapping a notification | 2.1 and 2.1a |
| Groups | 1.7, and 2.3 for the screen |
| Asking to turn them on | 2.2 |
| When nothing is sent | 1.6 for removed, locked, waiting and a deleted post; 1.9 for signing out and a changed password; 1.2 for Turn off everywhere |
| Carrying services that fail | 1.5 |
| Phone notifications as a feature of an HOA | 1.1 and 1.10, and 2.5 for the screen |
| Logs without content | 1.10 |
