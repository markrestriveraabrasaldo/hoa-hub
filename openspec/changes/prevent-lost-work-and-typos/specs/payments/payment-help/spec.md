# Spec Delta: payments/payment-help

## Purpose

Helps members pay the right account, and HOA Admins compare a receipt with what was typed.

## ADDED Requirements

### Requirement: Receipt larger
An HOA Admin SHALL be able to see the photo of a receipt over the whole screen, together with the amount, the date paid and the reference that the member typed.

#### Scenario: Receipt larger
- **WHEN** an HOA Admin presses the photo of a receipt
- **THEN** it shows over the whole screen over what the member typed, and pressing it zooms in and out

#### Scenario: Receipt link that ended
- **WHEN** the browser needs the photo again after its link ended
- **THEN** the app asks for a new link, and only once

#### Scenario: PDF
- **WHEN** the receipt is a PDF
- **THEN** it can be downloaded, and not enlarged

### Requirement: Copy where to pay
Each account or mobile number in the HOA's payment details SHALL have a button that copies it without spaces and dashes.

#### Scenario: Copy a number
- **WHEN** a member presses Copy beside a number
- **THEN** only that number is copied, and the button and a screen reader say so

#### Scenario: No number
- **WHEN** a line has no such number, as with cash at the office
- **THEN** it shows as the HOA wrote it, without a button

#### Scenario: Cannot copy
- **WHEN** the browser refuses
- **THEN** the page says that it could not be copied, and the number stays readable
