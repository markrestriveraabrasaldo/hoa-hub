# Color themes

Before the three directions were drawn, six brand colors were tested on the same four screens: member Home, the dues map, the guard's scan results and the admin table. The starting idea was forest green. This page records what was compared and why the directions use Pine.

**No brand color is final.** The three directions are drawn in Pine so they can be compared on shape and type alone.

## Scorecard

Contrast is calculated from the colors (WCAG formula). "Next to" compares the brand color with each status color by color difference (CIE76 ΔE: under 25 is "Too close", under 45 is "Close", otherwise "Clear"). It estimates how easily a button and a status could be confused.

| Theme | Brand | White text on brand | Brand as text on its background | Next to Paid | Next to In review | Next to Overdue | Read |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A · Forest | `#1E5A3C` | 8.1 : 1 | 7.5 : 1 | Too close | Clear | Clear | The original idea. Works only if the Paid overlap is accepted. |
| **B · Pine and brass** | `#173B2D` | 12.4 : 1 | 11.2 : 1 | Close | Clear | Clear | **Used for the directions.** Still green, but dark enough to stand apart from Paid. |
| C · Lagoon | `#0E6168` | 7.2 : 1 | 6.6 : 1 | Close | Clear | Clear | Runner-up. Fresh, a little less homey. |
| D · Harbor | `#1F3F7A` | 10.2 : 1 | 9.4 : 1 | Clear | Clear | Clear | Safest and least memorable. |
| E · Clay | `#A84B2A` | 5.7 : 1 | 5.2 : 1 | Clear | Close | Too close | Drop as a brand color. It fights with Overdue. |
| F · Ink | `#20262B` | 15.3 : 1 | 14.0 : 1 | Clear | Clear | Clear | Best for the guard screens. |

Grey helper text passes on every background (5.5 to 5.8 : 1).

![Scorecard](images/theme-scorecard.png)

## Palettes

| Theme | Brand | Brand dark | Tint | Background | Text | Muted text | Line | Accent |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Forest | `#1E5A3C` | `#143F2A` | `#E2EEE6` | `#F4F6F2` | `#18221C` | `#56635B` | `#D6DED6` | |
| B · Pine and brass | `#173B2D` | `#0E271D` | `#E7ECE3` | `#F7F4EC` | `#1B211D` | `#5E6259` | `#DDD8CA` | brass `#A9822F` |
| C · Lagoon | `#0E6168` | `#094449` | `#DDEFEF` | `#F2F6F6` | `#16211F` | `#55656A` | `#D3DEDE` | |
| D · Harbor | `#1F3F7A` | `#152C57` | `#E3EAF7` | `#F4F5F8` | `#181C24` | `#596074` | `#D7DBE5` | |
| E · Clay | `#A84B2A` | `#7D3620` | `#F8E6DD` | `#F8F4EF` | `#231A16` | `#6B5D55` | `#E3D9CF` | |
| F · Ink | `#20262B` | `#111518` | `#E8EAEB` | `#F5F5F3` | `#1B1D1F` | `#5F6368` | `#D9D9D5` | |

"Brand dark" is the pressed and hover state of the brand color. "Tint" is the selected-row and info background.

Status colors on these sheets: Paid `#1E7A45`, In review `#B7791F`, Overdue `#B93A26`. The directions use slightly darker text versions; see [foundations.md](foundations.md#status-colors).

## Each theme

| | For | Against |
| --- | --- | --- |
| **A · Forest**. Calm and residential. [Sheet](images/theme-a-forest.png) | Green reads as nature and suits a village. White text on it is easy to read. Cool, light surfaces keep long lists clean. | It sits very close to the green used for Paid and Valid pass, so a Pay button and a Paid tag can look related. Status would always need an icon and a word. |
| **B · Pine and brass**. Deeper green on warm cream. [Sheet](images/theme-b-pine.png) | Keeps the forest idea but reads apart from Paid. Warm cream feels like home. Strongest contrast of the greens. | Can feel like a private club. Brass is too light for text, so it is for small details only. Dark headers feel heavier. |
| **C · Lagoon**. Green-blue. [Sheet](images/theme-c-lagoon.png) | Still natural, further from Paid than Forest, nowhere near amber or red. | Teal is common in health and finance apps. Cooler and less homey. Still close to Paid, not clear of it. |
| **D · Harbor**. Navy. [Sheet](images/theme-d-harbor.png) | Trust and stability. Every status is clearly different from it. Safe for money screens. | The most common choice, so the least memorable. Can read as a bank. |
| **E · Clay**. Terracotta. [Sheet](images/theme-e-clay.png) | Warm and the most distinctive. | Too close to Overdue red, so a Pay button looks like a warning. Near the In review amber too. Lowest contrast of the six. |
| **F · Ink**. Near-black. [Sheet](images/theme-f-ink.png) | Highest contrast, which should help guards in sunlight. Map and status colors stand out most. | Least warmth. Needs a strong logo to feel like a community. |

The sheets as pages: `reference/visual/T1-Forest.html` to `T6-Ink.html`, with the placement rules in `T0-Placement.html` and the scorecard in `T9-Scorecard.html`. The first sketches of the three directions are `D1-SitePlan.html`, `D2-PaperPass.html` and `D3-PlainTalk.html`.

## Swapping the brand color

The directions keep the brand color in one token (`--color-brand`). To try another theme, change that token and check three things:

1. White text on the new color is at least 4.5 : 1.
2. The new color as text on the page background is at least 4.5 : 1.
3. It is "Clear" of Paid green and Overdue red, or every status keeps a second cue (word, icon or pattern).

The cream and manila backgrounds of the directions were chosen for Pine. A cool brand color (Lagoon, Harbor) would want a cooler background too.

## Questions still open

1. Which themes stay in the running?
2. A filled brand header on Home, or a plain header with the color only on buttons?
3. Warm cream surfaces (B, E) or cool light grey (A, C, D)?
4. Should guard screens use the brand color, or Ink for sunlight?
5. hoa-hub serves many HOAs. Is this one brand for all of them? The PRDs do not mention per-HOA colors.
