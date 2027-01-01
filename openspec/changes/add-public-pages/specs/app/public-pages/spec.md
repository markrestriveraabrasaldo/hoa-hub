# Spec Delta

## Purpose

What someone sees of the app before they have an account, and where they read how their details are kept.

## ADDED Requirements

### Requirement: The home page

The system SHALL show a home page at `/` to someone who is not signed in, once a Product Owner has put the pages live. The page SHALL say what the app is and who it is for, how dues, visitors and the map work, what HOA officers get, how to join and why the app asks for details, and SHALL have a way to sign in and links to the privacy policy and the terms. A signed-in person SHALL go to their own first page instead.

#### Scenario: A visitor to the site

- **WHEN** someone who is not signed in opens `/` and the pages are live
- **THEN** they see the home page with the app's name, and Sign in takes them to the sign-in form

#### Scenario: Going to a part

- **WHEN** they open the menu and pick a part
- **THEN** the page goes to that part and the menu closes

#### Scenario: Signed in

- **WHEN** a signed-in person opens `/`
- **THEN** they go to the first page of their role, as before

#### Scenario: Not live yet

- **WHEN** someone who is not signed in opens `/` and no version is live
- **THEN** they get the sign-in form

#### Scenario: The pages do not load

- **WHEN** the backend does not answer for the pages
- **THEN** they get the sign-in form

#### Scenario: An installed app

- **WHEN** the app is installed on a phone and nobody is signed in
- **THEN** it opens at the sign-in form

### Requirement: A home page for every device

The system SHALL show each part of the home page without motion to people who ask their device for less motion, SHALL show the flight through the 3D village as a film when the device draws 3D too slowly, and SHALL show a flat drawing in place of the village when the device cannot draw it.

#### Scenario: Less motion

- **WHEN** the device asks for less motion
- **THEN** the page shows each of its parts as a plain page, and nothing moves on scroll

#### Scenario: A device that draws 3D slowly

- **WHEN** the device can draw the 3D village, but not fast enough to scroll through it smoothly
- **THEN** it shows the same flight as a film of pictures, without the drag to look around, and the texts beside it stay

#### Scenario: No 3D

- **WHEN** the 3D village cannot be loaded or drawn
- **THEN** a flat drawing of the lots and the way to one of them is in its place, and the texts beside it stay

### Requirement: The privacy policy and the terms

The system SHALL show the privacy policy at `/privacy` and the terms at `/terms` to everyone, signed in or not, with the date from which they count, and with the details of who runs the app filled in.

#### Scenario: Reading the policy

- **WHEN** anyone opens `/privacy`
- **THEN** they see its parts, the date it starts on, and the support email and data protection officer the owner filled in

#### Scenario: Not live yet

- **WHEN** no version is live
- **THEN** the page says that it is not ready yet, and offers the way to sign in

#### Scenario: It does not load

- **WHEN** the backend does not answer
- **THEN** the page says so, with a button to try again

### Requirement: Links from the app

The system SHALL link to the privacy policy and the terms under the sign-in form, on the join form, on the Account page and on the page of a visitor's pass, and SHALL leave the links out while the pages are not live or did not load.

#### Scenario: Before signing in

- **WHEN** someone opens the sign-in form and the pages are live
- **THEN** links to the privacy policy and the terms are under the form

#### Scenario: Not live

- **WHEN** no version is live, or the pages did not load
- **THEN** the links are not shown, and the rest of the screen works
