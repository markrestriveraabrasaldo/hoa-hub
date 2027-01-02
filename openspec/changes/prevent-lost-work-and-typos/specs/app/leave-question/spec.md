# Spec Delta: app/leave-question

## Purpose

Keeps people from losing what they typed by leaving a form by accident.

## ADDED Requirements

### Requirement: Ask before leaving
The forms for a payment and for an announcement SHALL ask before someone leaves them with a change that is not sent. They SHALL NOT ask when nothing was changed, or after sending.

#### Scenario: Something typed
- **WHEN** someone typed, chose a file or a day, or turned a switch, and goes to another page
- **THEN** the form asks first, with Stay here and Leave

#### Scenario: Stay
- **WHEN** they press Stay here, or Escape
- **THEN** the form is as it was

#### Scenario: Leave
- **WHEN** they press Leave
- **THEN** they go to the page that they chose, and nothing is kept

#### Scenario: Nothing typed
- **WHEN** nothing is different from when the form opened
- **THEN** they leave at once

#### Scenario: Closing the tab
- **WHEN** they close or reload the tab with a change that is not sent
- **THEN** the app lets the browser ask, where the browser does that
