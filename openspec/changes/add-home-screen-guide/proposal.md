# Proposal: A guide to put the app on the Home Screen (add-home-screen-guide)

## Why

An iPhone shows notifications of a website only when it is on the Home Screen. `add-phone-notifications` says so with two short lines on a card at the top of Bills. On January 2, 2027 Mark tried to follow it and had to ask whether adding it is needed, whether the app can help, and why a question about notifications is on Bills. He asked for a helper that warns people, saw samples of every screen and said to build it.

It builds on `add-phone-notifications`.

## Who it is for

HOA Members, HOA Admins and the guards of an HOA that has Phone notifications on. Nobody else sees anything new.

## What Changes

- **A full page after sign-in in place of the card.** It asks one thing, before the first page opens, and always has **Not now**.
- **iPhone and iPad, in a browser.** The page warns that there are no notifications without the Home Screen. **Show me how** gives three steps with the words that are on the iPhone, and an arrow to the button to press first. The steps fit Safari with the three dots (iOS 26 and newer), Safari before that, and Chrome. Until now Chrome on an iPhone was told nothing.
- **Android.** A button, **Add to Home Screen**, brings up the phone's own question, and the phone adds the app. There is no warning, because notifications work there without it.
- **Turning notifications on.** The same question as on the card, on a page of its own, with a line for each kind of news the person can get.
- **Not now** for the Home Screen counts for a week on that device. For notifications it stays as it was: it is not asked again there.
- **The Account page** of an iPhone in a browser has the warning and **Show me how**.

## Out of scope

- Adding the app to an iPhone by itself. Apple gives a website no way to do that.
- Making people add the app before they can use it. Mark chose that they can skip it.
- The Home Screen for an HOA without Phone notifications, for an Estate Admin, a guard of an estate and a Product Owner.
- Firefox, Edge and other browsers on an iPhone, whose buttons we have not looked at. They get nothing, as today.
- An Add button on a computer.

## Capabilities

### New Capabilities

- `notifications/home-screen`: the page after sign-in, the steps for an iPhone and the button for Android.

### Modified Capabilities

None as spec deltas. The pages take the place of the card in "Asking to turn them on" of `add-phone-notifications`. When a question is asked, that it is asked after a press, and that "Not now" counts stay as that requirement says.

## What can go wrong

### Failures

- **The words or the places of the buttons change with a new iOS.** The steps are then wrong until we change them. Accepted risk: "Not now" is always there, and the file with the words says to look again with each new iOS.
- **Someone chose another layout of Safari**, where the Share button is in view. The steps say to press that one if they see it. In Chrome with the address at the bottom the arrow points to the wrong end, and the words are still right. Accepted risk.
- **The offer of Android comes late**, after the first page is open. That page is never taken away. The question comes the next time the person goes to their first page.
- **Chrome on Android makes no offer**, such as when the app was added already. Nothing is asked.
- **The server does not say what the person can get.** The first page opens, and the question waits for the next visit.

### Bad input

- No form and no new request. What a browser says about itself is only used to choose the steps. A browser that says something else gets the wrong steps or none.

### Misuse and abuse

- **Too many questions.** At most one in a visit, only in place of the first page, and never over a page that someone opened from a notification, an email or a link.

### Permissions (who must NOT be able to do this)

- Someone without notifications (feature off, Product Owner, people of an estate) must not be told about them. Handled, with tests. The pages show nothing of the HOA.

### Resident privacy

- One more flag on the device: when "Not now" was pressed. It has nothing about the person in it, and it is not sent to the server.

### Edge cases

- **Signing in twice.** The app on the Home Screen of an iPhone does not know the sign-in of the browser. The steps say to sign in there.
- **The app was added, and someone opens the browser again.** An iPhone does not tell a website that it was added, so the page can come back there after a week. Accepted risk.
- **"Open as Web App" was turned off while adding.** The icon then opens the browser, where the page comes again. The steps say to leave it on.
- **A person with two HOAs** who opens the other one in the same visit is not asked again.
- **Less motion.** The arrow stands still.

## Decisions

Mark answered on January 2, 2027 (Manila time): people can skip it, the warning is on the first page, and turning notifications on is a page of its own.

**Assumptions added while writing (please check in review)**

- A week for "Not now" comes from the samples. So does asking about notifications first on Android, and about the Home Screen the next time.
- On a computer notifications are asked on the same page, in the middle of the screen.

## Impact

- The PWA only. No change to the server, no new data and no new library.
- To try on a real iPhone and a real Android phone, together with task 3.2 of `add-phone-notifications`.
