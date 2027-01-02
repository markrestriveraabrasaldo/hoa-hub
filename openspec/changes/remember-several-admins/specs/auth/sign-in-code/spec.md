# Spec Delta: auth/sign-in-code

## MODIFIED Requirements

### Requirement: A remembered browser
The app SHALL offer not to ask again in this browser for 30 days. It SHALL remember every admin who ticked it in the same browser, each for their own 30 days. A password reset, a new phone and turning the code off SHALL end that for the person everywhere.

#### Scenario: The next sign-in in the same browser
- **WHEN** an admin who ticked it signs in again within 30 days
- **THEN** they are not asked for a code

#### Scenario: Another browser
- **WHEN** the same admin signs in in another browser
- **THEN** they are asked for a code

#### Scenario: Two admins use one browser
- **WHEN** one admin ticked it, and then another admin types their own code and ticks it in the same browser
- **THEN** neither is asked again there, each until their own 30 days end
- **AND** the cookie that the browser had before opens nothing any more

#### Scenario: The other admin does not tick it
- **WHEN** another admin types a wrong code, or a right one without ticking it
- **THEN** the first admin stays remembered, and the other one is asked the next time

#### Scenario: After a password reset
- **WHEN** the admin resets their password
- **THEN** every browser asks that admin for a code again
