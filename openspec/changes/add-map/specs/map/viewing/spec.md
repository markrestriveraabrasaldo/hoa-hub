# Spec Delta: map/viewing

## Purpose

Shows each HOA's published map to the right people with the right detail: members and Security see lots and places, HOA Admins also see dues status, guards and visitors can be pointed to one lot, and nobody learns who lives where.

## ADDED Requirements

### Requirement: Published map for active members
The system SHALL show an HOA's latest published map to that HOA's active members, Security and HOA Admins, on an interactive map that can be zoomed, panned and tapped. Each lot SHALL show only its lot number and street. The system SHALL NOT show resident names, member counts or payment status to members or Security.

#### Scenario: Member opens the map
- **WHEN** an active member of Greenfield Homes opens the map
- **THEN** they see Greenfield Homes' published lots, places and roads on the street map

#### Scenario: Member taps a neighbour's lot
- **WHEN** an active member taps Lot 14, which is not their lot
- **THEN** they see "Lot 14" and its street only
- **AND** no names, member count or payment status for Lot 14 are in the page or the response

#### Scenario: Member sees their own home
- **WHEN** an active member of Lot 12 opens the map
- **THEN** the map opens zoomed in on Lot 12, close enough to read the lot numbers around it
- **AND** Lot 12 is highlighted as "Your home" with a link to their bills
- **AND** they can zoom out to the whole subdivision

#### Scenario: Member without a lot
- **WHEN** an HOA Admin who is not linked to any lot opens the map
- **THEN** the map opens on the whole subdivision and no lot is marked "Your home"

#### Scenario: Map of another HOA
- **WHEN** an active member of HOA A requests HOA B's map
- **THEN** the system responds as if it does not exist

#### Scenario: Inactive account
- **WHEN** a pending, removed or locked account requests the map
- **THEN** the map is not shown

#### Scenario: Nothing published yet
- **WHEN** an active member opens the map of an HOA that has never published one
- **THEN** they see "Your HOA's map is coming soon"

#### Scenario: Draft not visible
- **WHEN** an HOA Admin has unpublished changes in the draft
- **THEN** members and Security still see the last published map

### Requirement: Places on the map
The system SHALL show each published place as an icon by its type. Tapping a place SHALL show its name, photo, opening hours and note.

#### Scenario: Member taps the clubhouse
- **WHEN** an active member taps the Clubhouse pin
- **THEN** they see its name, photo, opening hours and note

#### Scenario: Place photo of another HOA
- **WHEN** a member of HOA A requests the photo link of a place in HOA B
- **THEN** the system responds as if it does not exist

### Requirement: Map keeps working when tiles fail
The system SHALL still show the HOA's lots, places, roads and labels when the street map tiles can't be loaded, with a note that map details are unavailable.

#### Scenario: Tile service down
- **WHEN** a member opens the map and the street map tiles fail to load
- **THEN** the lots, places and roads show on a plain background
- **AND** a "map details unavailable" note is shown

### Requirement: Readable at any size
The system SHALL keep the map smooth with up to 2,000 lots, and SHALL show lot numbers only from street-level zoom, all together once they fit. A block's name SHALL NOT cover a lot number.

#### Scenario: Large HOA
- **WHEN** an active member opens the map of an HOA with 2,000 lots on a phone
- **THEN** the map loads and pans smoothly within the agreed performance budget

#### Scenario: Zoomed out
- **WHEN** a member zooms out below street level
- **THEN** lot shapes still show but lot number labels are hidden

#### Scenario: Numbers do not fit yet
- **WHEN** a member is at street level, but too far for the numbers of narrow lots to fit
- **THEN** the map shows the names of the blocks and no lot numbers

#### Scenario: Road the street map names too
- **WHEN** an HOA's road and the street map have the same street name
- **THEN** only the name from the HOA's map shows

#### Scenario: Close enough for the numbers
- **WHEN** a member zooms in until the numbers fit
- **THEN** all lot numbers show, and each block's name is at an end of its block or hidden, never over a number

### Requirement: Admin dues view
The system SHALL let an HOA Admin switch the map to a dues view that colors each lot as paid up, due, partly paid, overdue or no bills, from the lot's bills and payments. Each color SHALL also have a pattern or label. The colors SHALL be worked out when the map is opened or reloaded. Tapping a lot in the dues view SHALL show its active members (name, owner or tenant), its balance and a link to its bills. Only HOA Admins of that HOA SHALL see the dues view.

#### Scenario: Admin sees an overdue lot
- **WHEN** an HOA Admin opens the dues view and Lot 7 has an overdue bill with nothing paid on it
- **THEN** Lot 7 is shown as "overdue"

#### Scenario: Partly paid lot
- **WHEN** Lot 8 has an overdue bill with some money applied to it
- **THEN** Lot 8 is shown as "partly paid"

#### Scenario: Partly paid lot with another late bill
- **WHEN** Lot 8 also has a newer overdue bill with nothing paid on it
- **THEN** Lot 8 is still shown as "partly paid"

#### Scenario: Lot with credit
- **WHEN** Lot 9 owes nothing and has credit
- **THEN** Lot 9 is shown as "paid up"

#### Scenario: Admin taps a lot
- **WHEN** an HOA Admin taps Lot 7 in the dues view
- **THEN** they see Lot 7's active members, its balance and a link to its bills

#### Scenario: Payment data unavailable
- **WHEN** an HOA Admin opens the dues view and the payment data can't be loaded
- **THEN** the map still shows, with lots in a neutral color and a "dues status unavailable" note

#### Scenario: Member or guard asks for the dues view
- **WHEN** an HOA Member or Security user requests the dues view or a lot panel
- **THEN** the request is refused and no payment status or names are returned

#### Scenario: Admin of another HOA
- **WHEN** an HOA Admin of HOA A requests HOA B's dues view
- **THEN** the system responds as if it does not exist

### Requirement: Lot search and route for Security
The system SHALL let Security and HOA Admins search their HOA's lots by lot number, and open a "show this lot" view that zooms to the lot and shows a route from a gate along the roads drawn by the admin. The route SHALL start at a given gate, or at the main gate if none is given. If no connected route exists, the view SHALL show a straight dashed line and a direction arrow and say a route is not available.

#### Scenario: Guard finds a lot
- **WHEN** a Security user searches "14" and picks Lot 14
- **THEN** the map zooms to Lot 14 and shows a route from the main gate along the drawn roads

#### Scenario: Route from the scanning gate
- **WHEN** the "show this lot" view is opened for Lot 14 from the North Gate
- **THEN** the route starts at the North Gate

#### Scenario: No roads drawn
- **WHEN** the "show this lot" view is opened and the HOA has no connected roads to the lot
- **THEN** the gate and the lot are highlighted with a straight dashed line and a direction arrow
- **AND** "route not available" is shown

#### Scenario: Guard sees no residents
- **WHEN** a Security user opens the "show this lot" view
- **THEN** no resident names or payment status are shown

#### Scenario: Lot of another HOA
- **WHEN** a Security user of HOA A opens the "show this lot" view with a lot from HOA B
- **THEN** the system responds as if the lot does not exist

### Requirement: Limited visitor view
The system SHALL provide a visitor view that opens without signing in, given a valid visitor token from the Gate Pass feature. It SHALL show only the street map, the starting gate, the route and the destination lot with its lot number, and nothing else. An invalid or expired token SHALL get a plain "this link has expired" page with no HOA details.

#### Scenario: Visitor opens a valid link
- **WHEN** a visitor opens a valid gate pass link for Lot 14
- **THEN** they see the gate, the route and Lot 14 only

#### Scenario: Expired link
- **WHEN** a visitor opens a link after the pass has expired
- **THEN** they see "this link has expired" and no map or HOA details

#### Scenario: Tampered link
- **WHEN** someone opens a visitor link with a made-up or altered token
- **THEN** they see "this link has expired" and no map or HOA details

#### Scenario: Visitor tries to see more
- **WHEN** a visitor's page requests the full map, another lot, places or the plan image
- **THEN** the request is refused

### Requirement: Visitor view safeguards
The system SHALL rate-limit the visitor view and keep it switched off until the Gate Pass feature is released.

#### Scenario: Too many requests
- **WHEN** one link or one IP address makes more than 30 visitor view requests in a minute
- **THEN** further requests are refused for a short time

#### Scenario: Feature not released
- **WHEN** a visitor link is opened before the Gate Pass feature is released
- **THEN** the visitor view is not available
