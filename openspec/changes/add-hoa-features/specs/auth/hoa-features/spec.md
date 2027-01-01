## ADDED Requirements

### Requirement: Features of an HOA
Each HOA SHALL have a switch for each feature that it could do without. Only Product Owners SHALL see or change them. Dues and payments, gate passes and the map SHALL start on. Any feature that is added later SHALL start off for every HOA until a Product Owner turns it on.

#### Scenario: HOA that nobody changed
- **WHEN** a Product Owner opens the features of an HOA for the first time
- **THEN** dues and payments, gate passes and the map are on

#### Scenario: Feature that starts off
- **WHEN** a later version of the app adds a feature
- **THEN** it is off for every HOA until a Product Owner turns it on

#### Scenario: HOA Admin opens the switches
- **WHEN** an HOA Admin asks for the features of an HOA or tries to change one
- **THEN** the server refuses

### Requirement: Turning a feature off
Before a feature is turned off, the app SHALL say how much is still open there, in counts. Once confirmed it SHALL stop at once. Nothing SHALL be deleted.

#### Scenario: What is still open
- **WHEN** an HOA has unpaid bills, a payment to review, an active pass and a visitor inside
- **THEN** the Product Owner sees how many of each before they confirm

#### Scenario: Changed their mind
- **WHEN** the Product Owner presses Cancel
- **THEN** the feature stays on

#### Scenario: Turned on again
- **WHEN** a feature that was off is turned on
- **THEN** everything that was there before is there again

### Requirement: What is off is closed and hidden
The server SHALL refuse every route of a feature that is off to everyone in that HOA. The app SHALL leave it out of their menus and pages, without saying that it exists.

#### Scenario: Route of a feature that is off
- **WHEN** anyone in the HOA calls a route of a feature that is off
- **THEN** the server refuses, and nothing is read or changed

#### Scenario: Another HOA
- **WHEN** a feature is off in one HOA
- **THEN** the same feature still works in every other HOA

#### Scenario: Member without dues
- **WHEN** the dues are off and a member opens the app
- **THEN** there is no Bills tab, and the app opens their passes

#### Scenario: Turned off while the app is open
- **WHEN** a feature is turned off while someone has its page open, and they do anything there
- **THEN** the app leaves the page, and the feature is gone from the menu

### Requirement: Dues that are off
While the dues of an HOA are off, no bills SHALL be made and no reminders or emails about money SHALL be sent. Months that began while they were off SHALL never be billed.

#### Scenario: Month that begins while the dues are off
- **WHEN** a month begins while the dues are off, and they are turned on later
- **THEN** there is no bill for that month, and the next month is billed as usual

### Requirement: Gate passes that are off
While the gate passes of an HOA are off, its passes SHALL NOT work at any gate, also not at one of an estate, and the links of visitors SHALL have ended. Scanning such a pass SHALL NOT count as a wrong code. A guard of the HOA SHALL see that there is no gate work.

#### Scenario: Visitor with a link from before
- **WHEN** the gate passes are off and a visitor opens the link of their pass
- **THEN** they see that the pass has ended

#### Scenario: Gate of an estate
- **WHEN** a guard of an estate scans a pass of an HOA whose gate passes are off
- **THEN** it is not found, and it does not count as a wrong code

#### Scenario: Guard without gate work
- **WHEN** the gate passes are off and a guard of the HOA opens the app
- **THEN** it says that the HOA is not using gate passes

#### Scenario: HOA Admins stay
- **WHEN** the gate passes are off
- **THEN** the page Guards and gates is called HOA Admins, and an HOA Admin can still invite and remove another one, but not invite a guard

### Requirement: Map that is off
While the map of an HOA is off, nobody in it SHALL see or edit it. Gate passes SHALL go on working, without the way to the lot.

#### Scenario: Visitor without a map
- **WHEN** the map is off and a visitor opens the link of their pass
- **THEN** they see their pass and the gates, and no map

### Requirement: History of the switches
Each change SHALL be kept with who did it and when. Only Product Owners SHALL see it.

#### Scenario: History of an HOA
- **WHEN** a Product Owner turns a feature off and on again
- **THEN** both are in the history of that HOA, and neither is in the audit trail that its HOA Admins see
