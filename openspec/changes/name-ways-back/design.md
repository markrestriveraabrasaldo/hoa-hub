# Design: name-ways-back

The look is in `docs/design/paper-pass.md`, under "Ways to another page".

## Decisions

1. **One `back` for both page frames.** `DeskPage` and `Screen` take `back={{ to, name }}` and draw a `BackLink`, which adds "Back to". A page can't have a way back without a name.
2. **A fixed address, not the browser's history.** The button says where it goes, so it has to go there, also for someone who came from an email.
3. **`back` is given outside of what loads**, so it is there when the page fails to load.
4. **One link in a row, stretched over it** (`RowLink`). A screen reader and the keyboard still find one link with its own name, such as "Open WC-3A". Other buttons in the row lie above it.
5. **The arrow comes with the secondary `ButtonLink`.** It can't be forgotten, and a button that does something never has one.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| Details don't load | Decision 3, and a general name until they do |
| Opened from an email | Decision 2 |
| A row pressed by mistake | It is a link, so it only opens a page |
| Permissions and privacy | No address, right or request changes |
| Long names | The button wraps, and is never wider than the page |
| Unsaved typing | Accepted, as before |
