# Spec Delta: files/photo-preview

## ADDED Requirements

### Requirement: Large receipts are made smaller
The form for a payment SHALL make a photo of more than 1 MB smaller on the person's device before it is sent. It SHALL keep all of the receipt, and SHALL show the new size and the one from before.

#### Scenario: A photo from a phone
- **WHEN** a member picks a photo of 12 MB
- **THEN** the form says that it was made smaller, and the smaller one is sent

#### Scenario: A long screenshot
- **WHEN** a member picks a large screenshot that is long and narrow
- **THEN** it keeps its width

#### Scenario: A small photo or a PDF
- **WHEN** a member picks a photo of up to 1 MB, or a PDF
- **THEN** it is sent exactly as it was

#### Scenario: It can't be opened
- **WHEN** the browser can't open the photo
- **THEN** it is sent as it was, and the server decides

#### Scenario: Removed in the meantime
- **WHEN** a member removes the photo while it is being made smaller
- **THEN** it does not come back
