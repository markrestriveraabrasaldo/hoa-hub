# Proposal: Add manual payments for HOA dues (add-manual-payment)

## Why

HOAs on hoa-hub collect dues outside the app today, by GCash, bank transfer or cash, and track them in notebooks or spreadsheets. Residents can't easily see what they owe, and admins spend hours matching screenshots in group chats to houses. This change gives each lot a clear bill and balance, lets residents send proof of payment in the app, and gives admins one place to check and record it. No money moves through hoa-hub. Card or online payment processing is a later change.

This change builds on `add-auth` ([PR 5](https://github.com/markrestriveraabrasaldo/hoa-hub/pull/5)): its roles, one HOA per account, HOA data isolation, lots, owner or tenant per lot, email service and audit trail.

## Who it is for

| Role | What they can do in this change |
| --- | --- |
| **HOA Admin** | Set the monthly dues and custom amounts for specific lots, add one-off charges, set the HOA's payment details, review payments, record refunds, reverse mistakes, change the partial-payment setting, and download reports. Only for their own HOA. |
| **HOA Member** (owner or tenant) | See their own lot's bills, balance, credit and history. Submit, edit or cancel a payment while it waits for review, and ask for a refund of credit. |
| **Security** | No access to payments. |
| **Product Owner** | No day-to-day access. Read-only access for support through the audited support view from `add-auth`. |

## What Changes

- Each HOA has one monthly dues amount. An HOA Admin can set a custom amount for any specific lot.
- On the 1st of each month the app creates a bill for every lot, due on the 15th. Admins can also add one-off charges (for example, a special assessment or a penalty) to one lot or to all lots.
- Each HOA lists its payment details (GCash numbers, bank accounts, cash instructions) on the payment page.
- An approved member pays outside the app, then submits a payment: the amount paid, the date, the method, and **either** a receipt photo **or** a reference number. One of the two is enough.
- While it waits for review, the member can edit or cancel the payment.
- An HOA Admin checks the payment against their own GCash or bank records, then approves it with the amount actually received, or rejects it with a reason.
- Approved money goes to the lot's oldest unpaid bill first. Anything short stays owed, and anything extra becomes credit for the next bill.
- Each HOA has an "Allow partial payments" switch, on by default. When it is off, members can't submit less than what they owe. An accidental short payment is still recorded, because the money is real.
- When paying more than they owe, the member chooses "Keep as credit" (default) or "Refund me". A member can also ask for a refund of existing credit at any time.
- Refunds happen outside the app. The admin records each refund with its GCash or bank reference number, and the member is notified.
- Approved payments can't be edited or deleted. An admin reverses one with a required reason, and both entries stay in the history.
- When a payment is approved, its receipt photo is deleted. The app keeps the payment details and two fingerprints of the image: an exact one that catches the identical file, and a visual one that also catches the same receipt cropped, resized or re-screenshotted. So a reused receipt is still caught after the photo is gone.
- After the due date an unpaid bill is marked "overdue" and the lot gets a reminder email. There are no automatic late fees.
- Members get emails when a payment is approved, rejected, adjusted or reversed, and when a refund is recorded. Admins see a queue of payments waiting for review.
- Admins can download a CSV of payments and lot balances.
- Every money action goes into the HOA's audit trail.

## Out of scope

- Card, online banking or e-wallet payments processed by hoa-hub, and automatic matching with GCash or bank statements.
- Reading the reference number from a receipt photo automatically (text recognition). In this change the admin types it in while reviewing. **Planned as a later change**: text recognition would only pre-fill the field, and the admin would still confirm it, because GCash and bank screenshots vary.
- Automatic late fees or interest. Admins add penalties by hand as one-off charges.
- Official receipts or tax documents. The app shows a payment confirmation only.
- More than one currency per HOA.
- Payment plans or installment schedules.
- Billing HOAs for using hoa-hub (SaaS subscription billing).
- Choosing the tech stack. The design describes approaches, not libraries.

## Capabilities

### New Capabilities

- `payments/billing`: dues amounts, custom amounts per lot, monthly bills, one-off charges, balances, credit, overdue status and the partial-payment setting.
- `payments/manual-payment`: the HOA's payment details, submitting proof of payment, admin review, refunds, reversals, receipt photo handling, notifications, reports, privacy and the audit trail for money actions.

### Modified Capabilities

None. `auth/membership` is used as is: payments follow its HOA isolation, role and audit rules.

## What can go wrong

Each item says how the change handles it, or marks it as an accepted risk. The design explains the "how" for each one.

### Failures

- **Network drops or the member double-taps Submit**: each submission carries a one-time key, so a retry never creates a second payment. Handled.
- **Photo upload fails halfway**: the payment is not saved until the file is fully stored, and the member can try again. Handled.
- **Email service is down**: the approval, rejection or refund is still saved and shown in the app. The email is retried later. Handled.
- **Monthly bill run fails or runs twice**: bills are created at most once per lot per month, and a failed run can be re-run safely. Handled.
- **Database fails halfway through an approval**: approving a payment and applying it to bills happen together or not at all. Handled.

### Bad input

- Zero, negative, too many decimals or absurdly large amounts are rejected. Handled.
- A payment with neither a photo nor a reference number is rejected. Handled.
- Files that aren't JPG, PNG or PDF, or are over 10 MB, are rejected. The real file type is checked, not just the name. Handled.
- A payment date in the future, or more than a year back, is rejected. Handled.
- A reference number already used in the same HOA is rejected. Handled.

### Misuse and abuse

- **Fake or edited receipt photo**: the admin must check their own GCash or bank records before approving. **Accepted risk**: hoa-hub can't verify a receipt by itself.
- **Reusing an old receipt**: the same reference number is blocked. A photo that matches an earlier one, either as the identical file or visually (cropped, resized or re-screenshotted), is flagged to the admin, even after the earlier photo was deleted. Handled.
- **Spam submissions**: a lot can have at most 10 payments waiting for review at once. Handled.
- **Admin approving a fake payment for a friend, or hiding a real one**: every approval, rejection, adjustment, reversal and refund is in the audit trail with who did it, when and why. **Accepted risk**: an admin can still misuse their own HOA's access; the board is responsible for choosing admins.
- **Malicious file upload**: files are stored privately, never run, and served only through short-lived signed links. Handled.

### Permissions (who must NOT be able to do this)

- A member must not see or pay another lot's bills, or see another lot's payments or receipts. Handled, with tests.
- An admin of one HOA must not see or change another HOA's bills, payments or settings. Handled, with tests.
- Members must not approve, reject, reverse, add charges, change amounts or record refunds. Handled, with tests.
- Security must not see any payment data. Handled, with tests.
- Pending, removed or locked accounts must not see or submit payments. Handled, with tests.
- A member must not edit or cancel a payment once it has been reviewed. Handled, with tests.

### Resident privacy

- Receipt photos often show a name, phone number or account number. Only that lot's members and the HOA's admins can see them. They are never reachable by a public link, and they never appear in logs or emails.
- A receipt photo is deleted as soon as its payment is approved. Photos on rejected or cancelled payments are deleted after 30 days.
- After deletion the app keeps the amount, payment date, method, reference number, who submitted it, who reviewed it and the image fingerprint. These records are kept for good, because they are the HOA's financial history.
- When a member is erased under `add-auth`, their payments stay, shown as made by "former resident".
- New residents of a lot see what the lot owes, but not earlier residents' payments, receipts or names.

### Edge cases

- **Several members in one lot**: any approved member, owner or tenant, can pay. All of them see the same bills and balance.
- **Lot sold with a balance or credit**: the balance and credit stay with the lot.
- **Admin changes the monthly amount**: it applies from the next bill. Bills already created don't change.
- **Two admins reviewing the same payment**: the first decision wins, and the second admin sees it was already handled.
- **Member edits a payment while an admin is reviewing it**: the admin's decision only applies to the version they saw; if it changed, they are asked to look again.
- **A lot with no members, or a vacant lot**: it still gets bills, and the balance waits for whoever joins.
- **A new HOA or a new lot mid-month**: the first bill is the next 1st of the month. The admin can add a one-off charge for the current month.
- **Paying in advance**: extra money becomes credit, and each new bill uses credit first.
- **Thousands of lots**: bills are created in batches, and the review queue and reports are paged and searchable.
- **Time zones**: each HOA has a time zone, and "the 1st" and "overdue" follow it.

### Money

- Amounts are stored as whole centavos, never as floating-point numbers, so there is no rounding drift.
- Balance and credit are always worked out from the history of charges, payments, refunds and reversals, never typed in by hand.

## Grill log

The `/grill` session was run with Mark on 2026-12-09.

**Decisions**

- Idea: the HOA Admin charges dues per lot. Members pay outside the app (GCash, bank or cash) and submit proof. The admin checks it and approves or rejects it. No money moves through hoa-hub.
- Proof: a receipt photo or a reference number. Either one is enough.
- Charges: one monthly amount per HOA, with a custom amount for any specific lot. Bills are created on the 1st and due on the 15th. Admins can add one-off charges.
- Who pays: every approved member of the lot, owner or tenant.
- Partial and extra: an "Allow partial payments" switch per HOA, on by default. When overpaying, the member chooses "Keep as credit" (default) or "Refund me". Money goes to the oldest unpaid bill first.
- Accidents: members can edit or cancel a payment until it is reviewed. The admin approves the amount actually received, and the member is told of any difference. An accidental short payment is recorded even when partials are off. Extra money becomes credit, and the member can ask for it back at any time.
- Late fees: none automatic. Bills are marked overdue with a reminder, and admins add penalties by hand.
- Mistakes: approved payments are never edited or deleted, only reversed with a reason. The app never moves money: a wrong-lot payment is reversed and re-applied, a bounced one goes back to owed, and real refunds are sent outside the app and recorded with their reference number.
- Duplicates: the same reference number is blocked within an HOA, and look-alike images are flagged using an exact and a visual image fingerprint (visual chosen so cropped or re-screenshotted receipts are caught).
- Photo-only payments: the system doesn't read the reference number. The admin types it in while reviewing. Text recognition that pre-fills it is a later change.
- Files: JPG, PNG or PDF, up to 10 MB.
- Receipt privacy: only that lot's members and HOA Admins. Never Security, never public links.
- Review conflicts: the first admin decision wins.
- Sold lot: the balance stays with the lot. New residents don't see old receipts or names.
- Amount changes: apply from the next bill.
- Payment details: the admin lists the HOA's GCash and bank details on the payment page.
- Money format: one currency per HOA (PHP by default), stored to the centavo.
- Records: payment details are kept for good. The receipt photo is deleted when the payment is approved, keeping its details and an image fingerprint. Photos on rejected or cancelled payments are deleted after 30 days.
- Reports: a CSV of payments and balances for admins.

**Open risks**

- Fake receipts can't be detected by the app. Admins must check their own GCash or bank before approving.
- Once a payment is approved its photo is gone, so a later dispute relies only on the kept details and the admin's own GCash or bank records.
- A dishonest admin can still approve or reverse payments in their own HOA. The audit trail shows it, but doesn't stop it.
- The tech stack isn't chosen, so the design names approaches, not specific libraries.

**Assumptions added while writing (please check in review)**

- When a member types the payment date, it can't be in the future or more than a year back.
- A lot can have at most 10 payments waiting for review at once.
- When a payment is approved without a reference number, the admin must type one in from the photo (or enter "CASH" with a note for cash payments) before the photo is deleted.
- Overdue reminders are sent the day after the due date, then every 7 days while the bill stays unpaid, up to 3 times.
- Each HOA has a time zone, set by the Product Owner when creating the HOA (default Asia/Manila).
- Product Owners only see payment data through the audited support view, read-only.
- The partial-payment switch, payment details and dues amounts can only be changed by HOA Admins, and each change is in the audit trail.

## Impact

- Depends on `add-auth` (PR 5) being approved first: it uses its `Hoa`, `Lot`, `Membership`, roles, HOA-scoped data layer, email service and audit trail.
- New data: dues settings, charges, payments, allocations, refunds, reversals and stored files.
- New external service: private file storage for receipt photos, which needs secrets kept out of the repo.
- A scheduled job runs daily per HOA to create monthly bills, mark overdue bills, send reminders and delete old photos.
