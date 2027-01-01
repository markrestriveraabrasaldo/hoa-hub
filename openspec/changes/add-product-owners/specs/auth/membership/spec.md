# Spec Delta: auth/membership

## MODIFIED Requirements

### Requirement: Product Owners set up HOAs
Only a Product Owner SHALL create an HOA and invite its first HOA Admin. A Product Owner account SHALL come only from the server's own setup or from the invite of another Product Owner (`auth/product-owners`), and never from signing up.

#### Scenario: Product Owner creates an HOA
- **WHEN** a Product Owner creates "Greenfield Homes" and invites an admin by email
- **THEN** the HOA exists with its own join link and the invite email is sent

#### Scenario: No village yet
- **WHEN** a Product Owner opens the page to create an HOA and every village and phase belongs to one, or there are none
- **THEN** the page says that a village has to be created first and links to where that is done

#### Scenario: List of HOAs
- **WHEN** a Product Owner opens the list of HOAs
- **THEN** they are in the order of their names, with "HOA 2" before "HOA 10"

#### Scenario: Non-Product Owner tries to create an HOA
- **WHEN** an HOA Admin or member tries to create an HOA
- **THEN** the action is refused

#### Scenario: Sign-up cannot grant Product Owner
- **WHEN** someone signs up or accepts an invite with extra fields asking for the Product Owner or HOA Admin role
- **THEN** the extra fields are ignored and the account gets only the role the invite or join link allows
