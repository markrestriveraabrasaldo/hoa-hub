# Design: add-posts-for-phases-and-blocks

## Context

`readers.ts` in the announcements module is the one place that says who may see a post. The list, one post, its photo, the bell, the emails and the notifications on phones all ask there, by role. This change makes it look at the lot of the reader too. A member always has a lot. A lot has a phase (`lots.area_id`), or the village when that has no phases. It has no block.

## Decisions

1. **The block of a lot is a generated column.** `lots.block`, which Postgres works out from the name and stores: the first number or letters after the word Block or Blk, in capitals, without zeros in front. Empty when there is none. So it is right after every rename and every new lot, also for lots that are there already, and no code has to keep it up. The expression uses only functions that always give the same answer, which Postgres requires. An index on HOA, area and block serves the lookups (DB-6). Adding the column rewrites the table of lots once, which is short: it has a few thousand rows. The block is only given in the list an admin picks from, and in the names of the places of a post.
2. **A third audience and a table of places.** `announcements.audience` gets the value `places`, and a column `guards_see` that is false for the other two. `announcement_places` has the HOA, the post, the area (empty for lots that have none) and the block (empty for a whole phase), unique together with empty values counted as equal (`NULLS NOT DISTINCT`), with row security on the HOA, forced. It is deleted with the post. A check makes sure a place has an area or a block.
3. **No places means nobody.** The rule for a reader of a `places` post is "there is a place of this post that my lot is in". A post whose places are gone matches nobody, and only admins see it. Nothing ever falls back to everyone. The foreign key from a place to its area has no action on delete, as the one of lots: Postgres refuses to delete an area that a post names, and the Product Owner gets the "in use" answer of today. So no row of a place is emptied or dropped in silence. Taking the area from the HOA only leaves the row without its lots.
4. **One rule, in the query.** `readers.ts` gets the membership of the caller, not only the role. Three functions change there: which posts someone may see, who may see a post, and the one for the bell. The places that use them stay as they are, so the photo, the emails and the phones cannot be forgotten. Their last check before sending reads the lot as it is then.
5. **Same block number in two phases.** A block is always an area and a block together. The server builds the list an admin picks from, out of the lots of the HOA, and a post sends the two back. The server checks each against that list in the transaction that saves the post.
6. **What the form needs.** A route of its own gives the phases and blocks, how many residents each has, how many lots have no block, and how many guards there are. It answers only an admin, with numbers and never names. It is apart from the route with the counts of readers, so the other two choices still work when it fails. The form adds the numbers up itself: a person has one lot, and a whole phase takes the place of its blocks, so nobody counts twice. A whole area can be picked only when there is more than one, because all of the only one is the same as Residents only.
7. **What is saved.** Places go in with the post, the bell news, the emails and the audit entry, in the one transaction and under the same request key. The edit schema refuses places and `guards_see`, as it refuses the audience.
8. **Small groups.** For a `places` post the server leaves the seen count out when fewer than 5 residents have a lot in its places, and says that it is a small group. Only active members are counted for this limit. Admins and guards may see the post too, but counting them would let one household pass as a group of 5. From 5 residents on, the count covers everyone who may see the post, as for other posts. It is left out on the server, never only hidden in the app.
9. **Words for a place** come from the server as a list of names, such as "Phase 2" and "Phase 1, Block 5". The app joins them. A long list shows the first 3 and "and 4 more", and all of them in the opened post.
10. **Important** keeps its rules: one post is one of the 3 of the day.

## What can go wrong, and where it is handled

| From the proposal | Handled by |
| --- | --- |
| Network drops, double posts | Decision 7 |
| List does not load | The form keeps the other two choices |
| Nothing picked, unknown place, more than 50, places with another audience | Strict input schema (API-5) and Decision 5 |
| Getting around the limit | Decision 10 |
| Singling out a home | Accepted risk, with the audit trail |
| Member or guard of another place | Decisions 2 and 4 |
| Another HOA | Row security (Decision 2) and the check of Decision 5 |
| Count of a small group | Decision 8 |
| Moving, joining, renaming | Decisions 1 and 4: read from the lot as it is now |
| Place that is gone | Decision 3 |
| Phase and its block both picked | Decision 6, and one row of news for each person |
| No phases and no blocks | Decision 6: an empty list, and the choice is not shown |
| Odd lot names | Decision 1. Accepted for other ways of writing |
| Hundreds of blocks | Blocks are listed under their phase |

## Open questions

- None for the build. The look is chosen from samples first.
