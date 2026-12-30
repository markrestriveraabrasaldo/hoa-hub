# Spec Delta: app/errors

## ADDED Requirements

### Requirement: Saying it once
When nothing on a page could load, the page SHALL say so once, with one way to try all of it again. When only a part could not load, the message SHALL be in the place of that part.

#### Scenario: Two lists fail
- **WHEN** both lists of the Members page could not load
- **THEN** there is one message and one "Try again", and pressing it loads both lists

#### Scenario: One list fails
- **WHEN** the residents load and the removed people don't
- **THEN** the residents show, and the message is where the removed people would be

#### Scenario: Trying again
- **WHEN** someone presses "Try again"
- **THEN** the message stays and the button says that it is trying, until there is an answer

### Requirement: Screens for what went wrong
No connection, a server that is starting, an address that is not there and a page that broke SHALL each have their own screen, with a stamp, a title and what happens next. The tabs or the menu SHALL stay, where a page has them.

#### Scenario: The server is starting
- **WHEN** a page gets no proper answer because the server is starting
- **THEN** the page says so, asks again by itself, and opens once there is an answer

#### Scenario: A page breaks
- **WHEN** a page of a member breaks while it draws
- **THEN** the app says that the problem is on its side, and the tabs still lead to the other pages

#### Scenario: Wrong address
- **WHEN** someone opens an address that is not there
- **THEN** the app says "Page not found" and leads to the first page

#### Scenario: Waiting would not help
- **WHEN** a request is refused by something other than the backend, such as for a file that is too large
- **THEN** the app does not say to wait a minute
