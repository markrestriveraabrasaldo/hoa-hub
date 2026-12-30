# Spec Delta: app/errors

## Purpose

What a person sees when something goes wrong, the same way in the whole app.

## ADDED Requirements

### Requirement: Going to what is wrong
When something that was sent is refused, the app SHALL bring what is wrong into view. The keyboard SHALL go to the first wrong field, if there is one.

#### Scenario: Field above the button
- **WHEN** a member creates a pass without a visitor's name, at the end of a form longer than the screen
- **THEN** the field for the name is in view with its message, and has the keyboard

#### Scenario: No field is wrong
- **WHEN** saving fails for another reason
- **THEN** the message is in view, and the keyboard stays where it was

### Requirement: No connection
Without a connection the app SHALL say so, on a page that can't load and after a button that can't send. It SHALL NOT send anything later by itself.

#### Scenario: Page without a connection
- **WHEN** a member opens their passes without a connection
- **THEN** the page says that there is no connection, and shows the passes once there is one

#### Scenario: Button without a connection
- **WHEN** a guard checks in a visitor without a connection
- **THEN** the app says so at once, and the visitor is not checked in when the connection returns

### Requirement: Trying again only where it helps
The app SHALL offer "Try again" only when the answer can change.

#### Scenario: Not there
- **WHEN** an HOA Admin opens a payment that does not exist, or that belongs to another HOA
- **THEN** the app says that it isn't here and may have been removed, the same for both, without "Try again"
