# Spec Delta: app/account

## Purpose

What the app knows about the person who is signed in.

## ADDED Requirements

### Requirement: The account as a card
The account page SHALL show the person's name, home or role, and email on a card.

#### Scenario: A resident
- **WHEN** a resident opens their account
- **THEN** the card has their lot and whether they are the owner or a tenant

#### Scenario: A guard
- **WHEN** a guard opens their account
- **THEN** the card has the gates where they work
