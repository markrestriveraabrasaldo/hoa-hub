# Direction 2: Paper pass

The app looks like the paper an HOA already runs on: the statement of account, the stamped receipt, the gate logbook stub, the visitor's ticket. People who have paid dues at the admin office already know how to read it.

![Paper pass: Home, Bills, Pass ready and the guard's Valid result](images/paper-pass.png)

![Paper pass: admin dashboard on a wide screen](images/paper-pass-admin.png)

All screens: [phone](images/paper-pass-all-phone.png), [wide](images/paper-pass-all-desktop.png). Pages: `reference/paper-pass/`. Tokens: [tokens/paper-pass.css](tokens/paper-pass.css).

## The idea in five lines

1. White sheets of paper lie on a manila desk. A sheet has a soft shadow, square corners and no border.
2. Label and value are joined by a dotted leader, as on a statement.
3. Status is a rubber stamp: a thick outlined box, bold capitals, turned a few degrees.
4. Main buttons are black ink. Pine is kept for the ticket, links and the selected tab.
5. A pass is a ticket with a perforation and punched notches. A gate visit is a stub.

## Fonts

| Use | Family | Weights | Source |
| --- | --- | --- | --- |
| Everything except typed values | **Archivo** | 400, 500, 600, 700, 800 | Google Fonts |
| Amounts, codes, times, typed input | **DM Mono** | 400, 500 | Google Fonts |

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700;800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
```

```css
body { font-family: 'Archivo', system-ui, sans-serif; font-size: 16px; color: #1B211D; }
.mono { font-family: 'DM Mono', ui-monospace, monospace; }
```

## Type scale

| Role | Font | Size | Weight | Line height | Letter spacing | Case |
| --- | --- | --- | --- | --- | --- | --- |
| `label` | Archivo | 10.5px | 800 | 1.3 | .14em | UPPERCASE |
| `tag` | Archivo | 10.5px | 800 | 1 | .08em | UPPERCASE |
| `caption` | Archivo | 13px | 400 | 1.45 | 0 | as written |
| `body-small` | Archivo | 14px | 400 | 1.45 | 0 | as written |
| `body` | Archivo | 16px | 400 | 1.45 | 0 | as written |
| `button` | Archivo | 15px | 600 | 1 | 0 | as written |
| `row-title` | Archivo | 15.5px | 700 | 1.25 | 0 | as written |
| `leader-row` | Archivo | 16px | 500 | 1.25 | 0 | as written |
| `amount-mono` | DM Mono | 16px | 500 | 1.25 | 0 | as written |
| `total-row` | Archivo | 18px | 800 | 1.25 | 0 | as written |
| `code` | DM Mono | 20px | 500 | 1.15 | 0 | as written |
| `stamp` | Archivo | 24px | 800 | 1.1 | .08em | UPPERCASE |
| `bar-title` | Archivo | 28px | 800 | 1.08 | -.02em | as written |
| `state-title` | Archivo | 30px | 800 | 1.15 | -.02em | as written |
| `ticket-name` | Archivo | 35px | 800 | 1.05 | -.02em | as written |
| `page-title` | Archivo | 36px | 800 | 1.05 | -.02em | as written |
| `count` | Archivo | 42px | 800 | 1 | -.02em | as written |
| `desk-name` | Archivo | 20px | 800 | 1.2 | 0 | as written |
| `menu-item` | Archivo | 14.5px | 600 | 1.25 | 0 | as written |
| `page-title-phone` | Archivo | 22px | 800 | 1.05 | -.02em | as written |
| `page-summary` | Archivo | 15px | 400 | 1.45 | 0 | as written |

Headlines use weight 800 with tight letter spacing. Labels use weight 800 with wide letter spacing. That contrast between the two is most of the look.

## Colors

| Token | Value | Used for |
| --- | --- | --- |
| `--color-brand` | `#173B2D` | Pine. Links, kickers, the ticket, the active bottom tab, your lot on the map. |
| `--color-ink` | `#1B211D` | Body text, main buttons, rules, the active index tab, the guard top bar. |
| `--color-muted` | `#5E5A4C` | Helper text and small caps labels. |
| `--color-placeholder` | `#6B6757` | Examples inside empty fields, always in weight 300. 4.6 : 1 on manila, 5.7 : 1 on white. |
| `--color-bg` | `#EDE6D3` | Page background (manila). |
| `--color-surface` | `#FFFFFF` | Paper sheets, tickets, stubs, bottom tabs. |
| `--color-leader` | `#B9B19C` | Dotted leaders and dotted row rules. |
| `--color-line` | `#CFC8B4` | Perforations, the rule above the bottom tabs, quiet link underlines. |
| `--color-control-border` | `#8C8672` | Border of a secondary button and of lots on the map. |
| `--color-tab-idle` | `#DDD6C2` | Index tab that is not selected. |
| `--color-side` | `#E4DCC6` | Admin side menu and map ground. |
| `--color-note` | `#FFF4BF` | Yellow note slip. |
| `--color-warn` | `#FBE3DA` | Warning slip. |
| `--color-gold` | `#E3BE62` | Small labels on Pine and on ink only. Never on white or manila. |
| `--color-tint` | `#E2E8DC` | Clubhouse and other places on the map. |
| `--color-map-none` | `#D2CAB3` | Dues map: lot has no bills. |
| `--color-on-brand` | `#FFFFFF` | Text on Pine, on ink and on status fills. |

Status colors are in [foundations.md](foundations.md#status-colors).

Measured contrast: ink on manila 13.2 : 1, muted on manila 5.5 : 1, muted on white 6.9 : 1, Pine on manila 9.9 : 1, white on Pine 12.4 : 1, white on ink 16.4 : 1, gold on Pine 6.9 : 1, gold on ink 9.2 : 1. Status text on white: paid 6.5, review 5.5, overdue 6.6, waiting 8.0.

**Known gap:** the review amber `#8A6200` is 4.4 : 1 directly on manila, just under 4.5. Keep amber stamps on white sheets, where they are 5.5 : 1. If amber text ever has to sit on manila, it needs a darker amber, which has not been picked yet.

## Shape

| Thing | Value |
| --- | --- |
| Sheet corners | 0 |
| Button corners | 4px |
| Stamp corners | 3px (small), 4px (medium), 7px (large) |
| Ticket corners | 13px, outer corners only |
| Index tab corners | 7px on the top two corners |
| Heavy rule (under index tabs, table header, input underline, total line) | 2px solid `#1B211D` (1.5px for the total line) |
| Row rule | 1.5px dotted `#B9B19C` |
| Leader between label and value | 2px dotted `#B9B19C`, raised 3px to sit on the baseline |
| Perforation | 2px dashed `#CFC8B4` |
| Sheet shadow | `0 1px 0 rgba(40,30,10,.10), 0 2px 5px rgba(40,30,10,.10)` |
| Note slip shadow | `0 2px 4px rgba(40,30,10,.18)` |
| Ticket shadow | `filter: drop-shadow(0 6px 10px rgba(40,30,10,.20))` |

## Components

Sizes are in px. "Ink" is `#1B211D`, "muted" is `#5E5A4C`, "manila" is `#EDE6D3`.

### Top bar

- At least 72 tall, padding 14 16 10, manila background, no rule below.
- Kicker above the title (the sub line): 10.5 / 800, uppercase, .14em, Pine.
- Title: 28 / 800, letter spacing -.02em, line height 1.08, ink.
- The way back is a button of its own, above the top bar. See Ways to another page.
- Guard screens: ink background, white title, gold `#E3BE62` kicker.
- Home is different: kicker with the HOA name, then today's date at 36 / 800, then name and lot at 15 muted.

### Sheet

White background, sheet shadow, square, no border, 16 padding, 8 gap. On Home and Bills the statement sheet ends in a torn edge: a 7px-tall white zigzag with 12px teeth, and the shadow is applied with `filter: drop-shadow(0 2px 3px rgba(40,30,10,.14))` so it follows the teeth.

### Section label

10.5 / 800, uppercase, .14em, muted.

### Buttons

| Kind | Background | Text | Border |
| --- | --- | --- | --- |
| Main | ink | white | 1px ink |
| Secondary | white | ink | 1px `#8C8672` |
| Destructive | white | `#9A3B12` | 1px `#E2B9A6` |
| Plain | none | Pine | none |

The border and an edge of 2 under the face are one shadow. The face comes up 2 under the mouse, and the main one turns Pine. A press uses up the edge. The part that takes the press never moves. One that can't be pressed has no edge.

All: at least 48 tall (52 for the one main action on Home, 40 in wide-screen page actions and table rows), padding 0 16, 4px corners, 15 / 600, icon 20 with an 8 gap. The action area at the bottom of a phone screen is manila, with no white bar and no rule.

Inline action link: 16 / 800, Pine, 2.5px bottom border in the same color. Quiet version: 16 / 600 muted with a 2px `#CFC8B4` bottom border. Destructive version in `#A33A1E`.

### Ways to another page

Mark chose this on December 30, 2026, because small underlined links were hard to find.

- Back: above the title, at the left. A secondary button as wide as its words, at least 44 tall, with a `back` arrow 20 before them. It names the page: "Back to all HOAs". Every page that is opened from another page has one, on a phone and on a wide screen. A page in the menu has none.
- On to another page: a secondary button with an arrow 20 after its words. A black main button has no arrow.
- A row that opens something: the whole row can be pressed, and a `#E2E8DC` light with 4px corners, 8 from both edges of the sheet, follows the mouse to it. At its end stand a word such as "Open" in 15 / 700 Pine and an arrow 20.
- An underlined link stays only inside a sentence, and for "Forgot password?" on the sign-in screen, which must not stand out more than Sign in.

### Stamp (status)

- Small, in rows and tables: padding 2 7, 2px border in the status color, 3px corners, 10.5 / 800, uppercase, .08em, turned `rotate(-3deg)`, icon 12 at the left.
- Medium, on a sheet or ticket: padding 4 10, 2.5px border, 4px corners, 14 / 800, turned between -6 and 6 degrees, opacity .92.
- Large, the gate result: padding 8 16, 4px border, 7px corners, 24 / 800, .08em, `rotate(-4deg)`, opacity .92, icon 26.

No fill. One stamp per sheet at most, apart from table rows.

### Details (label and value)

One row per pair: label in muted 14, a dotted leader that fills the gap, value in 14 / 600 at the right. 8 gap between rows.

Statement rows are the larger version: 16 / 500 with the amount in DM Mono 16. The total row is 18 / 800 with the amount in DM Mono 19, under a 1.5px ink rule.

### Form field

- Label: 10.5 / 800, uppercase, .14em, muted, 3 above the control.
- Control: 40 tall, no box, 2px ink line underneath, padding 0 2, DM Mono 16, transparent background. Text area 64 tall.
- Example inside an empty field: DM Mono 16 in weight 300, `#6B6757`. The same for a list with nothing picked and an empty date.
- Hint: 12.5, muted.

It reads as a line to write on.

### Date field

Mark chose this on December 30, 2026. Every date in the app is picked from it, never typed.

- Field: the same line, as a button. "Wed, Dec 30" and the time under it, with a Pine calendar icon at the right. The year only when it is more than half a year away.
- Calendar: a Pine head with the month between two arrows, then seven columns of days, each at least 44 tall. Always six weeks high, so that nothing under it moves. Today has a line under its number. A picked day is Pine, and the days of a visit between start and end are tint. A day that can't be picked is pale and can't be pressed.
- Start and end are two cards above one calendar, with a 4px Pine top edge on the one that is being picked. The time is under it, with a button for 30 minutes earlier and one for 30 minutes later.
- On a phone it rises from below, with the page behind it under ink at 45%. From 760px it is 360 wide, right under its field, and the page stays in view.

### Steps of a long form

The name of the step at 13 / 700 at the left and "Step 1 of 3" muted at the right, over one bar of 5 for each step: Pine up to where you are, the leader color after it. Back is a small white button beside Next. Nothing that was typed is lost on the way.

A pass that is made again opens at the second step, with a note that says which pass it was filled in from. Both dates are empty until the day is picked, so that nobody sends the wrong day by pressing on.

### Index tabs (Bills / Payments, Active / History)

A row of tabs with a 4 gap, sitting on a 2px ink line. Each tab 38 tall, 7px top corners, 14 / 800. Selected: ink background, white text. Not selected: `#DDD6C2` background, ink text.

On a phone they get 2.6% of its width at each side of the word, 16 at most, so that three fit on a narrow one. A word that has no room goes to a second line.

### List rows

- Simple row: title 15.5 / 700, second line 13 muted, optional stamp at the right, 12 padding, dotted rule on top.
- Gate stub (Home, Passes): a white strip. Left column 79 wide in DM Mono 11.5 muted (time, then IN or OUT at 14 in ink), ending in a 2px dashed perforation with a 12px manila notch at the top and bottom. Then name 16 / 800 with a 13 muted line. Status at the right as plain capitals, 10.5 / 800, in the status color.
- Notification: a gate stub with the time at the left, a stamp of one word (In, Out, Refused) and an arrow at the right. A 1.5px red edge inside it when something went wrong. The stubs are 10 apart under the name of the day, 16 / 800 with a 2px ink rule to the end of the line. One column of at most 620.
- Bill row: title 15.5 / 700, a leader, amount in DM Mono, a 12.5 muted line under the title, and a stamp in a 64-wide column.

### Folders and what is open

- Folder: a tab with the name at 15.5 / 700, a folder icon and a slanted right side, on a sheet with a 3px top rule in the color of the tab. Pine with white. The folder of what belongs to no estate has the idle tab color with ink.
- Badge at the start of a row: a 36 circle. Tint with a Pine house when it has an HOA. A dashed circle in waiting blue with a link icon when it still needs one, and the line under the name says so in the same blue.
- A row that opens something on the same page has only its arrow, and a few muted words before it.
- What is open lies beside the list from 760px, and its row is tint with a 4px Pine left edge. On a phone it is a drawer from below: 12px top corners, a handle, at most 88% of the screen, with the page behind it under ink at 45%.
- In it, one ink button for what comes first. Unlink or Delete comes last, as a row with a few words on what it does.
- A quiet button is Pine words at 15 / 700 without an edge, for small additions at the end of a folder.

### Lots, people, gates and the logbook

Mark chose these on December 30, 2026, from a page of samples.

- Group: a sheet with a name at 15.5 / 800 after a 12 square. Pine, a dashed square in waiting blue for what still needs something, or the leader color for what is over.
- Lots: side by side with 2px ink lines that they share, at least 74 wide and 66 tall. "Lot" or the block in small capitals, and the number in DM Mono 20. One that goes by a name takes two places. What no lot covers is hatched. The one that is open is Pine with white.
- Lot plate, when a lot is open: the number at 36 on Pine, and the phase and the name beside it, in a 2px ink frame.
- Row of a person: the lot number in a 2px ink frame, or initials in a 36 circle for guards and admins. Owner is a filled Pine label and Tenant only an outline. They are labels and not stamps, so they stand straight.
- ID card, when a person is open: Pine with 8px corners, a white slot at the top, initials on a white 54 by 62 photo, and contact in DM Mono under a dotted line. Muted instead of Pine for someone who was removed.
- Gate: a 58 tall drawing of two leaves between two posts over a 3px ink line. They swing open under the mouse and while the gate is open. Under it the name, what it covers in small ink frames, and the guards.
- Invite: a sheet with the striped edge of an airmail letter in Pine and blue, and gray stripes once it no longer works.
- Logbook: a calendar leaf for each day at the left, which stays in view, and the entries on a sheet with a double red margin line. An entry has its icon and part of the app, the time in DM Mono at the right, and the sentence with who did it in bold. A refusal or a locked sign-in has a 3px red edge.
- The count on an index tab: white on waiting blue, 10.5 / 800.

### Switches

Mark chose these on January 1, 2027, from a page of samples. They turn a feature of an HOA on and off.

- Switch: a track of 52 by 30 with a 2px edge and an 18 dot, and the word On or Off at 14 / 700 before it. Pine with a white dot when on, white with a muted edge and dot when off. The whole of it is 44 tall.
- Turning one off asks under its row first. It says in a short list what is still open, and then has the red and the quiet button side by side. Turning one on does not ask.
- What is off is left out of menus, tabs and pages, without a word about it. Only a guard without gate passes gets one sentence, because there is nothing else to open.

### Motion

Mark chose this on December 30, 2026, from a page of samples. Everything behaves like paper on a desk: it slides, gets stamped and gets printed. The times and curves are tokens (`--time-…`, `--ease-…`). They are all 0 for people who ask their device for less motion, so never write a time in a component.

| What | How |
| --- | --- |
| Arrow | Under the mouse it grows a line, and its head moves 3 |
| Row | The light glides to it, and its name moves 5 |
| Bottom tabs | The Pine block slides to the tab with a small spring. The lines of the icon are drawn |
| Page | Phone: in from 26 at the side of its tab. Wide: up from 10 below. Its parts one after the other |
| More | The sheet has 12px top corners and a handle, and rises from behind the tabs. The page behind it shrinks to 95% |
| Large stamp | Falls from twice its size, in its own space, never over an amount. The sheet gives a little |
| New pass | Comes out of an ink slot in steps, once. Then its QR code fills in from corner to corner |
| Mistake | The field shakes once, 5 to the side. The message unfolds under it |
| Opening the app | A white gate on Pine opens and closes softly. When there is something to see, it opens and the two halves of the screen slide apart in 1 s, or fade when the app was there at once |
| Loading | Grey shapes like what is coming, not sooner than `--time-patience`. Then rows, stubs and amounts fill in from left to right where the shapes were, one after the other |
| Balance | Counts to the new amount in 0.8 s |

### Bottom tabs

64 tall, white background, 1px `#CFC8B4` rule above. Each tab is a block with a 7 3 margin and 4px corners: icon 20 over an 11px label. Selected: Pine block, white, 800. Others: ink, 600.

More (admins): the last tab, three dots. It is selected on every page that has no tab of its own. It opens a white sheet right above the tabs, with the page behind it under ink at 45%. Items are 44 tall at 15.5 / 600 with dotted rules, the current page is a Pine block, and who is signed in and Sign out come last. A press beside the sheet, Escape or going to a page closes it.

### Count tile (dashboards)

A sheet with 16 16 14 padding. Count at 42 / 800, -.02em. Label 14 muted under it. A small "Review" stamp at the top right.

### Result at the gate

Mark chose this and the four parts after it on December 30, 2026.

- Band over the whole width: Pine-green for good and red for not, white words, an icon of 44 at the left, one or two words large and one line under them. To be read from an arm's length.
- Under it a sheet with the visitor as "Ana Flores + 1", and the facts two beside each other: a 13 muted label over a bold value.
- Each person is a row with their number in a 2px ink frame, which turns into a white tick on green once there is an ID.
- Refuse and Check in stay in view at the bottom of a phone. The one that is not ready says what is missing.
- Choosing a gate: a card for each, with the drawing of the gate. The one that was chosen last has a 2px Pine edge.
- Today: two large numbers in DM Mono, then gate stubs in groups.

### Chips

A few short answers side by side, each in the same 1.5px frame as a button and 44 tall. The picked one is Pine with white. For the reason of a refusal and for the gates of a log.

### Letters and slips

- Join request: the letter with the airmail edge, as an invite. The stamp says how long it has waited.
- Payment to review: a slip with the lot at the left and the amount in DM Mono at the right.
- Pass to approve: a gate stub, which opens as the ticket.
- An invite and what the app says about an email it sent: a letter with the airmail edge, a Pine kicker, a title at 22 / 800 and a few lines.
- In the support view a payment is the same slip, with its stamp under the text and nothing to press but the receipt.

### Signing in, joining and the account

- Signing in: Pine from the top edge with "Welcome home" and the drawing of the gate in white, standing on the sheet with the form. No name and no logo, because those are not decided.
- Joining: the three steps of a long form. Once a lot is picked, its number plate stands above the search.
- Account: the ID card, then the other facts as details, and the note last. A guard's card has their gates in the line under the name.
- How you sign in: under the card, a row for Google and one for the password. A way that is set up has a filled badge and the word "On" on tint. One that is not has a dashed badge and says so. Password opens a drawer.
- Sign-in code of an admin: two index tabs, "Scan the QR code" and "Use the key", over one white sheet. The sheet has the steps of the picked tab, each with its number in a Pine ring of 28 and a line from ring to ring. The QR code stands in its step, 160 wide on a phone and 200 on a computer, and the key with "Copy key" in the first step of the other tab. A phone opens on the key and a computer on the QR code. A yellow note under the QR code leads to the key. Where the code is typed during the setup, a sheet shows an example of the account in an authenticator app, inside a dashed frame so that nobody takes it for a field. The 8 backup codes stand in two columns in DM Mono. When the code is asked for, the gate stays at the top, as on the sign-in page. "I don’t have my phone" is an underlined link under Continue.
- Sign-in code on the account page: a third row under Password, which says how many backup codes are left. A Product Owner also has a sheet "Help an admin".
- Who is signed in, for every role: on a phone, the person's initials in a white circle of 40 with a Pine ring, at the top right of every main page. Round is a person and square is an HOA. What takes a tap is 44. On the account page it is Pine. A page with a way back has none, unless the Pine bar of someone in several HOAs is over it. There the circle is tint with a white ring, at the end of the bar. On a wide screen the side menu has the account. The menu of admins has their name and email above Sign out, and members and guards also have an Account tab.
- Product owners: the last page in the menu of a Product Owner. Sheets for who they are, open invites and the history, and the drawer for a person or an invite. Inviting and removing ask for "Your sign-in code" each time. Your own card has no Remove.
- HOA of a Product Owner: a folder with its estate on the tab. Open, it is a list of rows with a badge, one for each thing to do. "No HOA Admin yet" is in waiting blue.

### What waits, what to pay, what happened

- Numbers in the menu of an HOA Admin: white on waiting blue, 18 high. On a phone at the corner of the icon with a 2px ring in the color under it, and the other way around on the lit tab. On a wide screen at the end of the line. No number when nothing waits, and `99+` at most. A new number shrinks into place.
- What to pay, on the statement under the balance: a line on tint with one bold sentence and up to two small ones. A calendar leaf for a due date, red when it is late. A dashed blue badge while a payment is checked. A filled green badge with a tick when there is nothing to pay.
- What happened to a payment: the line of the way of a visitor, with the title and the words at the top beside each dot. Filled for done, red for rejected and reversed, blue outline for what everyone waits for, gray outline for what comes after. The bills it paid are a small receipt on tint.

### What all lots owe, and who is on duty

- What all lots owe: a sheet with the total on dots at 20 / 800, a bar of 10 high split into overdue and not due yet in the colors of the dues map, and a line of 60 high for each of the two with its number of lots. The line that is pressed is on tint with a 4px Pine edge, and the list under it has only those lots. On a wide screen the list is beside it. When no lot owes anything, the sheet has the line with the green tick instead.
- The list of lots shows 10 at a time. Under each name: overdue since when in red, due when in amber, or paid up in green.
- On duty: the initials of the guard with a green dot, on tint, with since when and the last use of the app. Always in words too. A dashed blue line says that nobody is on duty.

### The HOA office, and what is new

- **HOA office.** The Account page of members and guards has a sheet **Need help?** with one row, which opens a drawer. Someone who waits to be approved has the same row on **Your request**. Call and Email are links in the shape of a secondary button, 56px high, with the word small above the number or the address in DM Mono. Beside each is **Copy**, for a computer that has no app for it. Under them are the hours of three rows and the place. What the HOA has not filled in is not there, and with nothing filled in the row is not there either. It never says "open now": the app does not know about holidays.
- **Contact details.** The HOA Admin fills it in under More. On a wide screen, what residents see is beside the form and changes while typing. On a phone it is under it.
- **New.** The bell of a member has a number at its corner, in the blue of what waits. For an admin it is at the end of Notifications, and on a phone also on More. A new stub has a blue edge of 4px on the left and the word **New** above its title. Opening the list clears the number. The marks stay until the list is opened again.
- **Money.** News about payments is in the same list. The title is what it is about, the line is the amount, and the stamp says what happened: Approved, Rejected, Reversed, Sent or Overdue. Why a payment was rejected is on its own page, so the list does not say it.

### Announcements (the notice board)

Mark chose this look from samples on January 1, 2027 (`add-announcements`, Look A).

- **The list of members and guards.** Each post is a sheet of its own, 16 apart, and the whole sheet is the link. At the top left is the day it was posted as a calendar leaf. Beside it are small capitals, **HOA office** or the marks below, and the title at 18 / 800. Under them is the start of the text, three lines at most, then the photo from edge to edge if there is one, and a foot over a hairline with "Posted" or "Edited" and the day on the left and **Read** with an arrow on the right. Two columns from 760px.
- **Pinned.** The pinned post is first, as a yellow note (`--color-note`) with the slip shadow and a round red pin at the top in the middle. Its mark is a small pin and **Pinned**. There is one at most.
- **New.** A 4px edge in the blue of what waits on the left, and **New** in that blue in place of "HOA office". A line above the list says how many are new. The News tab has the number at the corner of its icon, as on the bell. The marks stay while the list is open, and are gone the next time.
- **Important.** The word **Important** in the red of a problem beside the other marks. Nothing else is red: the sheet stays white, or yellow when pinned.
- **One post.** A letter on one sheet: the leaf, the marks and the title, the text at 16 with its line breaks kept, the photo from edge to edge, and under a dashed line who it is from, when it was posted, edited, and until when it shows. A web address in the text is text. Under the letter is **Questions?** with the HOA office row. There is nothing to answer with.
- **A photo that does not load.** A tinted box of the same shape says so, with **Try the photo again** in the opened post. The title and the text stay.
- **The list of admins.** The same sheets without the text. Under the title are chips in small capitals with a 1px ink line: **Pinned** on yellow, **Everyone** or **Residents only**, **Important · emailed**, **Photo**, **Edited**. Then the count: a track of 8 high with a Pine fill and "84 of 120 have seen it". The foot has who posted it and until when it shows. **Showing now** and **Ended** are index tabs.
- **One post for an admin.** The letter as readers see it, and a sheet **About this post** with lines on dots (who sees it, Important, posted by, shown until, seen by) and four buttons in two rows: pin, edit, end, and delete in red. Delete asks first.
- **The form.** Two sheets, **What you want to say** and **How it goes out**. Who sees it is a list of two choices with how many people each reaches. Important is a box with a 1px ink line, a sentence and a switch, and says how many of the 3 are left today. The end date is a date field with a quiet button to take it off. A yellow note says **Do not name residents.** The main button asks once, "Post this to 112 people now?", before anything goes out.
- **Some phases or blocks.** Mark chose this look from samples on January 2, 2027 (`add-posts-for-phases-and-blocks`, Look A: the list is in the form). The third choice opens the list under it. Each phase is a box with a 1.5px line: a tick box of 24, the name at 16 / 700 with the number of residents under it, and **Blocks** with an arrow at the right. Pressing it shows the blocks as tiles of at least 52 high, 4 in a row and 6 from 760px. A picked tile is filled with Pine. A phase with only some blocks picked has a dash in its box and names them. A village without phases shows the tiles at once. Under the list is **Guards see it too** with a switch that starts off, and over an ink line **Reaches** with the number of residents. The question before posting names the places.
- **Who it is for.** Under the title, a small pin and "For Phase 1, Block 5 and Phase 2" in Pine at 14 / 700. A card names the first three and how many more there are. The opened post names all. A block stays on the same line as its number. Admins have the chip **Guards too** when guards see it, and "Not counted" in place of the track when fewer than 5 residents live there.
- **See it first.** Mark chose this from samples on January 2, 2027 (`announcement-preview-and-search`). A secondary button over the main one of a new post. It opens over the whole screen: **Close** and "What residents will see" on Pine, and under them on paper the post itself, as a card (**On the list**) or as a letter (**When opened**). A line at the end says "Nothing is posted yet."
- **Searching.** The field "Search announcements" stands over the list, for readers and admins, once there is a post. While something is typed, the line over the list of readers is "2 with “water”." With no match there is one line.
- **Stopping the emails.** The page of the link in an email is outside the app: the name of the HOA in small capitals, one question at 28 / 800, two sentences and one main button, in a column of at most 420 wide on paper. Once stopped it says so, with a secondary link into the app. On the Account page it is a row **Important announcements** with a switch, under **Emails**.
- **The email.** Plain text, like the other emails of the app: the title, the first 300 characters, a link to the post, and the link that stops these emails.
- Only tokens of the theme are used. Nothing here has a color, size or time of its own.

### A picture before it is sent

Mark chose this look from samples on January 2, 2027 (`add-photo-preview`).

- **The preview.** In place of the dashed box, a box with a 1.5px line. At the top a tint tray with the picture as a print: a white edge of 7, turned by 1.4 degrees, with the shadow of something that lies on top. All of the picture shows, at most 270 high. At its corner is a round white button with two arrows for **See it larger**. Under it the name at 14 / 700 and the size with "not sent yet". Over an ink line at the bottom are **Change** and **Remove** with their icons, and **Crop** first where that is possible. A PDF is a white paper with a folded corner and a Pine label.
- **Larger.** The picture over the whole screen on Pine, with **Close** at the top left.
- **Made smaller.** A large photo of a receipt is made smaller on the phone. Under its name and new size is one line: "Made smaller for you. It was 12.3 MB."
- **Crop.** The same Pine screen with **Cancel**. The frame has a white line and lines on the thirds, and what is outside it is darker. At the bottom on paper are three tiles, **Whole**, **Wide** and **Square**, one line on what the shape is for, the zoom slider and the main button **Use this photo**. The place of the slider stays free with Whole, so that the photo does not jump.

### Photos that open larger

Mark chose this from samples on January 2, 2027 (`clearer-photos`). The photo of an opened announcement and of a place on the map fills its place as before, and has the round white button with two arrows at its corner. A member's own receipt lies on the tray as a print. All of them open over the whole screen on Pine with **Close**, and a press there zooms in on the place that was pressed.

### Fewer mistakes with payments and forms

Mark chose these looks from samples on January 2, 2027 (`prevent-lost-work-and-typos`).

- **A receipt.** The same tray and print as the preview, over **Download photo**. Larger, it stands on Pine, and on paper under it is "What the member typed": amount, date paid and reference, with the values in the mono font. On a computer these are in one row.
- **Copy.** Each number stands in a box with a 1.5px line: the words of the HOA at the top, the number under them in the mono font, and **Copy** with its icon at the right. After pressing, the button is green with a check and "Copied" for a moment. Lines without a number are text.
- **Leaving.** A white sheet from the bottom of a phone, in the middle on a computer. "Leave this payment?", one line on what is lost, **Stay here** as the main button and **Leave** in red under it.

### Finding a person

Mark chose this from samples on January 2, 2027 (`find-members`). On **Residents** and **Removed**, the field "Find a person" stands over the list, as the search of the Lots page does, with "Name or lot" as its hint. The list changes while someone types, and keeps its headings. With no match there is one line: "Nobody here matches “ana”."

### Phone notifications and the Home Screen

Mark chose the look of the Account page from samples on January 2, 2027 (`add-phone-notifications`), and the full pages later that day (`add-home-screen-guide`).

- **A page that asks one thing.** It takes the whole screen in place of the first page after sign-in, on paper with no sheet and no menu. At the top a drawing 328 by 168 in Pine lines: a phone with the app on its Home Screen, or with a notification wider than the phone. Under it the question at 28 / 800, then what it is about, and at the bottom the main button over "Not now", within reach of a thumb. On a wide screen it is a column of 472 in the middle, and the buttons come right after the text.
- **Notifications** ("Know right away"). A line for each kind of news, with its icon on a white circle, and a small line about the locked screen.
- **The Home Screen.** On an iPhone a red-edged slip that starts with "Without it, no notifications." Android has no slip, because there it is not true.
- **Where to press on an iPhone.** "Add it in three steps" under small mono capitals, then a white sheet with three rows: the number on a Pine circle, what to press with the words of the iPhone in bold, and how that button looks on a tint square. An arrow with "Start here" stands at the edge of the screen where the first button is, and moves three times.
- **On the Account page.** A group "Notifications" above "Emails". First this phone with its switch. Then "What to tell you about" in small mono capitals, and a row with an icon and a switch for each group. Last "Turn off everywhere" with an arrow, which asks first. In a browser on an iPhone it has a red-edged slip and the main button "Show me how" in place of the switch.
- **Off and blocked.** The circle of what is off is dashed and empty. A phone that does not allow notifications has no switch. It has the crossed bell and a red-edged slip that starts with "Blocked." and says where to allow them.

### Day bar and the way of a visitor

- Day bar: a calendar leaf with the month and the day, the name of the day with the number of visits under it, and an arrow at each side. The leaf opens the calendar.
- Way: a line down the left with a dot at each gate, open for in, filled for out, red for refused. The time is in DM Mono at the right.
- A visit from paper is written on a sheet with the double red margin line of a logbook.

### Note, warning and done

- Note: a yellow slip. Background `#FFF4BF`, padding 12 14, 14 / 1.45, `rotate(-.6deg)`, slip shadow. Starts with the word "Note." in bold.
- Warning: background `#FBE3DA`, 4px `#A33A1E` left edge, `rotate(.4deg)`. Starts with "Check." in bold red.
- Done: something worked. Background `#E2E8DC`, 4px `#1F6B3A` left edge, `rotate(.4deg)`. Starts with "Done." in bold green. It sits beside the button. When its form closes or the page changes, it lies on top of the page for 8 seconds with a Close button: at the top on a phone, at the bottom right from 760px.

### Full-screen state

A round stamp: 96 circle, 3px border in the status color, a second 1.5px outline 4px outside it, `rotate(-8deg)`, opacity .9, icon 44. Then the title at 30 / 800, -.02em, centered.

| When | Stamp | What it says |
| --- | --- | --- |
| No connection | Crossed-out signal, muted | No connection, with Try again |
| The server is starting | Clock, waiting blue | Still starting up. It asks again by itself, so there is no button |
| Wrong address | Pin with a question mark, waiting blue | Page not found, with a way to the first page |
| A page broke | Triangle, overdue red | This page stopped working, with Open it again |

Tabs and the side menu stay where they are, so there is always a way on. When nothing on a page could load, the page says it once under its title. When only a part could not, it is a warning slip in the place of that part.

### Opening screen

Pine, with a white gate of 144 by 144 in the middle: two leaves that swing on their outer edge. No name and no letter, because the name of the app is not decided. After 5 seconds one line comes in near the bottom: "Still starting up. This can take a minute." It is drawn in `apps/web/index.html`, before anything else has loaded.

### Google button

Mark chose this from a sample on January 2, 2027 (`recognizable-google-button`). "Sign in with Google" and "Continue with Google" are secondary buttons with Google's own logo at 20 before the words. The line (`#747775`) and the words (`#1f1f1f`) have the colors of Google's branding rules, and are the only ones in the app that are not tokens of the theme. The font stays ours. After a press the logo makes room for the turning circle, and the button says "Opening Google".

### App icon

Mark chose it on January 1, 2027, from a page of samples. Eight homes in one gold line, joined around a shared middle, on Pine. No letter, because the name of the app is not decided. The light and the shade are lighter and darker shades of Pine and gold, and are for the icon only.

- The drawing is `docs/design/icon/app-icon.svg`. The files in `apps/web/public/icons/` are made from it.
- In a browser tab it is `apps/web/public/favicon.svg`: six homes and thicker lines, so that it stays clear at 16 by 16.
- The maskable one is 88% as large, so that a round mask cuts nothing off. It and the one for iPhone fill the whole square. The other two have round corners.

### Ticket (the pass)

- Top part: Pine, 13px top corners, padding 16 18 18. A row with GATE PASS (11 / 800, .18em, gold) and the village name (DM Mono 11, white at 85%). Visitor name at 35 / 800 white. One line at 14, white at 85%. Then three fields (Date, Time, People): DM Mono 10 gold label, value 18 / 800 white.
- Perforation: 2px dashed manila line with a 22px manila circle punched at each end.
- Bottom part: white, 13px bottom corners, padding 16 18. QR 140 at the left. At the right the backup code (DM Mono 20 / 500, two lines) and a medium VALID stamp.
- The whole ticket has the ticket shadow and a 4px side margin.
- While a pass is being made, its top part stands above the form and fills in with what is typed.
- Under the finished ticket, a row for each thing to open: The visit, See what the visitor sees, Change or cancel. The share button is the only button on the page.
- In the list, the pass that comes next is a small ticket under "Next to come", or "Here now" once the visitor is in. The others are gate stubs under "Later".

### A pass for household staff

- Type tile over the whole width of the grid, with a line under the label at the size of a caption.
- Two steps: "The person", "The days". No people, plate number or note.
- Days: seven boxes of the same width, 4 apart, the height of a button, `Sun` to `Sat` at 700 in the size of a caption. Picked: Pine with white. From and To beside each other. How long: three tabs.
- On the ticket: seven letters in boxes of 28 above the times. A work day is a white box with a Pine letter. The words beside it say the same, such as "Mon to Sat".
- At the gate the same boxes on white, work days in Pine, with a line under today.
- Its page has "Days they came" and "Pause or stop". Stop asks first. Pause does not, because it can be turned on again.
- In the list they come after the visitors, and are never "Next to come".

### Several HOAs

Only for someone who is in two or more. With one HOA there is no bar, and a page looks as it always did.

- The bar: Pine, 64 high, over every page on a phone. It is one button that opens the list. The name at 15.5 / 800 with an arrow down, and under it the role and the lot at 13 in `--color-tint`. On a wide screen it stands at the top of the side menu, in place of the role and the name.
- The plate: the initials of the HOA at 15.5 / 800 in a square of 42 with a 2px edge, corners 4, and two screws of 3 in the top corners. White for the HOA that is open. At the right end of the bar is the plate of another one, 36 and only an outline, with the number of new things in blue on a white pill.
- The initials of the person are in the same bar, at its end, so there is one bar and not two.
- The list: a sheet on manila with top corners of 14 and a handle, which rises from below on a phone. One card of at least 76 for each HOA. The open one is Pine with the stamp OPEN, the others are white with an arrow, and one that waits has a dashed edge and the blue stamp WAITING.
- After changing, the slip "Done. You are in Riverside Homes now, as a resident." lies under the bar, and goes by itself.
- A page does not repeat the name of the HOA or the lot above its title.

### Map

Ground `#E4DCC6`, roads white, lots white with a 1px `#8C8672` outline, your lot Pine with a white number, route a dotted Pine line (4 wide, round dots 7 apart), places `#E2E8DC` with a Pine outline.

The published map:

- It takes all the height and width that is left on the page. What belongs to it lies on it with 12 around: the search (white, 48 high, 1px `#8C8672`) at the top, and a white sheet with a Close cross for the open lot or place. On a phone the sheet is at the bottom, at most 62% of the map. From 700px of map they are one column of 324 at the left.
- At the right, buttons of 44 on white: full screen, + and − as one, and "Where am I", which is blue while the dot shows. Where the height is too small they stand side by side. On a phone or a tablet + and − are not in sight (`no-zoom-buttons-on-phones`, asked for by Mark on January 2, 2027): fingers zoom, and a screen reader or a keyboard still finds the buttons.
- At the bottom left, white pills of 44 with an icon and words: "My home" and "Whole village", or "Whole way".
- The person who looks is a dot in the blue of "Waiting", with a light circle as large as the position may be off.
- A place whose icon would lie over another one is a dot of 18. Gates keep their icons first.
- The credits close after three seconds to a button of their own at the bottom right.

The page that edits the map:

- The map fills the page and never changes its size. A bar of the desk color is above it: the way back and Publish, the title at 17 / 800 with whether the work is saved, Undo and Versions. On a phone the buttons are one line with fewer words on them, and the title is under it.
- Tools: icon 20 over a 12 / 600 label, two lines of four under the map. When the map has 760px or more, a white palette of 154 at its left, one under the other. The tool in hand has a Pine block that slides to it. Nothing else moves.
- The next step is a yellow slip on the map: "Step 1 of 3" muted, and the step at 600. No other steps.
- How the numbers of a block go: three choices side by side, each a small block of six numbered lots over a 14 / 600 label. The picked one is Pine, and its lots stay manila.
- Copying a lot: a Pine circle of 32 with a white + and a 2px white ring in the middle of each free side, where the copy lands. What takes a tap is 44. The map comes closer until no two are under one finger.
- How far the map is: the number of lots at 18 / 800 over a bar of 10 high in the green of "Paid" on manila, and one such bar for each block under its name. A finished block says "All on the map" in that green.
- What has to be fixed: a white button with a red edge on the map, such as "2 to fix".
- What is open is a white sheet with a Close cross. On a phone it rises over the tools, at most 62% of the map. Wide: 288 at the right, and the buttons of the map move beside it.
- On a phone, the buttons for what is being drawn take the place of the tools.

### Wide screens

- Side menu: `#E4DCC6` background, no rule. It is as high as the window and stays there while the page scrolls, so the name of who is signed in and Sign out at its end are always in view.
- Organisation block: role as a Pine kicker above the name at 20 / 800.
- Menu item: at least 44 tall, padding 0 12, 14.5 / 600, icon 20. Selected: white background with `0 1px 3px rgba(40,30,10,.18)`, weight 800, like a tab lifted from the folder. Count: DM Mono 13 at the right, muted, `#A33A1E` on the selected item.
- Page title: 36 / 800, -.02em. Summary 15 muted.
- Table: one sheet. Header cells 10.5 / 800 uppercase .14em muted, padding 12 9 8, 2px ink rule below. Body cells 13.5, padding 11 9, dotted rule below.

## The public pages

The home page at `/`, the privacy policy and the terms are for people who do not use the app yet. They have a look of their own, called the evening look, and the app itself never uses it. Its tokens are in [tokens/evening.css](tokens/evening.css), beside the Paper pass tokens, and change none of them. The texts of all three pages belong to the Product Owner, who changes them on the screen App and pages.

- **Colour.** Dark parts are the evening greens, `--evening-night` down to `--evening-deep`. Light parts are the manila of the desk, `--color-bg`, with ink text. Gold is only for small labels, the numbers of steps and the thin line at the top that shows how far the page is scrolled.
- **Type.** Headings are Instrument Serif (`--font-serif`), with slanted words for stress. Text and labels stay Archivo. The clock of the visitors part and the row of words use Archivo with its width axis (`--font-wide`).
- **Name and menu.** The name of the app and the word Menu float over the page, with no bar behind them. They are white over a dark part and ink over a light one. The menu opens as a rounded dark panel with the six parts of the page and Sign in.
- **Buttons.** One pill, white on a dark part, and beside it a text link with an arrow.
- **Photos.** Real photos only, never drawn people. Where they come from is in [public-pages-photos.md](public-pages-photos.md). Every photo has words for people who cannot see it.
- **The village.** A small village in 3D, at night, that the scroll flies through: from above, to the gate, to one door. A device that cannot draw it gets a flat drawing of lots with the way from the gate to one lot, and the same texts. A device that draws 3D too slowly gets the same flight as a film of 128 pictures, without the drag to look around. After a change to the village, draw the film again with `e2e/record-village.mjs`.
- **Motion.** The page is the one place in the product where scrolling moves things: photos open and gather, parts are held while their steps change, the clock counts. Someone who asked their device for less motion gets every part as a plain page, with no motion code loaded at all.
- **Phone first.** Under 760px every part is one column, the held parts stay, and taps are at least 44 high.

The policy and the terms are one reading column on manila under a short evening head: the name, Sign in, the title and the day they are in effect from. Parts are numbered. A line that starts with a dash is a dot in a list, and one that starts with `=` is a row with a name and its text.

The times of the home page's transitions are written in its style sheet as they were approved on the sample, not as time tokens. That is a known difference from the rule for the app's own screens.

## Screens with their own layout

| Page | What is special |
| --- | --- |
| `M04-Home.html` | Date header, the statement of dues with a torn edge and a DUE stamp, then today's gate stubs. |
| `M06-Bills.html` | Statement of account with the pay button on the sheet, index tabs, bill rows with leaders and stamps. |
| `M09-Passes.html` | Passes as stubs. |
| `M11-PassReady.html` | The ticket. |
| `V01-VisitorPass.html` | The ticket as the visitor sees it, with the route map. |

## Do and don't

- Do keep sheets white and the desk manila. Never put text straight on manila in a status color.
- Do turn stamps and note slips a few degrees. Keep everything else straight.
- Don't round a sheet. Only the ticket and the index tabs have round corners.
- Don't use gold on white or manila. It is for small labels on Pine and ink.
- Don't stack shadows. One sheet, one shadow.
