# hoa-hub UI design

This folder holds the app flow, the wireframes and three visual design directions for hoa-hub. It is written so a developer or an AI agent can rebuild any screen without the original design canvas.

**Status: direction chosen, nothing implemented yet.** On Dec 28, 2026 **Paper pass** in **Pine** `#173B2D` was chosen as the direction and brand color to build. Use [paper-pass.md](paper-pass.md) and [tokens/paper-pass.css](tokens/paper-pass.css). Site plan and Plain talk stay here as a record of what was compared. Everything is plain HTML and CSS values, not components for the stack in [AGENTS.md](../../AGENTS.md).

## The three directions

All three use the same screens, the same words, the same brand color (Pine `#173B2D`) and the same status colors. They differ in type, shape and the way information is laid out.

### 1. Site plan

A surveyor's drawing of the village. Condensed type, mono labels, squared corners, ink rules, the map on Home. Spec: [site-plan.md](site-plan.md).

![Site plan: Home, Bills, Pass ready and the guard's Valid result](images/site-plan.png)

### 2. Paper pass

The paper an HOA already runs on: statements, stamped receipts, gate stubs and tickets. Spec: [paper-pass.md](paper-pass.md).

![Paper pass: Home, Bills, Pass ready and the guard's Valid result](images/paper-pass.png)

### 3. Plain talk

The app says things in sentences. Very large type, no boxes, statuses as words. Spec: [plain-talk.md](plain-talk.md).

![Plain talk: Home, Bills, Pass ready and the guard's Valid result](images/plain-talk.png)

## What is in this folder

| Path | What it is |
| --- | --- |
| [foundations.md](foundations.md) | Rules shared by every direction: screen list, layout, placement rules, status colors, icons, accessibility. Read this first. |
| [site-plan.md](site-plan.md), [paper-pass.md](paper-pass.md), [plain-talk.md](plain-talk.md) | One spec per direction: fonts, type scale, colors, shapes, and every component with its exact values. |
| [tokens/evening.css](tokens/evening.css), [public-pages-photos.md](public-pages-photos.md) | The colours and fonts of the public pages (the home page, the privacy policy and the terms), and where the photos of the home page come from. See "The public pages" in paper-pass.md. |
| [color-themes.md](color-themes.md) | The six brand colors we compared, with contrast numbers, and why Pine was used for the directions. |
| [tokens/](tokens/) | The same values as CSS custom properties (`site-plan.css`, `paper-pass.css`, `plain-talk.css`) and as one `tokens.json`. |
| [icons.svg](icons.svg) | The 22 line icons as an SVG sprite. |
| [reference/](reference/) | Every screen as a plain HTML page with inline styles: 47 screens in each direction, the 47 wireframes and the app flow, and the theme sheets. Open `reference/index.html` in a browser. |
| [images/](images/) | Sample images, and a sheet of every phone and wide screen in each direction. |
| [source/](source/) | The Python scripts that generated the reference pages. |

## How to use this (people and AI agents)

1. Read [foundations.md](foundations.md). It applies whichever direction is picked.
2. Read the spec for the chosen direction, and load its file from `tokens/`.
3. For a specific screen, open its page in `reference/<direction>/`. Each page is self-contained HTML with inline styles, so the exact size, weight, color, padding and border of every element can be read straight from the markup. File names are the same in every set, for example `M06-Bills.html`.
4. Build from the tokens and the component specs, then compare against the reference page.

Three rules when the sources disagree or run out:

- **The PRDs decide behaviour.** These screens only draw what is in the four proposals (add-auth, add-manual-payment, add-map, add-gate-pass). Do not add a screen, field or action that is not in a proposal. If something seems missing, raise it as a question.
- **The token files decide values.** The reference pages carry a few in-between sizes left over from the wireframes (13.5px next to 14px, for example). Where a page and a token differ slightly, use the token.
- **The reference pages decide layout.** Order, grouping and position of elements on a screen come from the page.

The data on the screens is made up (Greenfield Village, Ana Reyes, Lot 14). Keep using fake data.

## Open decisions

These are not settled, and the spec should not be read as if they were.

1. ~~Which direction to build.~~ Decided: Paper pass.
2. ~~Brand color.~~ Decided: Pine `#173B2D`, as drawn. [color-themes.md](color-themes.md) keeps the other five as a record of what was compared.
3. Whether guard screens keep the brand color or go near-black for sunlight. The directions use an ink top bar for guards.
4. Whether hoa-hub has one brand for every HOA. The PRDs do not mention per-HOA colors, so there is none here.

## Where this came from

The designs were made on a Claude Design canvas: <https://claude.ai/artifact/Kkk4yng3sjzByruqmV2Hnb> (private to the project owner). The canvas has the same screens as `reference/`, laid out as clickable flows. `source/` holds the scripts that write both, so the screens can be regenerated without the canvas.

Wireframes and app flow, for comparison with the themed screens:

![App flow: four journeys from the PRDs](images/app-flow.png)

| | Phone screens | Wide screens |
| --- | --- | --- |
| Wireframes | [image](images/wireframe-all-phone.png) | [image](images/wireframe-all-desktop.png) |
| Site plan | [image](images/site-plan-all-phone.png) | [image](images/site-plan-all-desktop.png) |
| Paper pass | [image](images/paper-pass-all-phone.png) | [image](images/paper-pass-all-desktop.png) |
| Plain talk | [image](images/plain-talk-all-phone.png) | [image](images/plain-talk-all-desktop.png) |
