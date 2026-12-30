# Design: enhance-admin-lists

## Decisions

1. **The backend puts phases together**, not the page. The lists come 50 at a time, so the page alone can't. Lots without a phase come first, because they need something. Those removed come by phase too, and the latest first within one.
2. **`area` on a person in the list** is the village or phase of the lot, or empty. It is only in the lists of admins.
3. **Lots or people come together with the names of the phases.** With one before the other, rows would move while someone reaches for them.
4. **One drawer for all**, the one of `add-estate-folders`. `useOpened` keeps what is open and puts the keyboard back on what opened it.
5. **Each tab has its own address**, as on Dues. The address of Guards and gates in earlier links opens Gates.
6. **Up to three phases are tabs in the form, more are a list**, so that a long list of phases fits.
7. **The number on a lot comes from its name.** Names stay free text. What doesn't read as a number shows as it is.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| The order by phase makes the list slow | It sorts one HOA's lots by a column that is already read |
| An invite that is sent again gets a new id, and its drawer would close | It is kept open by its email address |
| A message about one person shows on the card of another | Opening someone clears it |
