# Tasks: add-phone-notifications

Mark chooses the look of the card and of the part on the Account page from samples before task 2.1 starts. Task 3.1 writes that look down.

- [ ] 1.1 The feature `phone_notifications` in both apps, starting off. The two tables and the column by a generated migration, with forced row security on the HOA for `push_choices`; verify the test that lists every table of an HOA, and the test that goes through all routes with the switch off
- [ ] 1.2 Turning a device on and off, for the signed-in person only: the public key, saving the device, the same device twice, the limit of 5, a device that moves to the person who signs in on it, and Turn off everywhere; verify API tests, also for an Estate Admin, a guard of an estate, a Product Owner, a signed-out caller, and for another person's devices
- [ ] 1.3 The address of a device: only `https` and only the known carrying services, with a strict schema for what a device sends; verify API tests with an inside address, another host, plain `http` and values that are too long
- [ ] 1.4 What a notification says for every kind of news in the bell, without a name, a plate, a reason, an amount or the text of a post, and where its tap leads; verify a test that goes through every kind and fails for a kind without a sentence, and a test that no such detail is in what is sent
- [ ] 1.5 Sending after the transaction through `PushSender`, with how long each lives and its tag, the second tries for 24 hours but not for gate news, a job that can run twice, and a device removed when its carrying service says it is gone; verify API tests with the stand-in sender down, slow, answering gone, and with the job run twice
- [ ] 1.6 The checks just before sending: removed, locked or waiting person, the switch of the HOA, the feature of the news, a group that is off, and a post the person may no longer see; verify API tests for each, and that a guard gets nothing for a post for residents only
- [ ] 1.7 The groups: the choices of a person for all their devices, which groups a role and an HOA have, and policy news that always goes out; verify API tests, also that nobody else can read or change them
- [ ] 1.8 Guards get a row for every post they may see; verify API tests of `add-announcements` for the bell, the emails and the count, which must not change
- [ ] 1.9 Signing out, a changed or reset password and removing a member turn devices off; verify API tests for each
- [ ] 1.10 The first notification of a device, the count of people for the Product Owner before turning off, and logs with ids only; verify API tests, and a test that reads the log lines
- [ ] 2.1 The service worker as our own file: the same stored files as today, showing a notification, and opening the app on a tap at a path of the app only; verify unit tests of the two handlers, and that the built app still stores no answer of the API
- [ ] 2.2 The card after sign-in: when it shows, the button, Not now, the two steps on an iPhone in Safari, and a browser that cannot do it; verify unit tests for each, also for an HOA where the feature is off
- [ ] 2.3 The part on the Account page: the switch of this device, the groups, on how many devices, Turn off everywhere, and the line for "don't allow"; verify unit tests, also for what the server refuses
- [ ] 2.4 A device whose key is no longer the server's turns itself on again; verify a unit test
- [ ] 2.5 The Features page with Phone notifications and its count; verify unit tests
- [ ] 2.6 The card and the switches in a browser, with a stand-in for the carrying service: a member turns notifications on, turns a group off, and signs out; verify a browser test
- [ ] 3.1 The look that Mark chose, in `docs/design/paper-pass.md`; verify that the screens of 2.2 and 2.3 use only tokens of the theme, in review
- [ ] 3.2 Mark tries it on the test site with a real iPhone (app on the Home Screen) and a real Android phone: turn on, get the first notification, get one for a visitor and one for an announcement with the app closed, tap it, turn a group off. What he finds is written into this folder before the feature is turned on for a real HOA
