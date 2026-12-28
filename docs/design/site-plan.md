# Direction 1: Site plan

The app looks like the surveyor's drawing of the village: a title block, ruled panels, mono labels, lot numbers. The one thing only an HOA app has is the map of its own lots, so the map is the face of the app.

![Site plan: Home, Bills, Pass ready and the guard's Valid result](images/site-plan.png)

![Site plan: admin dashboard on a wide screen](images/site-plan-admin.png)

All screens: [phone](images/site-plan-all-phone.png), [wide](images/site-plan-all-desktop.png). Pages: `reference/site-plan/`. Tokens: [tokens/site-plan.css](tokens/site-plan.css).

## The idea in five lines

1. Everything sits on ruled paper. Panels have a 1px ink border and square corners. No shadows, no rounded cards.
2. Labels are small mono capitals. Values are bold condensed type. A label always sits above its value, like a cell in a drawing's title block.
3. Numbers that count things are zero-padded to two digits (`02`, `14`, `05`).
4. Status is an outlined tag, like a stamp on a drawing. Never a filled pill.
5. The map carries a drafting grid, a north arrow and a brass dashed route.

## Fonts

| Use | Family | Weights | Source |
| --- | --- | --- | --- |
| Everything except labels | **Barlow Semi Condensed** | 400, 500, 600, 700 | Google Fonts |
| Labels, tags, codes, map text | **IBM Plex Mono** | 400, 500, 600 | Google Fonts |

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
```

```css
body { font-family: 'Barlow Semi Condensed', system-ui, sans-serif; font-size: 16px; color: #1B211D; }
.mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; }
```

Base size is 16px. Barlow Semi Condensed is narrow, so it is set one step larger than a normal sans would be.

## Type scale

| Role | Font | Size | Weight | Line height | Letter spacing | Case |
| --- | --- | --- | --- | --- | --- | --- |
| `label` | IBM Plex Mono | 10.5px | 500 | 1.3 | .12em | UPPERCASE |
| `label-small` | IBM Plex Mono | 9.5px | 400 | 1.3 | .12em | UPPERCASE |
| `tag` | IBM Plex Mono | 10.5px | 600 | 1 | .06em | UPPERCASE |
| `caption` | Barlow Semi Condensed | 13px | 400 | 1.45 | 0 | as written |
| `body-small` | Barlow Semi Condensed | 14px | 400 | 1.45 | 0 | as written |
| `body` | Barlow Semi Condensed | 16px | 400 | 1.45 | 0 | as written |
| `button` | Barlow Semi Condensed | 15px | 600 | 1 | 0 | as written |
| `row-title` | Barlow Semi Condensed | 16px | 700 | 1.25 | 0 | as written |
| `bar-title` | Barlow Semi Condensed | 17px | 700 | 1.2 | .08em | UPPERCASE |
| `cell-value` | Barlow Semi Condensed | 20px | 700 | 1.2 | 0 | as written |
| `code` | IBM Plex Mono | 23px | 600 | 1.15 | 0 | as written |
| `banner-title` | Barlow Semi Condensed | 27px | 700 | 1.05 | .05em | UPPERCASE |
| `state-title` | Barlow Semi Condensed | 28px | 700 | 1.2 | .05em | as written |
| `page-title` | Barlow Semi Condensed | 30px | 700 | 1.05 | .05em | UPPERCASE |
| `amount` | Barlow Semi Condensed | 40px | 700 | 1.05 | 0 | as written |
| `count` | Barlow Semi Condensed | 44px | 700 | 1 | 0 | as written |

Amounts and counts use `font-variant-numeric: tabular-nums`.

## Colors

| Token | Value | Used for |
| --- | --- | --- |
| `--color-brand` | `#173B2D` | Pine. Main buttons, links, active tab, your lot on the map, title text in the top bar. |
| `--color-ink` | `#1B211D` | Body text and every structural rule and border. |
| `--color-muted` | `#5E6259` | Helper text and mono labels. |
| `--color-bg` | `#F7F4EC` | Page background (cream). |
| `--color-surface` | `#FBF9F2` | Panels, top bar, bottom tabs, inputs, lots on the map (paper). |
| `--color-hairline` | `#D5CFBF` | Light rule between rows inside a panel. |
| `--color-control-border` | `#6F6E64` | Border of a secondary button. |
| `--color-tint` | `#E4EADF` | Clubhouse and other places on the map. |
| `--color-map-ground` | `#EFEBDD` | Map background under the drafting grid. |
| `--color-map-road` | `#FFFFFF` | Roads on the map. |
| `--color-route` | `#8A6A1F` | Brass. The dashed route line on the map only. |
| `--color-on-brand` | `#FFFFFF` | Text on Pine, on ink and on status fills. |
| `--color-on-dark-muted` | `#C9C9C4` | Sub line in the dark guard top bar. |

Status colors are in [foundations.md](foundations.md#status-colors).

Measured contrast: ink on cream 14.9 : 1, muted on cream 5.7 : 1, Pine on cream 11.2 : 1, white on Pine 12.4 : 1, white on ink 16.4 : 1. Status text on cream: paid 5.9, review 5.0, overdue 6.0, waiting 7.3. White on the green and red result fills: 6.5 and 6.6. The brass route is 4.2 : 1 on the map ground, so it is used for the line only, never for text.

## Shape

| Thing | Value |
| --- | --- |
| Panel corners | 0 |
| Button corners | 4px |
| Input corners | 0 |
| Checkbox, small marks | 2px |
| Structural rule (under the top bar, around the title block, side menu edge) | 1.5px solid `#1B211D` |
| Panel border | 1px solid `#1B211D` |
| Rule between rows | 1px solid `#D5CFBF` |
| Shadows | none |

## Components

Sizes are in px. "Surface" is `#FBF9F2`, "ink" is `#1B211D`, "muted" is `#5E6259`, "hairline" is `#D5CFBF`.

### Top bar

- At least 60 tall, padding 8 16, surface background, 1.5px ink rule below.
- Title: 17 / 700, uppercase, letter spacing .08em, Pine.
- Sub line under the title: mono 10, uppercase, .12em, muted.
- Back: `back` icon 24 in a 44 × 44 area, ink, pulled 10px to the left.
- Guard screens: ink background, white title, sub line `#C9C9C4`.
- Home is different: 48 tall, village name 15 / 700 at .1em in Pine, bell at the right.

### Panel

Surface background, 1px ink border, square, 16 padding, 8 gap between children.

### Section label

Mono 10.5 / 500, uppercase, .12em, muted. Sits above a group, with an optional "See all" link (14 / 700, Pine) at the right.

### Buttons

| Kind | Background | Text | Border |
| --- | --- | --- | --- |
| Main | Pine | white | 1px Pine |
| Secondary | surface | ink | 1px `#6F6E64` |
| Destructive | surface | `#9A3B12` | 1px `#E2B9A6` |
| Plain | none | Pine | none |

All: at least 48 tall (52 for the one main action on Home, 40 in wide-screen page actions and table rows), padding 0 16, 4px corners, 15 / 600 (14 at the 40 size), icon 20 with an 8 gap. Full width on a phone, as wide as the label on a wide screen.

Inline action link ("Pay dues", "Change pass"): 16 / 700, Pine, no underline, 2px bottom border in the same color. Destructive version in `#A33A1E`.

### Status tag

22 tall, padding 0 7, 1.5px border in the status color, no fill, square. Text mono 10.5 / 600, uppercase, .06em, in the status color. Icon 12 at the left with a 5 gap (check, clock or warning by status; none for information and neutral).

### Details (label and value)

A two-column grid with a 16 column gap. Each cell: 8 padding top and bottom, hairline on top; label mono 9.5 uppercase .12em muted; value 16 / 700. The grid ends with a hairline.

### Title block

A row of cells that spans the full width, used under the map on Home and at the top of a pass or of Bills.

- Row: surface background, 1px ink rule below (1.5px under the last row).
- Cell: padding 8 12, 1px ink rule between cells. Label mono 9.5 uppercase .12em muted. Value 20 / 700, or mono 17 / 600 for a number.
- Large version (Balance and Credit on Bills): padding 10 14 12, value 30 / 700, tabular numbers.

### Form field

- Label: mono 10, uppercase, .12em, muted, 5 above the control.
- Control: 46 tall, 1px ink border, square, padding 0 12, 16px text, surface background. Text area 72 tall with 10 12 padding.
- Hint: 13, muted, under the control.
- Select: the same box with a chevron 14px from the right edge.

### Two-way switch (Bills / Payments, Active / History)

A row with a 1px ink border. Cells 40 tall, 14 / 700, uppercase, .05em, 1px ink rule between cells. Selected: Pine background, white text. Not selected: surface background, ink text.

### List rows

- Simple row: title 15 / 600, second line 13 muted, optional tag at the right, 12 padding, hairline on top.
- Gate log row: a 66-wide mono column (time 11 muted, then IN or OUT in ink bold), then name 17 / 700 with a 14 muted line, then a tag. 9 padding, hairline on top.
- Ledger row (Bills): title 16.5 / 700 with a mono 10.5 uppercase line under it, amount mono 14 / 600, then a tag in a 68-wide column.
- Notification: a 34 × 34 square with a 1.5px border in the status color and an 18 icon, title 16 / 700, line 13.5 muted, a 9px Pine square when unread.

### Bottom tabs

64 tall, surface background, 1px ink rule above. Each tab: icon 20 over a 12px label, 3 gap. Selected: 3px Pine rule on the top edge, Pine, 700. Others: muted, 500.

### Count tile (dashboards)

Surface background, 1px ink border, padding 12 14. Label mono 9.5 on top. Below it the count at 44 / 700, zero-padded to two digits, with a "Review" tag at the right, bottom-aligned.

### Result at the gate

Full width, 18 16 padding, background `#1F6B3A` (good) or `#A33A1E` (problem), 1.5px ink rule below. Icon 38 white, title 27 / 700 uppercase .05em white, sub line mono 11 uppercase white.

### Note and warning

- Note: 1px ink border with a 5px Pine left edge, surface background, padding 10 12. The word NOTE in mono 10 Pine, then the text at 14 / 1.45.
- Warning: the same with `#A33A1E` for the border and the left edge, and the word CHECK.

### Full-screen state (Request sent, Verify your email, No connection)

An 88 × 88 square with a 2px border in the status color and a second 1px outline 5px outside it, holding a 40 icon. Then the title at 28 / 700, .05em, centered, and a 15 muted paragraph, centered.

### Pass and QR

QR code on white with 8 padding and a 1.5px ink border. Beside it: label BACKUP CODE, then the code in mono 23 / 600 on two lines, then a 14 muted line. Above it a two-row title block (Visitor, Type, Valid, People).

### Map

- Ground `#EFEBDD` with a drafting grid: lines every 20px, .4 wide, Pine at 10% opacity.
- Roads white. Street names mono 9, muted.
- Lots: surface fill, 1px Pine outline, 2px corners, number 10 / 600 centered.
- Your lot or the selected lot: Pine fill, white number, with a square Pine label ("Your home", 9 / 700 white) above it.
- Route: brass `#8A6A1F`, 2.5 wide, dashes 5 on 4 off, round ends.
- North arrow: a small Pine arrowhead with the letter N.
- Gate: a 9-radius ink circle with a white G, and its name in 9 / 600.
- Places (Clubhouse): fill `#E4EADF`, Pine outline.

### Wide screens

- Side menu: surface background, 1.5px ink rule at the right.
- Organisation block: 1.5px ink border, padding 10 12. Role in mono 9.5 above the name at 17 / 700, uppercase, .06em, Pine.
- Menu item: at least 44 tall, padding 0 12, 15 / 600, icon 20, hairline below. Selected: Pine background, white text. Count: mono 12 / 600, zero-padded, in a 22-tall box with a 1px ink border (surface box with Pine text when selected).
- Page title: 30 / 700, uppercase, .05em. Summary under it: mono 11, uppercase, .12em, muted.
- Table: surface background, 1px ink border. Header cells mono 10.5 / 500 uppercase .12em muted, padding 10 12, 1px ink rule below. Body cells 14, padding 12, hairline below.

## Screens with their own layout

Most screens are the shared structure drawn with the components above. Four were laid out by hand for this direction, and are the best pages to study first:

| Page | What is special |
| --- | --- |
| `M04-Home.html` | The map crop at the top with the route to your lot, a title block (Resident, Phase, Lot), the dues amount at 40px with its tag and a Pay dues link, then the gate log. The main button is fixed above the tabs. |
| `M06-Bills.html` | Balance and Credit as a large title block, then a ledger with mono dates and amounts. |
| `M11-PassReady.html` | Title block for the pass, QR beside the backup code, a visit log with mono labels. |
| `V01-VisitorPass.html` | The same pass for the visitor, with the route map running edge to edge. |

## Do and don't

- Do keep every corner square except buttons (4px).
- Do put a mono label above every value.
- Don't fill a status tag. Don't use Pine for a status.
- Don't add shadows or tinted icon circles.
- Don't set long sentences in uppercase. Uppercase is for titles of one to four words and for labels.
