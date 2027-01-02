# Proposal: Fewer mistakes when paying, checking and typing (prevent-lost-work-and-typos)

## Why

On January 2, 2027 Mark asked where else the app needs the kind of help that the picture preview gives. He saw samples of three improvements and said to build them:

- An HOA Admin had to download a receipt to read it, and to remember what the member typed while looking at it.
- A member had to type the HOA's account number into GCash or a bank app by hand. One wrong digit sends money to a stranger.
- One press on "Back" threw away a whole form without a word.

## Who it is for

HOA Admins who check payments and write announcements, and members who pay.

## What Changes

- **A receipt larger, beside what was typed.** On the page of a payment the photo shows as a print. Pressing it shows it over the whole screen, with the amount, the date paid and the reference that the member typed under it. Pressing the photo zooms in on that place, and pressing again zooms out. Download stays.
- **Copy.** Each account or mobile number in "Where members pay" gets a Copy button. It copies the number alone, without spaces and dashes.
- **A question before leaving.** On the payment form and the announcement form, for new ones and for edits, leaving after a change asks "Leave this payment?" or "Leave this announcement?", with Stay here and Leave.

## Out of scope

- Keeping a draft. What someone leaves is gone, as the question says.
- Reading the amount or the reference out of a receipt, or comparing them for the admin.
- A new field for account numbers. The HOA goes on writing where to pay in its own words.
- The question on other forms.

## Capabilities

### New Capabilities

- `payments/payment-help`: reading a receipt larger, and copying an account number.
- `app/leave-question`: the question before someone loses what they typed.

### Modified Capabilities

None. What is sent, who may see a receipt and how long its link works stay as `add-manual-payment` says.

## What can go wrong

### Failures

- **The link of the receipt ended** while the page was open. It works for one minute. The app uses the photo that is already loaded, and asks for a new link once if the browser needs the photo again.
- **The browser does not let the app copy.** The form says so, and the number can still be selected by hand.

### Bad input

- **Numbers are found by their look**: at least 7 digits with single spaces or dashes between them. A shorter account number gets no button and shows as text. Another long number on the line, such as a postal reference, would get a button too. A date does not.
- **Two numbers on one line**: the line stays whole, and each number is listed under it with its own button, because nobody can say which words belong to which.

### Misuse and abuse

- None new. Only what the HOA Admin wrote is copied.

### Permissions (who must NOT be able to do this)

- No new right. Only an HOA Admin who may review the payment sees its receipt, as before.

### Resident privacy

- The receipt is read from the same short link as before. Nothing is kept on the device, sent or logged.

### Edge cases

- **Closing the tab or the app.** Only the browser can ask then, in its own words. An iPhone often does not ask at all, and closing an app from the Home Screen never does. Mark was told.
- **Signing out, or switching to the other HOA,** does not ask. Both are chosen on purpose and replace the page.
- **After sending,** nobody is asked.
- **Typed and taken out again:** nobody is asked.
- **A receipt that is a PDF** is opened by downloading it, as before.

## Decisions

Mark saw the samples on January 2, 2027 (Manila time) and said "build it".

## Impact

- The PWA only. No change to the server, and no new library.
