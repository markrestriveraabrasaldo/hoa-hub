# Styling and accessibility standards

Applies to anything a person sees or taps. The design itself is in [`docs/design/`](../design/README.md): read `foundations.md` and `paper-pass.md` first. This file is about how to build it. Status: draft. How these files work: [README.md](README.md).

## Design values

**UI-1 (Review). Values come from the design tokens.** Colors, fonts, sizes, spacing and shadows come from `docs/design/tokens/paper-pass.css`. No raw color codes or one-off sizes in a component. If a value is missing, raise it instead of inventing one.
Why: the tokens are how the whole app changes together.

**UI-2 (Review). Status colors are fixed and never used alone.** Use the status set in `docs/design/foundations.md`. Every status shows a word as well as a color.
Why: the design fixes one set so a member, a guard and an admin learn it once, and color alone fails for people who cannot tell the colors apart.

## Markup

**UI-3 (Review). Use the HTML element that means what you mean.** A `button` for an action, a link for navigation, headings in order, a list for a list, a `table` for a table. Add ARIA only where no element does the job.
Why: the right element gets keyboard and screen reader behaviour for free, and it is what the tests in `TEST-7` look for.

**UI-4 (Review). Everything works from the keyboard.** Every control can be reached and used without a pointer, in a sensible order, and shows a visible focus mark that nothing covers.
Why: this is the baseline for assistive technology, and it is how tests drive the screens.

**UI-5 (Review). Forms are labelled.** Each control has a visible label above it. A placeholder is an example, never the label. Input text is at least 16px. An error message sits beside its field and is tied to it in the markup.
Why: this is the design baseline, and phones zoom the page on smaller input text.

**UI-6 (Review). Pictures have words.** The map and the QR code have a text alternative, and the pass always shows the backup code as text. Decorative images are hidden from assistive technology.
Why: the design docs require it, and the backup code is what a guard types when the camera fails.

## Sizes

**UI-7 (Review). Tap targets are at least 44 by 44 pixels,** with space between them.
Why: this is the design baseline. It is stricter than the 24 pixel minimum in WCAG 2.2.

**UI-8 (Review). Text contrast is at least 4.5 to 1.** Check any new pairing of text and background. Keep the amber "in review" stamp on white sheets, where it passes. It is slightly under on the manila background.
Why: this is the design baseline, and the amber gap is recorded in `paper-pass.md`.

## Layout

**UI-9 (Review). Phone first, one breakpoint.** Build each screen as a fluid column from the phone layout up, with the single breakpoint at 760px from the design docs. The page never scrolls sideways. A wide table scrolls inside its own container.
Why: most members and every guard use a phone.

## CSS

**UI-10 (Review). Styles stay with their component.** Styles are CSS Modules, one `*.module.css` file beside its component, so a component's styles do not affect other components. No `!important`. No element selectors outside the base stylesheet. Inline styles only for values computed at run time.
Why: a style that leaks is a bug found on a different screen from the one that was changed.

## Reference

**UI-11 (Review). When the design docs are silent, use WCAG 2.2 level AA.** Proposed, not yet agreed.
Why: the design baseline covers the common cases, and a named standard settles the rest without a debate.

## Sources

- [`docs/design/foundations.md`](../design/foundations.md): tap targets, contrast, labels, status colors, the breakpoint.
- [`docs/design/paper-pass.md`](../design/paper-pass.md): the chosen direction and the amber gap.
- [What's New in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/): target size and focus rules.
- [Testing Library: about queries](https://testing-library.com/docs/api-queries): why roles and labels matter to tests.
