# Proposal: One person in two HOAs (add-second-hoa)

## Why

Every account belongs to exactly one HOA. Someone who owns homes in two villages, or who runs one HOA and lives in another, needs a second email address to use the app in both. `add-auth` accepted that for the first version, and was designed so that it can be added.

This change lets one account belong to several HOAs, and shows one of them at a time. Mark asked for it on January 2, 2027 (Manila time) and answered the questions in the grill log below.

It changes how the app decides whose data a person sees, so it is the most sensitive change since `add-auth`. Everything about one HOA stays hidden from the other.

## Who it is for

| Role | What they can do in this change |
| --- | --- |
| **HOA Member** (owner or tenant) | Ask to join a second HOA with the same account, through that HOA's join link. Change between their HOAs. |
| **HOA Admin** | Accept an invite to run a second HOA, or ask to join one as a resident, with the same account. Approve, reject and remove people in their own HOA as today. They never learn that someone is in another HOA. |
| **Security** | Nothing new. A guard works in one place, and has an account for that place only. |
| **Estate Admin**, **Product Owner** | Nothing new. They cannot belong to an HOA. |
| **Visitor** | Nothing. |

## What Changes

- **One account, several HOAs.** A person can be a resident in one HOA and an admin or a resident in another. In each HOA they have one role. At most 5 HOAs.
- **One at a time.** The app shows one HOA. With two or more, the name of the HOA at the top can be pressed. It opens a list of the person's HOAs, with how many new things each has. Choosing one changes the whole app to it. With one HOA, nothing looks different.
- **Joining as a resident.** A signed-in person who opens the join link of another HOA is asked to pick their lot there and whether they own or rent. There is no second password. An admin there approves, as for everyone. Until then the list says "Waiting for approval".
- **Someone who is not signed in** and types an email that has an account gets the same answer on the page as anyone. The email to them now says to sign in first and open the link again.
- **Becoming an admin.** An HOA Admin invite to an email that has an account is accepted by signing in, and not with a new password.
- **The app opens with the HOA that was used last.**
- **The news of both.** The bell is for the HOA that is shown. Emails and notifications on phones come from all of a person's HOAs, each with the name of the HOA. Their links and taps open the right HOA.
- **Choices per HOA.** Which notifications and which announcement emails someone gets are chosen for each HOA on its own, as they are stored today.
- **Removing** someone ends their place in that one HOA only. The other goes on.
- **Admins are protected everywhere.** Someone who is an admin in any HOA needs the sign-in code, and is signed out after 12 hours without use, also while they look at the HOA where they are a resident.
- **The look** of the switcher and of joining is chosen by Mark from samples before anything is built.

## Out of scope

- Bills, passes or news of two HOAs together on one page.
- A guard in two places, and a guard or an Estate Admin who is also a resident. They need a second email, as today.
- Two roles, or two lots, in the same HOA. Someone with two lots in one village still has one of them on their account.
- A Product Owner who is also in an HOA.
- Different names, emails or phone numbers for each HOA.
- Joining two accounts that someone has already.
- Leaving an HOA by oneself. An admin removes people, as today.
- A report over several HOAs for a company that manages them.

## Capabilities

### New Capabilities

- `auth/second-hoa`: joining and running a second HOA with one account, changing between them, and keeping them apart.

### Modified Capabilities

- `auth/membership`, from `add-auth`, which has to be archived before this change:
  - "One HOA per account" goes. "Places of an account" takes its place.
  - "Data isolation between HOAs" speaks of the HOA that is open.
  - "Removing someone from an HOA": the sessions end and the account is locked only when it was the person's last place.
  - "Erasing personal details on request": the details stay in another HOA that the person is still in.

"Removed person tries another HOA" keeps its meaning, and now says that it is about someone with no other HOA: someone with no place left cannot use the old account elsewhere.

## What can go wrong

Each item says how the change handles it, or marks it as an accepted risk.

### Failures

- **The network drops while changing HOA.** The app stays in the HOA it shows, says so, and can try again. It never shows one HOA with the data of the other. Handled.
- **The network drops while asking to join.** The request is saved once or not at all. Handled.
- **The invite or approval email does not arrive.** As today: an invite can be sent again. Approval also shows in the list of HOAs. Handled.

### Bad input

- **A lot of another HOA, or an old join link.** Refused, as today. Handled.
- **Choosing an HOA the person is not in.** Refused, with the same answer as for one that does not exist. Handled.

### Misuse and abuse

- **Two tabs.** Someone changes to Village B in one tab, and presses Pay in a tab that still shows Village A. The server refuses an action from a page of another HOA than the one that is open, and the app loads again. So nothing is ever saved in the wrong HOA. Handled, with tests.
- **A weak place opens a strong one.** An admin could sign in "as a resident" to get around the code. The code and the short session count for the whole account. Handled, with tests.
- **Someone types another person's email in a join form.** Nothing changes, and the owner of the email is told. Only a signed-in person can ask with that account. Handled.
- **Joining many HOAs to look around.** An admin has to approve, a person sees nothing before that, and 5 HOAs is the limit, with requests that wait counted. The limit on sign-ups also counts these requests. Handled.
- **Someone presses an invite while signed in as another person.** The invite works only for the account with the invited email. Handled.

### Permissions (who must NOT be able to do this)

- A person must not see or change anything of an HOA they are not an active member of. Handled, with tests for every kind of data.
- A role counts in its own HOA only. An admin of Village A who is a resident in Village B has no admin page, route or file there. Handled, with tests.
- A guard, an Estate Admin or a Product Owner must not get a second place, by a join link or an invite. Handled, with tests.
- An admin must not change the password, the code or the details of someone through one HOA in a way that reaches the other. Handled: they cannot do that today, and erasing is described below.

### Resident privacy

- **That someone is in another HOA is private.** No admin sees it: not in the member list, a request, the audit trail, a refusal or the count of anything. A Product Owner sees people by HOA, as today, and is not shown that two are the same person. Handled, with tests.
- **Name, email and phone are the same in both HOAs.** The join page says so before the request is sent: "The admins of this HOA will see your name, email and mobile." Handled.
- **Inviting no longer says whether an email has an account somewhere else.** Today it does. An invite for an admin or a guard is now always sent. Someone invited as a guard who has a place in another HOA reads on the page of the invite that they need another email for it, and the admin only sees that the invite is not accepted. Handled, with tests.
- **Erasing someone who is still in another HOA.** That HOA then shows "Former resident" in place of their name, and has no email or phone of theirs. The account itself stays for the other HOA. The admin sees the same answer either way. Handled.
- **Notes about the account in audit trails.** A changed password or a locked account is written in the trail of each HOA the person is in, without a word about the others. Handled.
- Nothing of one HOA stays on the screen or in the memory of the app after changing to the other. Handled.
- Accepted risk: someone who knows a person in both villages can find out by asking them, or by seeing the same name in both.

### Edge cases

- **Removed from the HOA that is open.** The next press says that they are no longer in it, and the app opens the other one. Handled.
- **Removed from the last one.** As today: signed out, and the account is locked. A request that still waits in another HOA ends too, so nobody is approved who cannot sign in. Handled.
- **A request is rejected or runs out.** It leaves the list, and the other HOA is not touched. The person can ask again, as today. Handled.
- **Removed from one HOA and back again, while in another.** They ask or are invited as anyone, with the password they have. Only the admins of that HOA see "removed before". Handled, with tests.
- **Two requests at once for the same HOA.** One is saved. Handled.
- **The first HOA is still waiting for approval.** The person can ask a second one only once they are in at least one. Accepted, to keep strangers from collecting requests.
- **Already in that HOA.** The join link says so and opens it. Handled.
- **A link in an email about the other HOA.** The app changes to that HOA and opens the page. Handled.
- **An old email, from before this change.** Its link opens in the HOA that was used last. If the page is not there, the app says so. Accepted, for old emails only.
- **A filled-in form while changing HOA.** The app asks first. Handled.
- **Map changes that wait on the device.** They are kept for each HOA already. Handled.
- **Different features.** Tabs and pages follow the features of the HOA that is open. Handled.
- **Different time zones and currencies.** They belong to the HOA already. Handled.
- **Turning notifications on for a phone.** One phone serves all of a person's HOAs that have the feature. Signing out ends them all. Handled.

## Grill log

Mark answered these as multiple choice on January 2, 2027 (Manila time).

**Decisions**

- Who can belong to more than one HOA: residents and HOA Admins. Guards stay in one place.
- How it shows: one HOA at a time, with a switcher at the top. Notifications come from both.

**Assumptions added while writing (please check in review)**

- At most 5 HOAs for an account.
- One role and one lot in each HOA.
- A join link needs a signed-in person for a second HOA, and an admin there still approves.
- The sign-in code and the 12 hours count for the whole account when someone is an admin anywhere.
- Changing to another HOA opens its first page.
- It has no switch for each HOA. It is about a person and not about an HOA, and shows nothing to someone with one HOA.

**Open risks**

- Every query that asks for "the membership of this person" has to name the HOA from now on. One that is missed could show the wrong HOA or send news twice. Task 1.2 goes through all of them, and the tests use people in two HOAs.
- Owners with two lots in the same village are likely, and are not helped by this change.

## Impact

- Depends on `add-auth`, `add-product-owners`, `add-admin-sign-in-code`, `add-announcements` and `add-phone-notifications`, all built.
- Changes the one place that says who is calling (`auth/caller.ts`), and about 30 files that read memberships.
- New data: which HOA a session has open, when each was last used, and whether the details of a person were erased in one HOA.
- No new library and no new paid service.
