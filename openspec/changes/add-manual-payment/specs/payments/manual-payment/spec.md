# Spec Delta: payments/manual-payment

## Purpose

Lets members send proof of a payment they made outside hoa-hub, lets HOA Admins check and record it, and keeps an honest, private history of every payment, refund and correction. hoa-hub never moves money.

## ADDED Requirements

### Requirement: HOA payment details
The system SHALL show the HOA's payment details (for example GCash numbers, bank accounts and cash instructions), as entered by its HOA Admins, on the payment page to the HOA's active members.

#### Scenario: Member sees where to pay
- **WHEN** an active member of Greenfield Homes opens the payment page
- **THEN** they see Greenfield Homes' payment details and their lot's balance

#### Scenario: No payment details yet
- **WHEN** an active member opens the payment page and the admin hasn't entered payment details
- **THEN** they are told the HOA hasn't set up payments yet and can't submit a payment

#### Scenario: Other HOA's details
- **WHEN** a member of HOA A requests HOA B's payment page
- **THEN** the system responds as if it does not exist

### Requirement: Submit a payment
The system SHALL let any active member of a lot, owner or tenant, submit a payment for their own lot with an amount, the date paid, the method (GCash, bank transfer, cash or other), and either a receipt photo or a reference number. One of the photo or the reference number SHALL be required; either alone is enough. If the amount is more than the balance, the member SHALL choose "Keep as credit" (default) or "Refund me".

#### Scenario: Payment with a reference number
- **WHEN** a member of Lot 5 submits PHP 1,500.00 paid by GCash today with reference "GC-7781 2234"
- **THEN** the payment is saved as waiting for review
- **AND** it shows in Lot 5's history and in the admins' review queue

#### Scenario: Payment with a photo only
- **WHEN** a tenant of Lot 5 submits PHP 1,500.00 with a JPG receipt photo and no reference number
- **THEN** the payment is saved as waiting for review

#### Scenario: Neither photo nor reference
- **WHEN** a member submits a payment with no photo and no reference number
- **THEN** it is rejected with a message asking for one of them

#### Scenario: Bad amount
- **WHEN** a member submits 0, a negative amount, more than 2 decimals, text, or more than PHP 10,000,000.00
- **THEN** it is rejected with a clear message

#### Scenario: Bad date
- **WHEN** a member submits a payment date in the future or more than a year ago
- **THEN** it is rejected with a clear message

#### Scenario: Wrong file
- **WHEN** a member uploads a file that is not really a JPG, PNG or PDF (even if renamed), or is larger than 10 MB
- **THEN** it is rejected with a clear message and nothing is saved

#### Scenario: Double tap or retry
- **WHEN** a member taps Submit twice, or their phone retries after the network drops
- **THEN** only one payment is saved

#### Scenario: Upload fails halfway
- **WHEN** the photo upload fails before it completes
- **THEN** no payment is saved and the member is told to try again

#### Scenario: Overpaying
- **WHEN** a member of a lot owing PHP 1,500.00 submits PHP 2,000.00 and chooses "Refund me"
- **THEN** the payment is saved with the refund request so the admin sees it when reviewing

#### Scenario: Another lot
- **WHEN** a member of Lot 5 submits a payment with Lot 6's ID
- **THEN** it is refused as if Lot 6 does not exist and nothing is saved

#### Scenario: Not an active member
- **WHEN** a pending, removed or locked account, a Security user, or a Product Owner tries to submit a payment
- **THEN** it is refused

#### Scenario: Too many waiting
- **WHEN** a lot already has 10 payments waiting for review and a member submits another
- **THEN** it is refused with a message to wait for the admin to review the others

### Requirement: No reused reference numbers
The system SHALL refuse a payment whose reference number, ignoring spaces, dashes and letter case, matches another payment in the same HOA that is waiting for review or approved. The system SHALL keep an exact and a visual fingerprint of every receipt photo, even after the photo is deleted, and SHALL flag to the reviewing admin a new photo that is the identical file or visually matches an earlier photo in the same HOA.

#### Scenario: Same reference twice
- **WHEN** a member submits reference "gc 77812234" and "GC-7781 2234" was already approved in the same HOA
- **THEN** the payment is refused with a message that this reference was already used

#### Scenario: Same reference in another HOA
- **WHEN** a member of HOA A submits a reference number that exists only in HOA B
- **THEN** the payment is accepted, and nothing about HOA B is revealed

#### Scenario: Reused photo
- **WHEN** a member uploads a photo matching the fingerprint of a receipt approved earlier in the same HOA, even one already deleted
- **THEN** the payment is saved but the admin sees a "possible reused receipt" warning when reviewing it

#### Scenario: Re-screenshotted or cropped receipt
- **WHEN** a member uploads a screenshot of an earlier receipt from the same HOA that was cropped, resized or re-captured
- **THEN** the visual fingerprint matches and the admin sees a "possible reused receipt" warning with a link to the earlier payment

#### Scenario: Different receipts that look alike
- **WHEN** a member uploads a genuine new GCash receipt for a different amount and reference number than any earlier one
- **THEN** the payment is not blocked, and any look-alike warning only asks the admin to compare

### Requirement: Edit or cancel while waiting
The system SHALL let an active member of the lot edit or cancel a payment while it is waiting for review. Once it is approved or rejected, it SHALL NOT be edited or cancelled by a member.

#### Scenario: Fixing a typo
- **WHEN** a member changes a waiting payment's amount from PHP 15,000.00 to PHP 1,500.00
- **THEN** the payment shows PHP 1,500.00 and stays waiting for review

#### Scenario: Editing after review
- **WHEN** a member tries to edit or cancel a payment that was already approved or rejected
- **THEN** the action is refused

#### Scenario: Another lot's payment
- **WHEN** a member of Lot 5 tries to edit or cancel a payment of Lot 6
- **THEN** it is refused as if the payment does not exist

### Requirement: Admin review
The system SHALL let an HOA Admin approve a waiting payment with the amount actually received, or reject it with a reason. When the received amount differs from the submitted amount, the lot's members SHALL be notified of both. Only the first decision on a payment SHALL count.

#### Scenario: Approve in full
- **WHEN** an HOA Admin approves Lot 5's PHP 1,500.00 payment as received in full
- **THEN** the payment is approved, Lot 5's oldest unpaid bill is paid, and Lot 5's members get an email
- **AND** the approval is recorded in the audit trail

#### Scenario: Receipt shows a different amount
- **WHEN** a member submitted PHP 1,500.00 but the admin's GCash shows PHP 1,000.00, and the admin approves PHP 1,000.00
- **THEN** PHP 1,000.00 is applied, the rest of the bill stays owed, and the member is notified of the difference

#### Scenario: Accidental short payment with partials off
- **WHEN** partial payments are off and the admin approves PHP 1,000.00 received on a PHP 1,500.00 bill
- **THEN** the payment is recorded, the bill shows "partly paid" with PHP 500.00 still owed, and the member is told to pay the rest

#### Scenario: Extra money
- **WHEN** the admin approves PHP 2,000.00 received on a lot owing PHP 1,500.00 and the member chose "Keep as credit"
- **THEN** the bill is paid and the lot has PHP 500.00 credit

#### Scenario: Reject
- **WHEN** an HOA Admin rejects a payment with the reason "No matching GCash transfer found"
- **THEN** the payment is rejected, nothing is applied to bills, and the lot's members get an email with the reason

#### Scenario: Reject without reason
- **WHEN** an HOA Admin tries to reject a payment without a reason
- **THEN** the rejection is refused

#### Scenario: Two admins at once
- **WHEN** two HOA Admins approve and reject the same payment at the same moment
- **THEN** only the first decision is saved and the second admin is told it was already handled

#### Scenario: Member edited it during review
- **WHEN** an HOA Admin approves a payment that the member edited after the admin opened it
- **THEN** the approval is refused and the admin is asked to look at the updated payment

#### Scenario: Member tries to approve
- **WHEN** an HOA Member or Security user sends an approve or reject action
- **THEN** it is refused and the payment stays waiting

#### Scenario: Admin of another HOA
- **WHEN** an HOA Admin of HOA A sends an approve action for a payment in HOA B
- **THEN** it is refused as if the payment does not exist, and it stays waiting

#### Scenario: Email service down
- **WHEN** the approval email can't be sent
- **THEN** the approval is still saved and shown in the app, and the email is retried later

### Requirement: Admin records a payment
The system SHALL let an HOA Admin record a payment directly for a lot in their HOA, for example cash handed to the admin or a payment moved from the wrong lot. It SHALL be recorded as approved, with the admin as both submitter and reviewer, and appear in the audit trail.

#### Scenario: Cash paid at the office
- **WHEN** an HOA Admin records PHP 1,500.00 cash for Lot 8 with reference "CASH" and a note
- **THEN** the payment is approved and applied to Lot 8's oldest unpaid bill

#### Scenario: Member tries to record an approved payment
- **WHEN** an HOA Member tries to record a payment as already approved
- **THEN** it is refused

### Requirement: Receipt photos deleted after review
The system SHALL delete a payment's receipt photo once the payment is approved, keeping the amount, date paid, method, reference number, submitter, reviewer and the image fingerprints. The system SHALL NOT read the reference number from the photo; if an approved payment has no reference number, the admin SHALL type one in (or "CASH" with a note) when approving. Photos of rejected or cancelled payments SHALL be deleted 30 days after the decision.

#### Scenario: Photo deleted on approval
- **WHEN** an HOA Admin approves a payment that has a receipt photo
- **THEN** the photo can no longer be opened by anyone
- **AND** the payment still shows its amount, date, method, reference number, submitter and reviewer

#### Scenario: Approving without a reference
- **WHEN** an HOA Admin approves a photo-only payment without entering a reference number
- **THEN** the approval is refused until a reference number (or "CASH" with a note) is entered

#### Scenario: Rejected photo
- **WHEN** 30 days have passed since a payment was rejected
- **THEN** its photo is deleted

#### Scenario: Storage down during deletion
- **WHEN** the file storage is unavailable when a photo is due for deletion
- **THEN** the approval still stands and the deletion is retried until it succeeds

### Requirement: Receipt and payment privacy
The system SHALL show a lot's payments and receipt photos only to that lot's active members and the HOA's admins, plus Product Owners through the audited support view. Receipt photos SHALL only be served through short-lived links after these checks, and SHALL NOT appear in emails, logs or page addresses that work without signing in. A member SHALL only see payments made while they were a member of the lot.

#### Scenario: Neighbour tries to open a receipt
- **WHEN** a member of Lot 6 opens the link to a receipt of Lot 5
- **THEN** it is refused as if the receipt does not exist

#### Scenario: Old link shared
- **WHEN** someone opens a receipt link after it expired, or without being signed in
- **THEN** the photo is not shown

#### Scenario: Security tries to see payments
- **WHEN** a Security user requests any payment or receipt
- **THEN** it is refused

#### Scenario: New owner and old payments
- **WHEN** a new owner of Lot 9 opens Lot 9's payment history
- **THEN** they see only payments made since they joined, plus the lot's bills and balance

#### Scenario: Support access
- **WHEN** a Product Owner views an HOA's payments through the support view
- **THEN** they can read but not change them, and the access is recorded in the audit trail

#### Scenario: Erased member
- **WHEN** a member who made payments is erased under `auth/membership`
- **THEN** their payments stay and show as made by "former resident"

### Requirement: Reversals
The system SHALL NOT let anyone edit or delete an approved payment or a recorded refund. An HOA Admin SHALL be able to reverse one with a required reason; the amount goes back to owed (or the credit comes back for a refund), the lot's members are notified, and both entries stay in the history and audit trail.

#### Scenario: Payment bounced
- **WHEN** an HOA Admin reverses Lot 4's approved PHP 1,500.00 payment with the reason "Bank transfer was returned"
- **THEN** the bill it paid is unpaid again, Lot 4's members get an email, and the history shows the payment and its reversal

#### Scenario: Wrong lot
- **WHEN** an HOA Admin reverses a payment approved on Lot 4 that belonged to Lot 14, then records it for Lot 14
- **THEN** Lot 4's balance goes back up, Lot 14's goes down, and the new payment is linked to the reversed one

#### Scenario: Reverse without reason
- **WHEN** an HOA Admin tries to reverse a payment without a reason
- **THEN** the reversal is refused

#### Scenario: Reverse twice
- **WHEN** an HOA Admin reverses a payment that was already reversed
- **THEN** the second reversal is refused

#### Scenario: Edit or delete an approved payment
- **WHEN** anyone, including an HOA Admin, tries to edit or delete an approved payment
- **THEN** it is refused

#### Scenario: Member tries to reverse
- **WHEN** an HOA Member sends a reverse action
- **THEN** it is refused

### Requirement: Refunds
The system SHALL let a member ask for a refund of their lot's credit at any time, and let an HOA Admin record a refund they sent outside the app with the amount, method and reference number. A refund SHALL NOT be larger than the lot's credit. The lot's members SHALL be notified when a refund is recorded.

#### Scenario: Member asks for credit back
- **WHEN** a member of a lot with PHP 500.00 credit asks for a refund
- **THEN** the request shows in the admins' queue

#### Scenario: Admin records a GCash refund
- **WHEN** an HOA Admin sends PHP 500.00 back by GCash and records it with the GCash reference
- **THEN** the lot's credit drops by PHP 500.00, the refund shows in the lot's history, and the members get an email

#### Scenario: Refund larger than credit
- **WHEN** an HOA Admin records a PHP 800.00 refund for a lot with PHP 500.00 credit
- **THEN** it is refused

#### Scenario: Refund without reference
- **WHEN** an HOA Admin records a refund without a reference number
- **THEN** it is refused

#### Scenario: Member records a refund
- **WHEN** an HOA Member tries to record a refund
- **THEN** it is refused

### Requirement: Payment reports
The system SHALL let an HOA Admin download a CSV of their HOA's payments and lot balances. The file SHALL NOT contain receipt photos or other HOAs' data, and values SHALL be escaped so they can't run as spreadsheet formulas.

#### Scenario: Admin downloads the report
- **WHEN** an HOA Admin of Greenfield Homes downloads the payments report
- **THEN** it lists Greenfield Homes' payments and each lot's balance only

#### Scenario: Formula in a reference number
- **WHEN** a payment's reference number starts with "="
- **THEN** the CSV shows it as text, not a formula

#### Scenario: Member tries to download
- **WHEN** an HOA Member or Security user requests the report
- **THEN** it is refused

### Requirement: Payment audit trail
The system SHALL record in the HOA's audit trail every change to dues settings and custom lot amounts, every one-off charge, approval, rejection, amount adjustment, admin-recorded payment, reversal and refund, with who did it, when, and the reason where one is required.

#### Scenario: Approval recorded
- **WHEN** an HOA Admin approves a payment
- **THEN** the audit trail shows the admin, the lot, the submitted and received amounts and the time

#### Scenario: Audit entries can't be changed
- **WHEN** anyone tries to edit or delete a payment audit entry
- **THEN** it is refused
