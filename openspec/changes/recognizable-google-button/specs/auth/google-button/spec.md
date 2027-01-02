# Spec Delta: auth/google-button

## Purpose

Lets people recognize the button that signs in with Google.

## ADDED Requirements

### Requirement: Google's logo on its button
The buttons that lead to Google's sign-in page SHALL have Google's logo, unchanged and part of the app itself.

#### Scenario: Signing in or joining
- **WHEN** someone opens the sign-in page, or the last step of the form to join
- **THEN** the Google button has the logo before its words

#### Scenario: Waiting
- **WHEN** someone presses it
- **THEN** it says "Opening Google", and a second press does nothing

#### Scenario: Google is unavailable
- **WHEN** Google can't be reached
- **THEN** the button is as it was, and the page says to use the password
