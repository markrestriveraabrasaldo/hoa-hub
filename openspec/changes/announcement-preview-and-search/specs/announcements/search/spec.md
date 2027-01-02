# Spec Delta: announcements/search

## Purpose

Lets people find an older announcement.

## ADDED Requirements

### Requirement: Search announcements
Everyone who reads announcements SHALL be able to search the posts that they can see. A post SHALL match when its title and text together hold every word, in any order and whether or not in capitals.

#### Scenario: A word in the text
- **WHEN** a resident types "water"
- **THEN** the list shows each post with that word in its title or text, and how many there are

#### Scenario: A post for residents
- **WHEN** a guard searches for a word that is only in a post for residents
- **THEN** nothing is found

#### Scenario: Posts that ended
- **WHEN** an HOA Admin searches under Ended
- **THEN** the posts that ended are searched, and a resident never finds those

#### Scenario: Another HOA
- **WHEN** the word is in a post of another HOA
- **THEN** that post is not found

#### Scenario: No match
- **WHEN** no post has the words
- **THEN** the page says so with what was typed

#### Scenario: What counts as seen
- **WHEN** a search lists only some of the new posts
- **THEN** the other ones stay new

#### Scenario: Nothing was posted
- **WHEN** the HOA has posted nothing
- **THEN** there is no search
