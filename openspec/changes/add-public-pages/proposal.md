# Proposal: A public home page, a privacy policy and terms (add-public-pages)

## Why

Someone who opens the site without an account lands on the sign-in form, and learns nothing about what the app is. There is no privacy policy and no terms, though the app keeps names, lots, visitors and payments, and Google asks for all three pages before it shows the app's name on its sign-in screen. On December 31, 2026 Mark went through samples of the home page in several rounds, picked the "Evening" page with the name and the menu floating over it, liked the sample of the screen where the owner changes the pages, and said to build it.

## Who it is for

Anyone who opens the site: residents, officers of an HOA and guards who want to know what the app is before they join. The screen to change the pages is for Product Owners only.

## What Changes

- **A home page** at `/` for someone who is not signed in. It says what the app is, who it is for, how dues, visitors and the map work, what officers get, how to join and why the app asks for details. It has Sign in, a menu to its parts, and links to the privacy policy and the terms.
- **A privacy policy** at `/privacy` and **terms** at `/terms`, in the same look, for everyone, signed in or not.
- **Links to both** under the sign-in form, on the join form, on the Account page and on the page of a visitor's pass.
- **App and pages**, a new screen of the Product Owner. The owner fills in the app's name, who runs it, the support email, the data protection officer and the address, and changes every text of the three pages. Nothing shows to the public until the owner puts it live. Each version that went live is kept.
- **A note in the app** when the owner says that a change is important: residents and admins get a line in the bell that the privacy policy and terms changed.

## Out of scope

- The name inside the app, in emails and under the icon of an installed app. They keep saying "HOA Hub" until the name is decided for good. The name the owner types shows on the three public pages only.
- Changing the photos, the order of the parts, or the small sample pictures (the bill, the pass) on the home page. Only the words change.
- Asking people to agree again when the terms change. They are told, and the earlier versions are kept.
- Other languages.
- A contact form. The pages give the support email address.
- Announcements from an HOA. The note in the bell is only about these pages.

## Capabilities

### New Capabilities

- `app/public-pages`: the home page, the privacy policy and the terms, and where the app links to them.
- `app/app-and-pages`: how a Product Owner changes them and puts them live.

### Modified Capabilities

- None. Where each role lands after signing in stays in `add-auth`. The bell stays in `add-gate-pass` and `add-hoa-contact-and-payment-news`, and gets one more kind of line.

## New packages and design values

- `gsap` (the scroll effects), `lenis` (smooth scrolling) and `three` (the small village in 3D) are new, for the home page only. They load with that page and never with the app itself. Mark asked for these effects by name and approved the packages on December 31, 2026.
- `@fontsource/instrument-serif`, the serif of the headings on the public pages, shipped inside the app like the other fonts.
- New design tokens for the public pages, in `docs/design/tokens/evening.css`: the dark greens of the evening page, the golds of the progress line, and the serif. The Paper pass tokens do not change.
- `add-paper-motion` says that motion is CSS without a library. That stays true inside the app. The home page is the one exception, and people who ask their device for less motion get a still version of it.

## What can go wrong

### Failures

- **The pages are not live yet.** `/` goes to the sign-in form as it does today, `/privacy` and `/terms` say that the page is not ready, and the app shows no links to them.
- **The pages do not load.** The home page falls back to the sign-in form. The policy and the terms say so, with a button to try again. The links in the app are left out, and the rest of each screen works.
- **A phone that cannot draw 3D, or a slow connection.** The village is replaced by a flat drawing of the same map. Photos load as the reader gets near them.
- **Less motion.** People who ask their device for less motion get every part of the home page as a plain page that does not move.
- **A detail is still empty.** The owner cannot put the pages live until the name, who runs it, the support email, the data protection officer and the address are filled in, so no page goes out with a blank.
- **Text that is too long, or not a page at all.** The backend takes only the fields of the pages, each up to a length, and refuses the rest.
- **Saving fails.** The screen says so and keeps what was typed.

### Misuse and abuse

- **Words that are not true.** The policy says what the app really does. Changing the words does not change the app, and the screen says so beside each part that states a fact. This stays an accepted risk: the owner is responsible for the text, and a lawyer should read it before the real launch.
- **Scripts in the text.** Everything the owner types is shown as text, never as HTML.
- **Someone reads the pages very often.** The public address gives only what the owner made public, and it changes nothing.

### Permissions

- Reading the live pages: everyone, with no account.
- Reading the draft and the earlier versions, saving, dropping the draft and putting it live: Product Owners only. An HOA Admin, an Estate Admin, a member and a guard are refused, and so is someone who is not signed in.

### Resident privacy

- The pages hold no resident data. The only personal details on them are what the owner chose to print: who runs the app, the support email, and the name and address of the data protection officer.
- The note in the bell says only that the pages changed. It is saved for each person on their own, as every other note is.
- The home page loads its photos, fonts and scripts from the app's own address. Nothing on it calls another site, and it sets no cookie.

### Edge cases

- **Two Product Owners change the draft at once.** The last save wins. There is one draft, and the screen shows when it was last saved. Accepted, because there are very few owners.
- **Nothing changed.** Put live is off while the draft is the same as what is live.
- **Only the home page changed.** The date on the privacy policy and the terms stays what it was. It moves only when one of those two, or a detail printed on them, changed.
- **Very many people to tell.** The notes are written in one statement, inside the same transaction as the version.
- **The app is installed.** An installed app that is signed out opens at the sign-in form, not at the home page.
