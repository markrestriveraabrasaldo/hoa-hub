# Design: add-estate-folders

## Decisions

1. **One drawer, two places.** The same part is a card beside the folders from 760px, and a drawer over the page under that. Styles decide which, so nothing is lost when a window changes its width.
2. **Not a page of its own.** The Product Owner often links several villages in a row, and the list has to stay in view for that.
3. **A form takes the place of the actions.** So an open village never shows a form and other buttons at once.
4. **Only a drawer that opens moves.** A press inside it, or on another village beside it, does not play the motion again.
5. **What can't be done isn't shown.** A village with phases or an HOA has no Delete, and a village that is linked by phase has no Link HOA. Both are rules that exist already.
6. **The place for an open village is always there** on a wide screen, with a line that says what to press. Otherwise the folders would jump at the first press.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| The keyboard gets lost behind the drawer | Opening moves to the drawer, closing goes back to the row |
| A press beside the drawer reaches the page under it | A shade takes that press and closes the drawer |
| The drawer is higher than a small phone | It scrolls inside, and the page behind it stays |
