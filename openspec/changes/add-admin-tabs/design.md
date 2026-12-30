# Design: add-admin-tabs

The look is in `docs/design/paper-pass.md`, under "Bottom tabs" and "Wide screens".

## Decisions

1. **One menu in the page, drawn two ways.** The same links are the tabs with their sheet on a phone and the side menu on a computer. There is no second copy that can go out of step.
2. **`tab` on a menu item** gives it a tab, with a word short enough for it. The link keeps its full name for a screen reader, and the short word is part of that name.
3. **No dialog.** The sheet is a part that More opens and closes. A real dialog could not be the side menu as well.
4. **The shade is a button.** It takes the press beside the sheet.
5. **Open belongs to an address**, so going to another page closes it.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| Sign out fails | The message is in the sheet, which stays open |
| A press beside the sheet | Decision 4 |
| Permissions and privacy | No address, right or request changes |
| Page without a tab | More is marked |
| Low window | The menu and the sheet scroll |
| Keyboard and screen reader | `aria-expanded`, the order of the page, and Escape |
