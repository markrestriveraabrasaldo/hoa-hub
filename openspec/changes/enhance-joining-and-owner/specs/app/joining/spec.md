# Spec Delta: app/joining

## Purpose

How people get into the app.

## ADDED Requirements

### Requirement: Joining in three steps
The join page SHALL ask for the home first, then the person, then how they sign in. Nothing SHALL be sent before the last step.

#### Scenario: Asking to join
- **WHEN** someone picks a lot, says owner or tenant, fills in the rest and presses "Ask to join"
- **THEN** the request goes out with everything they filled in, and the page says to check their email

#### Scenario: Something left out of the first step
- **WHEN** someone goes on without a lot, or without owner or tenant
- **THEN** the page stays on that step and says what to pick

#### Scenario: A problem in an earlier step
- **WHEN** the backend refuses the phone number
- **THEN** the page goes back to that step, and keeps what was typed

#### Scenario: With Google
- **WHEN** someone presses "Continue with Google" in the last step
- **THEN** the lot they picked goes along

### Requirement: An invite says what for
The invite page SHALL say what the person is invited to do, where, and for which email address.

#### Scenario: A guard
- **WHEN** a guard opens their invite
- **THEN** it says "Work as a guard at" with the name of the HOA, and the email it is for
