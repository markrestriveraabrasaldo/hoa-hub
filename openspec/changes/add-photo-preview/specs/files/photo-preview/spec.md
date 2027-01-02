# Spec Delta: files/photo-preview

## Purpose

Lets people see a picture, and choose the part of it that is sent, before it leaves their device.

## ADDED Requirements

### Requirement: See what was chosen
A form that sends a picture later SHALL show it as soon as it is chosen, with its name and size, and SHALL say that it is not sent yet.

#### Scenario: Chosen
- **WHEN** a member chooses a screenshot as their receipt, or an HOA Admin a photo for an announcement
- **THEN** the form shows the whole picture, its name, its size and "not sent yet"

#### Scenario: Larger
- **WHEN** they press the picture
- **THEN** it shows over the whole screen until they close it, and the form is as it was

#### Scenario: Change and remove
- **WHEN** they choose another file, or press Remove
- **THEN** the other file takes its place, or the empty box is back

#### Scenario: PDF
- **WHEN** a member chooses a PDF
- **THEN** it shows as a paper with its name and size, and cannot be enlarged

#### Scenario: Cannot be shown
- **WHEN** the browser cannot open the picture
- **THEN** the form says so and keeps the file

#### Scenario: Refused
- **WHEN** the file is too large, or the server refuses it
- **THEN** the form says what is wrong under the picture

### Requirement: Crop a photo
An HOA Admin SHALL be able to choose the part of a photo for an announcement or for a place on the map before it is sent. The part that is cut off SHALL NOT leave their device. A receipt SHALL NOT have this.

#### Scenario: Whole
- **WHEN** they keep Whole
- **THEN** the photo is sent as it is

#### Scenario: Wide
- **WHEN** they pick Wide or Square and press Use this photo
- **THEN** only the part in the frame is sent, and cropping again starts from the full photo

#### Scenario: Move and zoom
- **WHEN** they drag, pinch, use the slider or press the arrow keys
- **THEN** the photo moves or grows in the frame, and never leaves an empty edge

#### Scenario: Place on the map
- **WHEN** they choose a photo for a place on the map
- **THEN** the crop page opens first, and the photo is sent when they press Use this photo

#### Scenario: Cancel
- **WHEN** they press Cancel
- **THEN** nothing changes, and nothing is sent

#### Scenario: Receipt
- **WHEN** a member chooses a screenshot as their receipt
- **THEN** there is no Crop

#### Scenario: Cannot be cropped
- **WHEN** the device cannot cut the photo
- **THEN** the page says so, and Whole still works
