# Remember several admins in one browser

## Why

"Don't ask again here for 30 days" works for one admin only. A browser keeps one cookie for it, and every admin who ticks the box replaces the cookie of the one before. In an HOA office where two admins share a computer, each of them is asked for a code every time the other one has signed in. That teaches people to turn to shortcuts, such as sharing one account.

## What changes

- When an admin ticks the box, everyone whom that browser already remembered stays remembered, each until their own 30 days end.
- The cookie still gets a new random value each time, and the value from before stops working for everyone.

Nothing on the screens changes.

## What does not change

- Each admin types their own code first. Being remembered is for one account, and never lets one admin in as another.
- A password is still needed at each sign-in.
- A password reset, a new phone and turning the code off still end it for that person in every browser.

## What can go wrong

- **Someone copies the cookie.** It is of use only with the password of an account it remembers. As before it is kept from scripts and other sites, and the backend stores only its hash. A browser shared by two admins now has one cookie that stands for both, as the browser itself does.
- **Someone plants their own cookie in the browser of an admin.** The admin gets a new value that the other person does not know, so nothing of the admin's is trusted for them.
- **Another admin's 30 days get longer.** They do not. Only the value moves, and the end stays.

## Out of scope

- A list of remembered browsers on the account page.
