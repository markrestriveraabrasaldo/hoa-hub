# Spec Delta: payments/billing

## Purpose

Decides what each lot owes: the HOA's dues amount, custom amounts for specific lots, monthly bills, one-off charges, credit, overdue status and the partial-payment setting.

## ADDED Requirements

### Requirement: HOA dues settings
The system SHALL let an HOA Admin set their HOA's monthly dues amount, currency (PHP by default), payment details and partial-payment switch. Only HOA Admins of that HOA SHALL change these settings, and every change SHALL be recorded in the audit trail.

#### Scenario: Admin sets the monthly amount
- **WHEN** an HOA Admin of Greenfield Homes sets the monthly dues to PHP 1,500.00
- **THEN** bills created from the next 1st of the month use PHP 1,500.00
- **AND** the change is recorded in the audit trail with the admin and the old and new amounts

#### Scenario: Change does not touch existing bills
- **WHEN** an HOA Admin changes the monthly amount from PHP 1,500.00 to PHP 1,800.00 on the 10th
- **THEN** bills already created keep PHP 1,500.00

#### Scenario: Invalid amount
- **WHEN** an HOA Admin enters 0, a negative number, more than 2 decimals, text, or more than PHP 10,000,000.00
- **THEN** the amount is rejected with a clear message and the setting is unchanged

#### Scenario: Member tries to change settings
- **WHEN** an HOA Member or Security user tries to change the dues amount, payment details or partial-payment switch
- **THEN** the action is refused and nothing changes

#### Scenario: Admin of another HOA
- **WHEN** an HOA Admin of HOA A sends a change to HOA B's dues settings
- **THEN** the system responds as if HOA B's settings do not exist and nothing changes

### Requirement: Custom amount for a specific lot
The system SHALL let an HOA Admin set a custom monthly amount for any specific lot in their HOA, starting from a chosen month. That lot's monthly bills SHALL use the custom amount instead of the HOA's amount until the custom amount is removed.

#### Scenario: Corner lot pays more
- **WHEN** an HOA Admin sets Lot 12's monthly amount to PHP 2,000.00 from January
- **THEN** Lot 12's January bill and later bills are PHP 2,000.00
- **AND** every other lot still gets the HOA's monthly amount

#### Scenario: Custom amount removed
- **WHEN** an HOA Admin removes Lot 12's custom amount
- **THEN** Lot 12's next bill uses the HOA's monthly amount again

#### Scenario: Lot from another HOA
- **WHEN** an HOA Admin of HOA A sets a custom amount using the ID of a lot in HOA B
- **THEN** the system responds as if the lot does not exist and nothing changes

#### Scenario: Member tries to set their own amount
- **WHEN** an HOA Member tries to set a custom amount for their own lot
- **THEN** the action is refused

### Requirement: Monthly bills
The system SHALL create one monthly dues bill for every lot of an HOA on the 1st of each month in the HOA's time zone, due on the 15th. The system SHALL NOT create a second monthly bill for the same lot and month.

#### Scenario: Bills created on the 1st
- **WHEN** it becomes the 1st of March in Greenfield Homes' time zone
- **THEN** every lot in Greenfield Homes gets a March dues bill due on 15 March
- **AND** each lot's members can see it

#### Scenario: Bill run runs twice
- **WHEN** the monthly bill run is started a second time for March, or retried after failing halfway
- **THEN** lots that already have a March bill don't get another one
- **AND** lots that were missed get theirs

#### Scenario: Vacant lot
- **WHEN** the monthly bills are created and Lot 30 has no members
- **THEN** Lot 30 still gets its bill and its balance waits for whoever joins

#### Scenario: No dues amount set
- **WHEN** it becomes the 1st of the month and the HOA has no monthly amount set
- **THEN** no bills are created for that HOA and its admins are reminded to set it

### Requirement: One-off charges
The system SHALL let an HOA Admin add a one-off charge with a description, amount and due date to one lot or to all lots of their HOA.

#### Scenario: Special assessment for all lots
- **WHEN** an HOA Admin adds "Road repair" for PHP 3,000.00 due 30 April to all lots
- **THEN** every lot gets that charge and it shows in each lot's bills

#### Scenario: Penalty for one lot
- **WHEN** an HOA Admin adds a PHP 200.00 "Late payment penalty" to Lot 7
- **THEN** only Lot 7 gets that charge
- **AND** it is recorded in the audit trail

#### Scenario: Missing description or bad amount
- **WHEN** an HOA Admin adds a one-off charge with no description, a description over 200 characters, or an invalid amount
- **THEN** the charge is rejected with a clear message

#### Scenario: Member tries to add a charge
- **WHEN** an HOA Member tries to add or remove a charge
- **THEN** the action is refused

### Requirement: Lot balance and credit
The system SHALL show each lot's balance (unpaid charges) and credit (approved money not yet used, minus refunds), worked out from the lot's charges, payments, refunds and reversals. Balance and credit SHALL NOT be editable directly. When a new charge is created and the lot has credit, the credit SHALL be used for it first.

#### Scenario: Paying in advance
- **WHEN** Lot 5 has PHP 3,000.00 credit and its PHP 1,500.00 March bill is created
- **THEN** the March bill is shown as paid from credit
- **AND** Lot 5's credit becomes PHP 1,500.00

#### Scenario: Balance follows the lot
- **WHEN** the members of Lot 9 are removed while it owes PHP 4,500.00, and a new owner is approved for Lot 9
- **THEN** the new owner sees Lot 9's balance of PHP 4,500.00 and its unpaid bills

#### Scenario: Member sees only their own lot
- **WHEN** a member of Lot 5 requests the bills or balance of Lot 6
- **THEN** the system responds as if Lot 6's bills do not exist

#### Scenario: Security tries to see balances
- **WHEN** a Security user requests any lot's bills or balance
- **THEN** the request is refused

#### Scenario: Pending member
- **WHEN** a member whose membership is still pending opens the bills page
- **THEN** they see no bills or balance

### Requirement: Overdue bills
The system SHALL mark a bill overdue the day after its due date if it is not fully paid, and send a reminder email to the lot's active members that day, then every 7 days while it stays unpaid, at most 3 reminders. The system SHALL NOT add late fees automatically.

#### Scenario: Bill becomes overdue
- **WHEN** Lot 3's March bill is still unpaid on 16 March in the HOA's time zone
- **THEN** the bill shows "overdue" and Lot 3's members get a reminder email
- **AND** no penalty charge is added

#### Scenario: Paid before the reminder
- **WHEN** Lot 3's March bill is fully paid on 15 March
- **THEN** it is not marked overdue and no reminder is sent

#### Scenario: Reminder limit
- **WHEN** Lot 3's March bill stays unpaid for two months
- **THEN** its members got no more than 3 reminders about it

#### Scenario: Email service down for reminders
- **WHEN** the reminder email can't be sent
- **THEN** the bill is still marked overdue and the reminder is retried later

### Requirement: Partial-payment switch
The system SHALL give each HOA an "Allow partial payments" switch, on by default. When it is off, a member SHALL NOT be able to submit a payment below their lot's current balance, unless the balance is zero.

#### Scenario: Partial payment allowed
- **WHEN** partial payments are on and a member of a lot owing PHP 3,000.00 submits PHP 1,000.00
- **THEN** the payment is accepted for review

#### Scenario: Partial payment blocked
- **WHEN** partial payments are off and a member of a lot owing PHP 3,000.00 submits PHP 1,000.00
- **THEN** the submission is refused with a message saying the full PHP 3,000.00 is required

#### Scenario: Advance payment with nothing owed
- **WHEN** partial payments are off and a member of a lot owing PHP 0.00 submits PHP 1,500.00
- **THEN** the payment is accepted for review as advance credit
