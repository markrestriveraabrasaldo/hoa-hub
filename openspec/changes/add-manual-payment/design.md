# Design: add-manual-payment

## Context

There is no app code yet and the tech stack is not chosen (see `AGENTS.md`). This design picks approaches, not libraries. It builds on `add-auth`: every request already knows the user's account, HOA, lot, role and membership status, data access goes through the HOA-scoped layer, and the audit trail and email interface exist.

See `proposal.md` for why, who it is for and what is out of scope. The behaviour is defined in `specs/payments/billing/spec.md` and `specs/payments/manual-payment/spec.md`.

## Goals / Non-Goals

**Goals:**

- A lot's balance that is always correct and can be explained line by line.
- Payment records that hold up when the board or a resident questions them later, even after the receipt photo is gone.
- Room to add online payments later, as one more way a payment arrives, without changing bills or balances.

**Non-Goals:**

- Moving money, or connecting to GCash or bank APIs.
- Accounting features beyond what an HOA treasurer needs to see who paid what (no general ledger, no tax documents).

## Decisions

### 1. Data model: a lot ledger

Entities, all carrying `hoa_id`:

- `DuesSetting`: the HOA's monthly amount, currency, time zone, due day (15), the partial-payment switch and the payment details text.
- `LotDuesOverride`: a custom monthly amount for one lot, with the date it starts.
- `Charge`: one bill line for one lot: monthly dues for a given month, or a one-off charge with a description. Has an amount and a due date.
- `Payment`: what a member submitted: lot, submitted by, amount claimed, date paid, method, reference number, file reference, image fingerprint, refund-or-credit choice, a one-time submission key, a version number, and a status (`pending`, `approved`, `rejected`, `cancelled`). After review it also holds the amount received, the reviewer and the review time.
- `Allocation`: how much of an approved payment went to which charge.
- `Refund`: a refund the admin sent outside the app: lot, amount, method, reference number, optional screenshot, recorded by.
- `Reversal`: undoes one approved payment or one refund, with a reason and who did it.

Lot balance = charges − allocated payments, and lot credit = approved payments not allocated − refunds. Both are always computed from these rows, never stored as an editable number. A cached total can be added for speed, but it is rebuilt from the rows.

- **Why:** an HOA treasurer must be able to answer "why do I owe this?" line by line. An editable balance field can't explain itself and drifts.
- **Alternative considered:** a single `balance` column per lot updated on each action. Simpler, but one bug or concurrent update makes it wrong forever with no trail.

### 2. Money as whole centavos

All amounts are integers in the smallest currency unit (centavos for PHP), with the currency stored on `DuesSetting`. Input is parsed from text with at most 2 decimals; anything else is rejected. Displays format from the integer.

### 3. Applying money: oldest bill first

When a payment is approved, its received amount is applied to the lot's unpaid charges from the oldest due date, then by creation time. What is left becomes credit. When a new charge is created and the lot has credit, the credit is applied to it straight away. Allocation runs inside the same transaction as the approval.

### 4. Partial-payment switch

When the switch is off, the submit form rejects an amount below the lot's current balance (unless the balance is zero, in which case any amount is advance credit). The admin's approve action is not limited by the switch: the admin always records the amount actually received, because that money already exists.

### 5. Review: conditional update with a version check

Approve and reject only succeed if the payment is still `pending` and its version matches the version the admin opened. Editing by the member bumps the version. So two admins can't both decide, and an admin can't approve something the member changed after they looked.

### 6. Reversals and refunds instead of edits

There is no edit or delete for approved payments or recorded refunds. A `Reversal` row cancels the effect of one approved payment (its allocations are released, and the charges become unpaid again) or of one refund (the credit comes back). Re-applying a wrong-lot payment means reversing it and the admin recording a new approved payment on the right lot, linked to the original. A refund can't be larger than the lot's credit.

### 7. Receipt files: private storage, delete on approval

Uploads go to private object storage, under a random name, never the original file name. The server checks the real file type from its contents (JPG, PNG or PDF only) and the size (10 MB). Files are only served through short-lived signed links, after the HOA scope and role checks pass, and with a download header so they are never shown as a web page.

On upload the server stores two fingerprints (see Decision 8). When a payment is approved:

1. If it has no reference number, the admin must enter one (or "CASH" plus a note) in the approve form.
2. The approval transaction saves the payment details and marks the file for deletion.
3. A cleanup job deletes the file from storage and clears the file reference. The fingerprint stays.

Photos on rejected or cancelled payments are deleted the same way 30 days later. Refund screenshots follow the same rule and are deleted once recorded.

- **Why:** Mark chose to delete photos on approval to keep as little personal data as possible. Deleting through a job means a storage outage can't block an approval; the job retries until the file is gone.
- **Trade-off:** a dispute after approval can't look at the photo again. Accepted (see Risks).

### 8. Duplicate detection

Reference numbers are normalised (trimmed, upper-cased, spaces and dashes removed) and unique per HOA among non-cancelled, non-rejected payments, enforced by a database constraint. Two kinds of row are left out of the constraint: `CASH`, which many payments share, and a payment moved to the right lot, whose number is still held by the reversed payment it replaces. The database refuses a moved payment with any other number.

Each uploaded receipt gets two fingerprints, both short codes computed from the file and kept after the file is deleted:

- **Exact fingerprint:** a cryptographic hash (for example SHA-256) of the file bytes. It only matches the identical file re-uploaded.
- **Visual fingerprint:** a perceptual hash (for example pHash or dHash) of the image, reduced to a small greyscale grid so it stays the same, or nearly the same, when the image is resized, recompressed, lightly cropped or re-screenshotted. Two images are a match when their visual fingerprints differ in only a few bits (a threshold tuned during build with sample receipts). For PDFs, the first page is rendered to an image first.

New uploads are compared against the HOA's earlier fingerprints, including those of deleted photos. An exact match or a close visual match does not block the member, but shows a "possible reused receipt" warning, with a link to the earlier payment, on the admin's review screen. Neither fingerprint can be turned back into the photo, so keeping them doesn't keep the personal data on it.

- **Why visual as well as exact:** reusing a screenshot is the most likely trick, and a re-screenshot or crop changes every byte of the file, so an exact hash alone would miss it.
- **Alternative considered:** reading the text on the receipt (OCR) and comparing reference numbers. Planned later as a pre-fill for the admin, not as the duplicate check.

### 9. Repeat-safe submission

The submit form carries a one-time key. The server stores it with the payment under a unique constraint, so a retried or double-tapped submit returns the first payment instead of creating a second one. The upload is stored first, then the payment row; if the row fails the file is left without a payment and cleaned up by the job.

### 10. Scheduled job per HOA

A daily job runs per HOA, in the HOA's time zone, and:

- On the 1st, creates that month's dues charge for every lot that doesn't already have one (unique on lot + month), in batches.
- Marks charges overdue the day after their due date, and sends reminders (day 1, then every 7 days, at most 3).
- Deletes receipt files that are due for deletion.
- Retries notification emails that failed.

Every step is safe to run twice. A failed run is retried the next hour, and failures alert the platform team.

### 11. Roles and isolation

All payment data goes through the `add-auth` HOA-scoped layer, so another HOA's records come back as "not found". On top of that:

- Members can only reach charges, payments and refunds of the lot on their own active membership. Requests for another lot's records are "not found".
- Only HOA Admins can change settings, add charges, review, refund or reverse.
- Security has no payment routes at all.
- Product Owners only read payment data through the audited support view.
- Members only see payments made while they were members of the lot, so new residents don't see earlier residents' payments or names. Charges and the balance are visible to all current members of the lot.

### 12. Notifications

Emails (approved, rejected, amount adjusted, reversed, refund recorded, overdue reminder) go to all active members of the lot through the `add-auth` email interface. They contain the amount, lot and a link into the app, never the receipt photo or reference number. A failed send never undoes the action; it is retried by the job.

### 13. Audit trail

Settings changes, custom lot amounts, one-off charges, approvals, rejections, amount adjustments, reversals and refunds are written to the `add-auth` append-only audit trail with the actor, target and reason.

### 14. Reports

The CSV export is built on the server from the same scoped queries, for the admin's HOA only. It includes payments (date, lot, amount, method, reference, status, reviewer) and balances per lot. It does not include names of erased members or receipt files. Cells starting with `=`, `+`, `-` or `@` are escaped so the file can't run formulas in a spreadsheet.

## How each "What can go wrong" item is handled

| Proposal item | Handled by |
| --- | --- |
| Network drop, double-tap | Decision 9: one-time submission key. |
| Upload fails halfway | Decision 9: file first, then payment; orphans cleaned up. |
| Email service down | Decision 12: action saved, email retried by the job. |
| Bill run fails or runs twice | Decision 10: unique lot + month, safe re-runs. |
| Failure halfway through approval | Decision 3: approval and allocation in one transaction. |
| Bad amounts | Decision 2: integer centavos, strict parsing, upper limit. |
| No photo and no reference | Validated on submit (spec). |
| Wrong file type or size | Decision 7: content-based type check, 10 MB limit. |
| Bad payment date | Validated on submit (spec). |
| Reused reference number | Decision 8: unique per HOA. |
| Fake receipt | **Accepted risk.** Review screen reminds the admin to check their own records. |
| Reused receipt photo | Decision 8: fingerprint match warns the admin. |
| Spam submissions | Limit of 10 pending payments per lot (spec). |
| Dishonest admin | Decision 13: audit trail. **Accepted risk.** |
| Malicious file | Decision 7: private storage, random names, download-only signed links. |
| Another lot's data | Decision 11: lot-scoped queries, "not found". |
| Another HOA's data | Decision 11: `add-auth` HOA scope. |
| Members doing admin actions | Decision 11: server-side role checks. |
| Security seeing payments | Decision 11: no payment routes for Security. |
| Pending, removed or locked accounts | `add-auth` active-membership check applies to every payment route. |
| Editing after review | Decision 5: edits only while `pending`. |
| Receipt privacy | Decision 7: private storage, signed links, delete on approval; Decision 12: no photos or references in email. |
| Records after erasure | Payments keep account IDs; erased accounts display as "former resident" per `add-auth`. |
| New residents seeing old payments | Decision 11: payments filtered to the member's own membership period. |
| Several members per lot | Decision 1: payments belong to the lot. |
| Lot sold with balance | Decision 1: balance belongs to the lot, not the person. |
| Amount changes | Decision 1: override has a start date; existing charges are never changed. |
| Two admins reviewing | Decision 5: conditional update. |
| Member edits during review | Decision 5: version check. |
| Vacant lot, new lot, new HOA | Decision 10: bills for every lot from the next 1st. |
| Paying in advance | Decision 3: credit applied to new charges. |
| Thousands of lots | Decision 10: batches; paged queues and reports. |
| Time zones | Decision 10: job runs in the HOA's time zone. |
| Rounding | Decision 2: integer centavos. |
| Balance correctness | Decision 1: balance computed from rows. |

## Risks / Trade-offs

- [Deleting the photo on approval removes evidence for later disputes] → Keep reference number, amounts, reviewer and fingerprint; admins check their own GCash or bank history. Accepted by Mark.
- [Computing balances from history gets slower as years pass] → Add a cached total per lot, rebuilt from the rows, if it becomes slow.
- [Visual fingerprints can miss heavily edited copies, or flag two genuinely different receipts that look alike, since GCash receipts share one layout] → It only warns, never blocks, and the admin sees both payments side by side; the match threshold is tuned with fake sample receipts during build. The reference number check is the hard rule.
- [Member-typed reference numbers may have typos, letting a duplicate slip past] → Admin compares the photo and their own records while reviewing.
- [Members only see payments from their own membership period, so a new owner can't see why an old balance exists] → They see the charges and balance; the admin can explain or export the history.

## Migration Plan

New tables only, created after `add-auth`'s tables. Existing HOAs start with no dues setting: the payment pages stay hidden for members until an admin sets the monthly amount and payment details. Admins can enter an opening balance per lot as a one-off charge (or opening credit as an approved "opening balance" payment) when they move over from spreadsheets.

Rollback: hide the payment pages behind a per-HOA setting. Records stay in the database untouched.

## Open Questions

- Which file storage provider. The code speaks the S3 standard, which many providers support, so this is a setting. Picked by default while the provider is open.
- Whether HOAs need to import opening balances in bulk from a spreadsheet. Treated as manual entry for now.
- Later change: read the reference number from a photo with text recognition to pre-fill the admin's field. The admin still confirms it.
