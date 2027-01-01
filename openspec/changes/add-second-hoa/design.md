# Design: add-second-hoa

## Context

`add-auth` keeps the place of a person (`memberships`) apart from the account, and a unique index allows one that is active or waiting for each account. `CallerService` reads that one place for every request, and everything else gets the HOA from it: the guard, row security through `HoaScope`, and the features. So the HOA is chosen in one spot already. This change makes that choice the person's, and keeps it on the server.

## Decisions

1. **Places.** The unique index becomes one place for each account **and HOA** that is not removed, rejected or expired. A second index keeps the rule of today for guards and estates: an account with such a place has no other. Postgres cannot say that with one index across kinds of places, so the code that makes a place locks the row of the account first and then checks the kinds, the limit of 5 and doubles. Every way to a place goes through that one function: sign-up, join request and invite. One migration, in one transaction, makes the two new indexes first and drops the old one last, so there is no moment without a rule. The function ships in the same release and is the only code that adds a place from then on.
2. **The open HOA belongs to the session, on the server.** `sessions` gets the membership that is open. `CallerService` joins the account to that membership, and only if it is active and of that account. If there is none, or it is not active any more, it takes the one that was used last. So two devices can have different HOAs open, and nothing a client sends can choose one it does not have. `memberships.last_opened_at` remembers what to open at the next sign-in.
3. **A page says which HOA it is for.** All requests of the app carry the number of the HOA it shows, in a header that only `lib/api-client.ts` sets. The server never uses it to choose. It only compares it with the HOA of the session, and answers `other_hoa_open` when they differ. The app then loads who is signed in again, and shows what is open now. It is checked on every request about the data of an HOA that has it. A request without it from someone with two or more active places is refused if it changes something. With one active place, waiting requests or not, it can only be about that one. Routes about the account and not about the open HOA are outside this check, by a mark on the route and a short list that a test holds: changing HOA, asking to join, accepting an invite, signing out, the password and the sign-in code. They ignore the header. The HOA they act on comes from the number that is chosen (and has to be one of the person's), from the join code or from the secret of the invite, and never from the header or the open HOA. This is what makes two tabs safe. The route that changes HOA and this header are the two exceptions to API-9, and its text in `docs/standards/nestjs.md` names them. `GET auth/me` is outside the check as well, because an old tab asks it what is open now.
4. **Changing.** One route takes the number of an HOA and answers the same for one that does not exist and one the person is not in. It is outside the check of Decision 3. The app then empties its whole cache, as on signing out, and goes to the first page. Other tabs are told through the channel `other-tabs.ts`, and change too. Before changing, the app asks first when something typed on the page would be lost. Map changes that are not saved yet stay on the device, for each HOA on its own.
5. **Who is signed in.** `GET auth/me` gives the open place as today, and a list of places: the name of the HOA, the role, whether it is active or waiting, and how many new things it has. The list is the person's own and is given to nobody else. The counts are read for each HOA on its own, under its row security.
6. **Protection of admins.** `isAdmin` for the code and the length of a session asks whether any active place of the account is one of an admin. What a person may do asks for the role of the open place only. These are two functions with names that say so, because mixing them up is the main danger here.
7. **Asking to join.** For a signed-in person the join page has no name, email or password: only the lot and owner or tenant. The route needs a session, an active place, and the join code. For someone who is not signed in, the answer stays the same for every email (SEC-8), and the text of the email to an existing account changes. Google's way gives no more away: an email that has an account gets the message to sign in first and open the join link again. Someone who signs in from the join page comes back to it.
8. **Invites.** An invite for an HOA Admin or a guard is always sent, except to an email that is in the same HOA already, which the admin can see anyway. Its page asks for a new password when the email has no account, and to sign in when it has one. The page is only reached with the secret in the link, so it tells only the owner of the email. It is accepted only by the account with that email, and refused for a guard, an Estate Admin and a Product Owner. An invite for a guard is refused, when it is opened, for every account with an active or waiting place elsewhere. The reason is shown to the person only. The admin sees an invite that is not accepted, as with any other. While the person signs in, the app remembers the link in memory only, because it holds a secret. Google's page loses it, and the page says to open the email again then.
9. **Removing.** In one transaction: the place is removed, what belongs to that place goes as today, and sessions that have it open lose it. Only when no other place is active, the sessions, the password, the Google link and the devices go too, and requests to join that still wait end. The admin gets the same answer in both cases. Signing out takes the device off the list by itself, with the address of the device in the same request, whichever HOA is open.
10. **Erasing.** A new column on the membership says that the details were erased for this HOA. Every view of an HOA that shows a name, an email or a phone reads them through one function that looks at it. The account itself is erased, as today, only when the person has no other place. Free text that the HOA holds about the person is erased as today.
11. **News.** Rows in the bell, emails, choices and devices already carry the HOA or the membership. Links in emails and paths in notifications get `?hoa=<number>`. The app reads it once, changes to that HOA when it is another one the person is in, and takes it out of the address. For any other number it does nothing. The service worker keeps this one value of the address and nothing else. The number is not a secret and opens nothing.
12. **Queries by account.** Every query that finds a membership by account alone is changed to name the HOA or the membership. A test fails when a file outside a short list joins `memberships` by account only.
13. **Audit.** What is about the account (password changed, locked, code set up) is written once for each HOA with an active place, in the same transaction, without naming another. What is about the sign-in code goes only to the HOAs where the person is an admin. What is about a place is written in its HOA only.

## What can go wrong, and where it is handled

| From the proposal | Handled by |
| --- | --- |
| Network drops while changing or joining | Decisions 1 and 4: one transaction, and the app changes only after the answer |
| Lot of another HOA, old link | As today: foreign key and join code |
| HOA the person is not in | Decisions 2 and 4 |
| Two tabs | Decision 3 |
| Getting around the code | Decision 6 |
| Another person's email | Decision 7 |
| Joining many | Decision 1, approval, and the limit on sign-ups |
| Invite opened by another person | Decision 8 |
| Data of another HOA, and roles | Decisions 2 and 6, row security, `@Allow` |
| Guards, Estate Admins, Product Owners | Decisions 1 and 8 |
| Learning about the other HOA | Decisions 5, 8, 9, 10 and 13 |
| Erasing | Decision 10 |
| Data left on the screen | Decision 4 |
| Removed from the open or the last HOA | Decisions 2 and 9 |
| Links of the other HOA, old emails | Decision 11. Old ones accepted |
| Queries that are missed | Decision 12 |
| Phones | Decisions 9 and 11 |

## Rollout

The migration only widens an index and adds empty columns, so every account of today works as before. A session without an open HOA takes the one it has. It is built in the order of the tasks: first the server learns to work with several places while nobody has two, and the ways to get a second one come last.

## Open questions

- Whether owners with two lots in one village should come next. It is a change of its own, because bills, passes and the map are tied to one lot for each person.
