# Spec Delta: files/larger-photos

## Purpose

Lets people look closely at a photo in the app.

## ADDED Requirements

### Requirement: Photos open larger
The photo of an opened announcement, of a place on the map, and of a member's own receipt SHALL open over the whole screen. A press there SHALL zoom in on the place that was pressed, and another press SHALL zoom out.

#### Scenario: Open and close
- **WHEN** someone presses the photo of an announcement or of a place, and then Close
- **THEN** the whole photo shows over the screen, and then the page is as it was

#### Scenario: Zoom
- **WHEN** someone presses the large photo
- **THEN** it zooms in on that place, and stays where they scroll it

#### Scenario: The link ended
- **WHEN** the large photo does not load because its link ended
- **THEN** a new link is asked for, and only once

### Requirement: A member sees their own receipt
The page of a payment SHALL show its receipt to the members who may download it, for as long as there is one.

#### Scenario: A photo
- **WHEN** a member opens a payment that they sent with a photo
- **THEN** the page shows the photo, and the download is under it

#### Scenario: A PDF
- **WHEN** the receipt is a PDF
- **THEN** there is only the download

#### Scenario: No receipt any more
- **WHEN** the payment was approved, and the receipt deleted
- **THEN** the page shows none
