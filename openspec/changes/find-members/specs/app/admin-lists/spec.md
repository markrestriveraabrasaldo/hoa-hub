# Spec Delta: app/admin-lists

## ADDED Requirements

### Requirement: Find a person
An HOA Admin SHALL be able to search the lists of residents and of removed people by name or lot. A person SHALL match when their name and lot together hold every word, in any order and whether or not in capitals.

#### Scenario: A part of a name
- **WHEN** an admin types "rey"
- **THEN** the list shows Ana Reyes, also when that name was on a later page

#### Scenario: A name and a lot
- **WHEN** an admin types "ana 2"
- **THEN** the list shows Ana Reyes of Lot 2, and not Ana Santos of Lot 14

#### Scenario: Nobody matches
- **WHEN** nobody in the list matches
- **THEN** the page says so with the words that were typed

#### Scenario: Erased details
- **WHEN** an admin types the old name of a person whose details were erased
- **THEN** that person is not found

#### Scenario: Another HOA
- **WHEN** a person with that name belongs to another HOA
- **THEN** they are not found

#### Scenario: Not an admin
- **WHEN** a member or a guard asks the backend for this search
- **THEN** it refuses
