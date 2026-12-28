# Direction 3: Plain talk

The app says things the way a neighbour would. "Ana, you owe ₱1,500 by Dec 15." Very large type, full sentences, no boxes. It is the easiest of the three to read at arm's length and for people who do not use many apps.

![Plain talk: Home, Bills, Pass ready and the guard's Valid result](images/plain-talk.png)

![Plain talk: admin dashboard on a wide screen](images/plain-talk-admin.png)

All screens: [phone](images/plain-talk-all-phone.png), [wide](images/plain-talk-all-desktop.png). Pages: `reference/plain-talk/`. Tokens: [tokens/plain-talk.css](tokens/plain-talk.css).

## The idea in five lines

1. The most important fact on a screen is a sentence in very large type.
2. There are no panels. Sections are separated by a thin rule and by space.
3. Status is a word in the status color with a small square beside it. No tag, no outline, no icon.
4. Buttons are black pills. The one main action is a tall pill with its label at the left and a gold icon at the right.
5. Pine is used as a solid block behind the headline on Home and Bills, and behind the QR code.

## Fonts

| Use | Family | Weights | Source |
| --- | --- | --- | --- |
| Everything | **Bricolage Grotesque** (variable, optical size 12 to 96) | 400, 500, 600, 700, 800 | Google Fonts |

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700;12..96,800&display=swap" rel="stylesheet">
```

```css
body { font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-size: 16px; color: #1B211D; }
```

One family, no mono. Leave `font-optical-sizing` on `auto` so the large sizes get the display cut. Codes are set in the same family with wide letter spacing (.16em).

## Type scale

| Role | Font | Size | Weight | Line height | Letter spacing | Case |
| --- | --- | --- | --- | --- | --- | --- |
| `caption` | Bricolage Grotesque | 13.5px | 400 | 1.4 | 0 | as written |
| `status` | Bricolage Grotesque | 14px | 700 | 1.2 | 0 | as written |
| `body-small` | Bricolage Grotesque | 14px | 400 | 1.45 | 0 | as written |
| `table-cell` | Bricolage Grotesque | 15.5px | 400 | 1.4 | 0 | as written |
| `field-label` | Bricolage Grotesque | 15.5px | 700 | 1.3 | 0 | as written |
| `body` | Bricolage Grotesque | 16px | 400 | 1.4 | 0 | as written |
| `button` | Bricolage Grotesque | 16px | 700 | 1 | 0 | as written |
| `row-title` | Bricolage Grotesque | 17.5px | 700 | 1.25 | 0 | as written |
| `sentence-row` | Bricolage Grotesque | 18px | 400 | 1.3 | 0 | as written |
| `value` | Bricolage Grotesque | 19px | 700 | 1.25 | 0 | as written |
| `tab` | Bricolage Grotesque | 19px | 800 | 1.2 | 0 | as written |
| `main-button` | Bricolage Grotesque | 20px | 700 | 1 | 0 | as written |
| `section-title` | Bricolage Grotesque | 21px | 800 | 1.15 | -.01em | as written |
| `bar-title` | Bricolage Grotesque | 30px | 800 | 1.05 | -.03em | as written |
| `banner-title` | Bricolage Grotesque | 42px | 800 | 0.98 | -.03em | as written |
| `state-title` | Bricolage Grotesque | 44px | 800 | 1 | -.03em | as written |
| `page-title` | Bricolage Grotesque | 48px | 800 | 0.98 | -.03em | as written |
| `headline` | Bricolage Grotesque | 50px | 800 | 0.98 | -.03em | as written |
| `count` | Bricolage Grotesque | 60px | 800 | 0.95 | -.04em | as written |

Large sizes use weight 800, letter spacing -.03em and a line height near 1. Nothing is set in uppercase.

## Colors

| Token | Value | Used for |
| --- | --- | --- |
| `--color-brand` | `#173B2D` | Pine. The hero block, links, the QR block, names in headlines. |
| `--color-ink` | `#1B211D` | Body text, pill buttons, heavy rules, the guard top bar. |
| `--color-muted` | `#5E6259` | Helper text and idle tabs. |
| `--color-bg` | `#F7F4EC` | Page background (cream). There are no panels. |
| `--color-surface` | `#FFFDF8` | Inputs, secondary buttons, bottom tabs. |
| `--color-rule` | `#D5CFBF` | The 1.5px rule between sections and rows. |
| `--color-control-border` | `#A8A493` | Border of inputs and secondary buttons. |
| `--color-gold` | `#E3BE62` | Amounts and underlines on Pine, icons on ink. Never on cream. |
| `--color-neutral-dot` | `#9A9A92` | Square beside a finished, neutral item. |
| `--color-tint` | `#E4EADF` | Clubhouse and other places on the map. |
| `--color-on-brand` | `#FFFFFF` | Text on Pine, on ink and on status fills. |

Status colors are in [foundations.md](foundations.md#status-colors).

Measured contrast: ink on cream 14.9 : 1, muted on cream 5.7 : 1, Pine on cream 11.2 : 1, white on Pine 12.4 : 1, white on ink 16.4 : 1, gold on Pine 6.9 : 1, gold on ink 9.2 : 1. Status words on cream: paid 5.9, review 5.0, overdue 6.0, waiting 7.3. White on the green and red result fills: 6.5 and 6.6.

## Shape

| Thing | Value |
| --- | --- |
| Buttons | Full pill (radius is half the height) |
| Inputs | 15px corners |
| Blocks that stay boxed (per-person ID check, QR block) | 18px, and 28px for the QR block |
| Section and row rule | 1.5px solid `#D5CFBF` |
| Heavy rule (table header) | 2px solid `#1B211D` |
| Rule above a count | 3px solid `#1B211D` |
| Selected tab underline | 3px solid `#1B211D` (2.5px in the bottom tabs) |
| Status square | 9 × 9px in a status word, 10 × 10px beside a row |
| Shadows | none |

## Components

Sizes are in px. "Ink" is `#1B211D`, "muted" is `#5E6259`, "rule" is `#D5CFBF`, "gold" is `#E3BE62`.

### Top bar

- At least 64 tall, padding 10 16 6, cream background, no rule below.
- Title: 30 / 800, -.03em, line height 1.05, ink.
- Sub line under the title: 13 / 500, muted.
- Back: `back` icon 24 in a 44 × 44 area.
- Guard screens: ink background, white title, sub line `#C9C9C4`, padding 10 16 10.
- Home, Bills and Pass ready have no top bar. They open with the headline.

### Section

No box. A 1.5px rule on top, 14 padding above the content and 2 below, 8 gap.

### Section title

21 / 800, -.01em, line height 1.15, ink. Sentence case.

### Buttons

| Kind | Background | Text | Border |
| --- | --- | --- | --- |
| Main | ink | white | 1px ink |
| Secondary | `#FFFDF8` | ink | 1px `#A8A493` |
| Destructive | `#FFFDF8` | `#9A3B12` | 1px `#E2B9A6` |
| Plain | none | Pine | none |

All: at least 48 tall (40 in wide-screen page actions and table rows), padding 0 16, full pill, 16 / 700.

Main action pill, one per screen: 60 tall, radius 30, padding 0 24, ink background, label 20 / 700 white at the left, a 24 icon in gold at the right. On a Pine block it is inverted: `#FFFDF8` background and ink label.

Inline action link: 17.5 / 700, Pine, 2.5px bottom border in the same color. Destructive version in `#A33A1E`. On a Pine block: 19 / 700 white with a 3px gold bottom border.

### Status word

A 9px square in the status color, a 6 gap, then the word at 14 / 700 in the same color. Never boxed.

### Details (label and value)

Stacked, 12 gap between pairs. Label 13.5 muted, value 19 / 700 directly under it.

### Form field

- Label: 15.5 / 700, ink, 6 above the control. Sentence case.
- Control: 54 tall, 1.5px `#A8A493` border, 15px corners, padding 0 16, 17px text, `#FFFDF8` background. Text area 84 tall.
- Hint: 13.5, muted.

### Text tabs (Bills / Payments, Active / History)

Words on a 1.5px rule, 22 apart. Each 19px with 8 padding below. Selected: 800, ink, 3px ink underline that sits on the rule. Others: 600, muted.

### List rows

- Simple row: title 17.5 / 700, second line 14 muted, optional status word at the right, 13 padding, rule on top.
- Sentence row (Home, Bills, Passes): a 10px square in the status color, then one sentence at 17.5 to 18 with a 1.3 line height and the name or bill in bold, then a `chev` icon 20 in muted when the row opens something. 13 padding, rule on top. Example: "**Juan Cruz + 1** is inside. In at 2:14 PM, North Gate."
- Notification: the same square, title 17.5 / 700 (800 when unread), line 14 muted.

### Bottom tabs

64 tall, `#FFFDF8` background, 1px rule above. Each tab: icon 20 over a 12px label. Selected: ink, 800, with a 2.5px ink underline under the label. Others: muted, 500.

### Count (dashboards)

No box. A 3px ink rule on top, 12 padding above. The count at 60 / 800, -.04em, line height .95. Label 17 / 600 under it. Then a status word.

### Result at the gate

Full width, padding 22 20 24, background `#1F6B3A` (good) or `#A33A1E` (problem). The result as a sentence with a full stop at 42 / 800, -.03em, white ("Valid at this gate."). One line under it at 18 / 500, white at 92%.

### Note and warning

- Note: a 10px Pine square, then the text at 16 / 1.4 in ink. No box.
- Warning: a 10px `#A33A1E` square, then the text at 16 / 600 in `#A33A1E`.

### Full-screen state

A 64 × 10 bar in the status color, left-aligned. Then the title at 44 / 800, -.03em, left-aligned, and a paragraph at 19 / 1.35 in ink, left-aligned. Nothing is centered.

### Headline block (Home, Bills)

- Pine background, edge to edge, padding about 22.
- A small line at 14.5 / 600, white at 85% (village and lot).
- The sentence at 46 to 50 / 800, -.03em, line height .98, white. The amount inside it is gold.
- Then one link (Home) or the inverted main pill and one link (Bills).
- Below the block the page uses 22 side padding instead of 16.

### Pass and QR

Visitor name at 50 / 800 in Pine, then a sentence at 22 / 500 ("can come in today, **2:00 to 8:00 PM**."). The QR sits on a white tile (13px corners, 14 padding) inside a Pine block (28px corners, 22 padding), with the backup code under it at 23 / 700, .16em, white. Then one line with a check icon: "**Valid.** 2 people, not checked in yet."

### Map

Ground `#EDE9DC`, roads white, lots `#FFFDF8` with a 1px `#B9B3A0` outline, your lot Pine with a white number, route a dotted Pine line (4 wide, round dots 7 apart), places `#E4EADF` with a Pine outline.

### Wide screens

- Side menu: cream background, 1.5px rule at the right.
- Organisation block: name at 22 / 800 in Pine, role 13.5 muted under it.
- Menu item: words only, no icon. 19 / 600 muted. Selected: 800, ink, 3px ink underline. Count: 14 / 700 in `#A33A1E` beside the word.
- Page title: 48 / 800, -.03em, line height .98. Summary 18 muted.
- Table: no container. Header cells 14 / 700 muted, sentence case, 2px ink rule below. Body cells 15.5, padding 15 16 15 0, rule below.

## Screens with their own layout

| Page | What is special |
| --- | --- |
| `M04-Home.html` | Headline block ("Ana, you owe ₱1,500 by Dec 15."), "3 passes today" and three sentence rows, main pill above the tabs. |
| `M06-Bills.html` | Headline block ("You owe ₱1,500. No credit yet."), text tabs, bills as sentences. |
| `M09-Passes.html` | Passes as sentences. |
| `M11-PassReady.html` | Name as the headline, QR block, one status sentence. |
| `V01-VisitorPass.html` | The same for the visitor, with the route map. |

## Do and don't

- Do write the sentence first. If a screen's main fact cannot be said in one short sentence, the screen is doing too much.
- Do keep one very large thing per screen. Two headlines cancel each other.
- Don't box a section or a status.
- Don't use uppercase or mono.
- Don't use gold on cream. It is for amounts and underlines on Pine, and icons on ink.
- Watch long names and amounts in headlines. The sentence must be allowed to wrap to four lines.
