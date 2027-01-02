# Spec Delta: announcements/preview

## Purpose

Lets an HOA Admin see a post as residents will, before it goes out.

## ADDED Requirements

### Requirement: See it first
The form of a new post SHALL show the post as residents will see it, on the list and when opened, without sending anything.

#### Scenario: With a photo
- **WHEN** an admin wrote a post with a photo and presses "See it first"
- **THEN** it shows as on the list of residents, with its photo, and as it looks when opened

#### Scenario: Closing it
- **WHEN** the admin closes the preview
- **THEN** the form is as it was, and nothing was posted

#### Scenario: Nothing written yet
- **WHEN** the title or the text is empty
- **THEN** the form asks for them, and no preview opens
