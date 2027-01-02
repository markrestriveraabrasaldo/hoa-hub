# Spec Delta: notifications/home-screen

## Purpose

Helps people put the app on the Home Screen of their phone, and asks about notifications on a page of its own.

## ADDED Requirements

### Requirement: One question after sign-in
The app SHALL ask at most one thing in a visit, on a page that takes the place of the first page, and only someone in an HOA that has Phone notifications on. Each page SHALL have "Not now", which opens the first page.

#### Scenario: Notifications
- **WHEN** a member opens the app on a phone that can show notifications and has not been asked
- **THEN** a page offers Turn on notifications, with a line for each kind of news they can get, and the phone asks its own question only after the press

#### Scenario: What fits the person
- **WHEN** a guard gets that page
- **THEN** it names announcements only

#### Scenario: Never two in one visit
- **WHEN** a person on Android answered the question about notifications
- **THEN** the question about the Home Screen comes at a later visit

#### Scenario: Another page
- **WHEN** someone opens the app at a page that is not their first one, such as from a notification
- **THEN** nothing is asked there

#### Scenario: Feature is off
- **WHEN** the HOA does not have Phone notifications on
- **THEN** nothing is asked

#### Scenario: Nothing to tell
- **WHEN** every feature with news for the person is off, such as announcements for a guard
- **THEN** nothing is asked

#### Scenario: Server does not say
- **WHEN** the server cannot say what the person can get
- **THEN** the first page opens

### Requirement: The Home Screen of an iPhone
In a browser on an iPhone or iPad that shows notifications only for an app on the Home Screen, the app SHALL say that there are none without it, and SHALL show where to press in that browser.

#### Scenario: Why
- **WHEN** a member signs in with Safari on an iPhone
- **THEN** a page warns that there are no notifications without the Home Screen, and has no button to turn them on, because it cannot work there

#### Scenario: Where to press
- **WHEN** they press Show me how
- **THEN** three steps name the buttons of their browser, and an arrow points to the first

#### Scenario: Not now
- **WHEN** they press Not now
- **THEN** the page does not come back on that device for 7 days, and the Account page has the warning and the steps

#### Scenario: Cannot do it
- **WHEN** the iPhone is older than iOS 16.4, or the browser is one whose buttons are not known
- **THEN** nothing is asked and nothing is said about notifications

#### Scenario: On the Home Screen already
- **WHEN** the app was opened from the Home Screen
- **THEN** the page about the Home Screen does not show, and the one about notifications does

### Requirement: The Home Screen of Android
When the phone offers to add the app, the app SHALL have a button for it, and SHALL NOT say that notifications need it.

#### Scenario: One press
- **WHEN** a member presses Add to Home Screen and agrees to the question of the phone
- **THEN** the phone adds the app, and the app says where it is

#### Scenario: Not now
- **WHEN** they press Not now, or say no to the question of the phone
- **THEN** the page does not come back on that device for 7 days

#### Scenario: Offer comes late
- **WHEN** the phone makes its offer while someone uses a page
- **THEN** that page stays
