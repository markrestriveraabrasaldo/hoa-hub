# Spec Delta: app/loading

## Purpose

What a person sees while the app or a page loads.

## ADDED Requirements

### Requirement: Opening the app
While the app loads, it SHALL show a gate that fills the screen, without the name of the app. It SHALL open the gate as soon as there is something to see. The gate SHALL NOT take a press.

#### Scenario: Quick start
- **WHEN** the app is there in less than a second
- **THEN** the gate fades, and nobody waits for it

#### Scenario: Slow start
- **WHEN** the server has not answered after 5 seconds
- **THEN** a line under the gate says that the app is still starting up and that it can take a minute

#### Scenario: Pressing something while the gate opens
- **WHEN** a member presses a tab while the gate is still opening
- **THEN** that page opens

#### Scenario: Less motion
- **WHEN** someone asked their device for less motion
- **THEN** the gate stands still, and is gone once there is something to see

#### Scenario: The server fails
- **WHEN** the app can't find out who is signed in
- **THEN** the gate opens and the app says what went wrong

### Requirement: Loading a page
While something loads, the app SHALL show grey shapes like what is coming, where it will stand. A screen reader SHALL hear that it is loading.

#### Scenario: Passes on a slow connection
- **WHEN** a member opens their passes on a slow connection
- **THEN** four grey stubs show, and the passes fill in where they were
