# Design: add-phone-notifications

## Context

The app saves a row in `notifications` for each thing a person should know, in the transaction that it is about. The bell reads those rows, and a job emails some of them, with a column (`emailAfter`) that says when to try. This change sends the same rows to the person's devices through Web Push, the standard that lets a closed web app show a notification. It adds no new kind of news.

Resident data: a notification is shown on a locked screen and travels through Apple, Google, Mozilla or Microsoft. So what it says is kept small (Decision 4), it is encrypted for the device (Decision 6), and who has notifications on is never shown to anyone else (Decision 10).

## Decisions

1. **Three new tables and one new column.**
   - `push_devices`: the account, the address of the device at its carrying service (unique), the two keys the device gave, when it was turned on and when it last took a notification. It belongs to a person, not to an HOA, like a session. Every query on it names the account of the caller. It has no location and no name of the phone.
   - `push_choices`: the membership and a group that the person turned off. No row means on. It has row security on the HOA, forced, like every other table of an HOA, and is deleted with the membership's removal.
   - `push_sends`: one row for a notification and a device, unique for the two together, with the HOA (`hoa_id`, the one of its notification), when the try started and how it ended (taken, or given up). It is what makes "once for each device" true (Decision 2). It has row security on its own `hoa_id`, forced, its indexes start with `hoa_id` (DB-6, DB-7), and it goes with its notification or its device when either is deleted. `push_choices` carries `hoa_id` in the same way.
   - `notifications.pushAfter`: when the sender may try. Empty once there is nothing left to send, the way `emailAfter` works for emails.
2. **The sender reads rows, like the emails.** It runs outside a request, so it sets the HOA itself, the way the job for Important emails does: it finds what is due with `HoaScope.runAcrossHoas`, and then reads and writes each row inside `HoaScope.run` for the HOA of that row. Nothing of one HOA is read or written under another. A row that is saved for a person in an HOA gets `pushAfter` set to now when the HOA has the feature on. After the transaction (API-15) the sender takes the rows that are due and, for each, goes through the devices of that person that have no row in `push_sends` for it yet. For each such device it first saves the `push_sends` row, with no ending yet, and only then calls the carrying service. The row is unique for the notification and the device, so a second job that runs at the same moment cannot save it and skips that device (API-14). What happens next depends on the answer:

   | Answer of the carrying service | What the server does |
   | --- | --- |
   | Taken (201 or another 2xx) | The row is marked taken. That device is done. |
   | Not reached, too slow, 429 or any 5xx | The row is taken away again, so that device is tried later. |
   | Gone (404 or 410) | The device is removed (Decision 10). |
   | Any other answer (400, 401, 403, 413, a redirect) | The row is marked given up. It is not tried again for this notification, because the same request would get the same answer. The device stays. One error line with ids says which answer it was. |

   A server that stops between saving the row and the answer leaves a row with no ending. Such a row counts as not sent once it is 10 minutes old: the next run takes it over and tries that device again. In the rare case that the carrying service had taken the first try, the phone shows the second in place of the first, because both carry the same tag (Decision 9).

   When every device has a row that is taken or given up, `pushAfter` is emptied. Otherwise a row of money, announcement or policy news keeps its `pushAfter` and the hourly job goes through it again, until the row is 24 hours old. So a person with two devices, of which one failed, gets the second try on that one device only. Gate news is emptied after its first try, whatever happened.

   A 401 or 403 for every device at once means our key is refused, which happens after the server secret changed (Decision 7). Those are given up and not tried every hour. Each app turns its device on again at its next start.
3. **Checked again just before sending**, as for an Important email: the person is still an active member of that HOA and not locked, the switch of the HOA is on, the feature the news belongs to is on, the group is not turned off, and for an announcement the person may still see the post. If not, nothing is sent and the row is emptied.
4. **What it says comes from the kind of news only.** One function turns a row into a heading, one sentence and a path inside the app. The heading is the name of the HOA. The sentence is fixed for each kind and may hold the name of the gate. It never reads the name of a visitor, a plate, a note, a reason, an amount or the text of a post. For an announcement the sentence is the title of the post, with "Important: " before it when it is. A test goes through every kind the bell has and fails when a new kind has no sentence.

   | News | Sentence |
   | --- | --- |
   | Visitor checked in, checked out, refused | "Your visitor checked in at North Gate." and the like |
   | Pass approved, rejected, not approved in time | "Your pass was approved." and the like |
   | Payment approved, rejected, reversed | "Your payment was approved." and the like |
   | Refund sent, reversed | "Your refund was sent." and the like |
   | Overdue bills | "You have overdue bills." |
   | Announcement | The title of the post |
   | Policy pages changed | "The privacy policy and the terms were changed." |
   | Scanning paused (admins) | "Scanning was paused at North Gate." |
   | First notification of a device | "Notifications are on for this device." |

5. **Groups.** Each kind belongs to one group: gate and pass news to Visitors and passes, payment, refund and bill news to Payments and bills, a post to Announcements. Policy news belongs to none and always goes out. The Account page shows a group only when the HOA has its feature on and the person's role gets such news. A guard has Announcements only.
6. **Web Push with a library, behind one class.** `PushSender` in `apps/api/src/push/` is the only place that talks to a carrying service, like `EmailSender` for email, so tests use a stand-in and the library can be swapped. The library encrypts each message for the device with the keys the device gave (RFC 8291), so the carrying service cannot read it, and signs our requests (VAPID, RFC 8292). The pull request that adds the library names it and says why (SEC-16).
7. **The key is made from the server secret.** The private key that signs our requests is derived from the server secret for this one purpose, the way `pass-codes.ts` and the link that stops announcement emails derive theirs. The public half is given to a signed-in person when they turn a device on. So there is no new setting to fill in and nothing new to keep secret. When the server secret changes, the carrying services refuse the old devices. The app sees on its next start that the key of its device is not the server's, and turns the device on again without a question when the phone still allows notifications.
8. **Only known carrying services: the one exception to SEC-11.** SEC-11 says the server does not fetch addresses a user supplies. Web Push cannot work without doing so: the address of a device comes from the browser of a signed-in person, and the server has to call it. This is an exception to SEC-11, the only one, and it is kept this narrow:
   - The address is read once with the standard parser for addresses. Every check, what is saved, and the call itself use that parsed address, never the text that was sent.
   - It must be `https`, with no user name or password in it and no port other than 443.
   - Its host, in small letters, must be exactly `fcm.googleapis.com` or `updates.push.services.mozilla.com`, or end in `.push.apple.com` or `.notify.windows.com`. The comparison is by whole labels, so `push.apple.com.example.net`, `notpush.apple.com` and a host written as numbers are refused.
   - The call never follows a redirect. An answer that redirects is an answer like any other that will not change (Decision 2), and nothing is fetched from where it points.
   - The checks run when the device is turned on, and again on the saved address just before every call.
   - The server only posts a message that is encrypted for the device. It reads the number of the answer and nothing else, and nothing of the answer goes back to the person: turning a device on answers before anything is sent.

   So the route cannot be used to make our server call an inside address or a stranger, or to read what such an address answers. The list is one constant, and one function does all of the above, with tests.
9. **How long a notification lives, and replacing.** The carrying service is told to keep gate news for 1 hour and the rest for 24 hours. Each notification carries a tag: the pass for gate and pass news, the payment for payment news, the post for an announcement. A phone shows a newer one with the same tag in place of the older one.
10. **Devices.**
    - Turning on saves the device for the signed-in person. If that address is on the list for someone else, it moves, so a shared phone never shows the news of the person before.
    - At most 5 for a person. A sixth removes the one whose last use is the oldest.
    - Signing out removes the device it happens on. Sign-out is a route of `add-auth` that names no device, so the app does it, in this order, when **Sign out** is pressed: it ends the address of the device in the browser itself, which needs no server; it tells our server to remove that address, with the route of Decision 13 for "off on this device"; then it signs out. When our server cannot be reached, or the session has already ended and the server refuses, the address is dead all the same: the carrying service answers "gone" at the next try and the device is removed then, and nothing can show on the phone in between. A session that ends by itself does none of this, on purpose (see below). A changed or reset password removes every other device, in the transaction that ends the other sessions. Removing a member removes all their devices in that transaction. **Turn off everywhere** removes all.
    - When a carrying service answers that a device is gone (404 or 410), the device is removed.
    - A device is not tied to a session. The session of an admin ends after a while without use, and notifications would stop every day if it were. What a notification says is small enough for that (Decision 4), and the tap leads to the sign-in page.
    - Nobody but the person can read their devices or choices. There is no route for admins or Product Owners that lists them.
11. **The service worker becomes our own file.** Today `vite-plugin-pwa` writes it. It changes to the plugin's way of building a file we write (`injectManifest`), which stores the same files of the app as today and nothing from the API (WEB-12), and adds two handlers. On a message it always shows a notification, because phones end the permission of an app that takes a message and shows nothing. On a tap it closes the notification and opens the path from the message, in a window of the app that is already open if there is one. It only opens a path of the app itself, never another site.
12. **The card.** Shown on the first page after sign-in to a person in an HOA that has the feature on, when the browser can do Web Push, the phone's permission was not answered yet, and the card was not answered on this device. The button asks the phone's question from the press, which phones require. On an iPhone in Safari, where Web Push only exists for an app on the Home Screen, the card has the two steps to add it instead of the button. "Not now" is kept in the local storage of the device as one flag, with no personal data. That is the second thing the app keeps there, after map changes that are not saved yet.
13. **The Account page.** A part **Notifications** with the switch for this device, the switches of the groups, on how many devices they are on, and **Turn off everywhere**. When the phone's permission is "don't allow", the switch is replaced by a line that says so and where in the settings of the phone to change it, because a web app cannot ask twice.
14. **The switch of the HOA.** `phone_notifications` is added to `HOA_FEATURES` in both apps with `startsOn: false`, and its routes have `@Needs`. While it is off, rows get no `pushAfter`, the job skips what waits, and the app shows no card and no switches. Devices and choices stay. Before a Product Owner turns it off they see how many people there have notifications on, as a count.
15. **Guards and announcements.** `add-announcements` saves a row of news for a guard only for an Important post, for its email. That is how it is built, in its design, and not something its spec requires: a guard has no bell, and only an Important post is emailed. This change saves a row for every post a guard may see, with `emailAfter` empty for the ones that are not Important, so that the same sender reaches guards. Nothing a guard or anyone else sees through `add-announcements` changes: a post that is not Important still sends a guard no email, the bell routes still refuse a guard, and the row of a post for residents only is never made for a guard. The spec of this change says so as a requirement of its own ("Guards and announcements"), with tests, and the folder of `add-announcements` is not touched.
16. **A large post.** The rows are saved with the post. The sender goes through them in the background in small groups, so posting takes the same time with 20 readers or 2,000.
17. **Logs and audit.** Logs hold the id of the row, the id of the device and the answer code of the carrying service (SEC-13). Never the address of a device, its keys or the sentence. Turning the feature on or off for an HOA is recorded as for every feature. A person's own switches are not in the audit trail of the HOA: they are nobody else's business, like the choice about announcement emails.

## Settled while building

- **Every new row may be sent, and the sender decides.** `pushAfter` is set to now for every new row by the database, also where the HOA has the feature off and for an estate. The sender empties it there without sending. So the places that save news do not have to know about this change. What waits when the switch is turned on or off is emptied too.
- **Who starts the sender.** After each request that changed something, one interceptor starts it in the background. The hourly job does the second tries. Nothing waits for it.
- **Gate news first, and never old.** When much is due, news of the gate goes before the rest. Gate news that is older than 90 minutes is dropped, for a server that was stopped for a while.
- **The library only builds the request.** `web-push` encrypts and signs. The call itself is our own `fetch`, because it has to refuse redirects and stop after 10 seconds (Decision 8).
- **An address or keys that no message can be made for** are given up, like an answer that will not change, with `0` as the answer in the log.
- **A changed password** says which device it was changed on, in the same request, so that this one stays on. A reset password turns all of them off.
- **Groups of an admin:** Visitors and passes, and Announcements. They get no news about payments.
- **The app sends the address in the body of a request**, never in an address bar, because addresses of requests are in logs.
- **The words for a computer.** The app says "this phone" on a phone and "this device" on anything else. Where the app is not installed, "Blocked" says where the browser has the setting, because the settings of the phone do not have this app then.
- **When turning on fails after the person allowed it**, such as without internet, the card stays, says so, and can be pressed again.
- **A tap while the app is open** goes to the page inside the open window, without loading the app again.
- **The service worker stays at `/sw.js`.** The app on people's phones looks there for a new version. Under another name they would keep the old app.
- **Two packages for the build of the service worker**, `workbox-precaching` and `workbox-routing`. They were in the app already, inside what `vite-plugin-pwa` wrote. Now that the file is ours, it names them.

## What can go wrong, and where it is handled

| From the proposal | Where |
| --- | --- |
| Carrying service down or slow | Decision 2: after the transaction, tried again every hour for 24 hours for the devices that failed only, gate news once |
| Phone off | Decision 9: kept 1 hour or 24 hours by the carrying service |
| Notification never arrives | Accepted. The bell and the emails are unchanged |
| Device stopped accepting | Decision 10: removed on 404 or 410 |
| Server secret changed | Decision 7: the app turns the device on again by itself |
| Old iPhone or browser | Decision 12: no card and no switch |
| Bad input, and an address of someone's choice | Decision 8, and a strict schema for the route (API-5) |
| A device for another account | Decision 10: always the signed-in person |
| Shared phone | Decision 10: the device moves |
| Lost phone | Decision 10: Turn off everywhere, and a changed password. Decision 4 keeps the rest small. Accepted |
| Too many notifications | Decisions 5 and 9: groups, and replacing by tag. Accepted for the rest |
| Calling the server without the app | Decision 14 (`@Needs`), `@Allow` for members, admins and guards of an HOA, and only the caller's own rows |
| Seeing another person's devices or choices | Decision 10: no such route |
| Guard and a post for residents | Decisions 3 and 15 |
| Removed, locked or waiting person | Decisions 3 and 10 |
| Estate Admin, estate guard, Product Owner | Not allowed on the routes, and no row with an HOA is saved for them |
| Switch of the HOA or of a feature off | Decisions 3 and 14 |
| Locked screen | Decision 4 |
| Apple, Google, Mozilla and Microsoft | Decision 6. That they see when a device gets something is accepted |
| What the server keeps, and who sees it | Decisions 1, 10 and 17 |
| Same device twice, sixth device | Decision 10 |
| Sign-out that never reaches the server | Decision 10: the device ends its own address first |
| A look-alike host, a redirect, a name and password in the address | Decision 8 |
| Server stops in the middle of sending, answers other than "taken" and "gone" | Decision 2 |
| One notification twice on a device | Decisions 1 and 2: `push_sends` |
| "Don't allow", and "Not now" | Decisions 12 and 13 |
| Post deleted or ended before sending | Decision 3. One already on a phone stays. Accepted |
| Large village | Decision 16 |
| App open when it arrives | Decision 11 |

## Open questions

- Whether people who have notifications on should get fewer emails. A later change.
- What a real iPhone and a real Android phone do. Mark tries both on the test site before the feature is turned on for a real HOA (task 3.2).
