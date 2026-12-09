# Tasks: add-manual-payment

Before any of these start, `add-auth` must be approved and its foundation tasks (1 and 2) built, and the team must have picked the tech stack. Every task that changes behaviour includes its tests, including the negative scenarios from the specs.

## 1. Foundation

- [ ] 1.1 Choose a private file storage service and a fake for tests; verify a test can store, fetch through a short-lived signed link and delete a file
- [ ] 1.2 Create the `DuesSetting`, `LotDuesOverride`, `Charge`, `Payment`, `Allocation`, `Refund` and `Reversal` tables with `hoa_id` on each (design Decision 1); verify migrations run and tests show the unique lot + month, unique submission key and unique normalised reference-per-HOA constraints reject duplicates
- [ ] 1.3 Add a money type that stores whole centavos and parses text with at most 2 decimals (Decision 2); verify tests for valid amounts, zero, negative, 3 decimals, text and the PHP 10,000,000.00 upper limit
- [ ] 1.4 Add fake seed data: two HOAs with lots, members, a few bills and payments, all fictional; verify the seed contains no real resident data or real receipts

## 2. Billing

- [ ] 2.1 Implement dues settings and the partial-payment switch for HOA Admins; verify tests for setting the amount, invalid amounts, members and guards refused, another HOA's admin getting "not found", and audit entries
- [ ] 2.2 Implement custom amounts per lot; verify tests for a custom amount used from its start month, removal, another HOA's lot and a member refused
- [ ] 2.3 Implement the lot balance and credit calculation from the ledger rows, including applying credit to new charges (Decisions 1 and 3); verify tests for advance credit, balance staying with the lot after members change, and the calculation matching a hand-worked example
- [ ] 2.4 Implement one-off charges for one lot or all lots; verify tests for both, missing or too-long descriptions, invalid amounts and a member refused
- [ ] 2.5 Implement the daily per-HOA job: monthly bills on the 1st, overdue marking, up to 3 reminders (Decision 10); verify tests with a controlled clock for bill creation in the HOA's time zone, running twice, a vacant lot, no amount set, overdue the day after the due date, paid-on-time bills, the reminder limit and email failure
- [ ] 2.6 Implement the member bills page; verify tests that a member sees only their own lot, a pending member sees nothing, and Security is refused

## 3. Submitting payments

- [ ] 3.1 Implement the HOA payment details on the payment page; verify tests for showing them, the "not set up yet" message and another HOA's page being "not found"
- [ ] 3.2 Implement payment submission with photo or reference, method, date and the credit-or-refund choice (Decisions 7 and 9); verify tests for each valid case, neither photo nor reference, bad amount, bad date, a renamed non-image file, a file over 10 MB, a double submit, a failed upload, another lot, inactive accounts, Security and the 10-waiting limit
- [ ] 3.3 Enforce the partial-payment switch on submission (Decision 4); verify tests for partial allowed, partial blocked and an advance payment when nothing is owed
- [ ] 3.4 Implement reference number normalisation and the exact and visual image fingerprints, rendering a PDF's first page for the visual one (Decision 8); tune the visual match threshold with fake sample receipts; verify tests for a duplicate reference with different spacing and case, the same reference in another HOA being accepted, the identical file re-uploaded, a cropped, resized and re-screenshotted copy being flagged after the original was deleted, and a different look-alike receipt not being blocked
- [ ] 3.5 Implement edit and cancel while waiting; verify tests for editing, cancelling, editing after review being refused and another lot's payment being "not found"

## 4. Review and records

- [ ] 4.1 Implement the admin review queue and approve/reject with the received amount, oldest-bill-first allocation and the version check (Decisions 3 and 5); verify tests for full, short, extra and accidental-short-with-partials-off payments, rejecting with and without a reason, two admins at once, a payment edited during review, members and guards refused, and another HOA's admin
- [ ] 4.2 Implement the required reference number on approval and photo deletion through the cleanup job (Decision 7); verify tests that the photo can't be opened after approval while the details stay, approval without a reference is refused, rejected photos are deleted after 30 days, and deletion retries when storage is down
- [ ] 4.3 Implement admin-recorded payments (cash and wrong-lot moves); verify tests for recording cash, linking to a reversed payment and a member refused
- [ ] 4.4 Implement reversals (Decision 6); verify tests for a bounced payment, a wrong-lot move, no reason, reversing twice, edit or delete of an approved payment refused, and a member refused
- [ ] 4.5 Implement refund requests and recorded refunds; verify tests for a member asking, an admin recording with a reference, a refund larger than credit, no reference and a member refused

## 5. Privacy, notifications and reports

- [ ] 5.1 Implement receipt access rules and short-lived signed links (Decisions 7 and 11); verify tests for a neighbour getting "not found", an expired or signed-out link, Security refused, new owners seeing only their own period, read-only audited support access and "former resident" after erasure
- [ ] 5.2 Implement payment emails with retry (Decision 12); verify tests that each event emails the lot's active members, no email contains a photo or reference number, and a failed send is retried without undoing the action
- [ ] 5.3 Implement the CSV report (Decision 14); verify tests that it holds only the admin's HOA, escapes formula-like values, has no photos, and members and guards are refused
- [ ] 5.4 Write every money action to the audit trail (Decision 13); verify tests that each listed event is recorded and entries can't be edited or deleted
- [ ] 5.5 Check logs for personal data; verify a test that payment logs contain no reference numbers, file names or email addresses

## 6. Integration check

- [ ] 6.1 Run an end-to-end check across two seeded HOAs: bills are created, a member pays by reference and by photo, the admin approves one short and rejects one, credit is refunded, a payment is reversed, and every attempt from HOA A and from another lot to reach the data fails; verify the full test suite and lint pass and report the real output

## Workflow follow-up

- After the proposal PR is approved, create one beads epic `add-manual-payment` and one bead per task above, with a dependency on the `add-auth` foundation beads.
- Build with `/openspec-apply-change add-manual-payment` in Implementation PRs reviewed by a teammate.
- After the code is merged, archive with `/openspec-archive-change add-manual-payment`.
