# Design: add-paper-motion

## Decisions

1. **Times and curves are design tokens.** `docs/design/tokens/paper-pass.css` holds them, and one rule there sets every time to 0 for people who ask for less motion. A component can't forget it, because it has no times of its own.
2. **CSS, without a library.** Scripts only hand over numbers that CSS can't know: which tab is lit, where the row under the mouse is, and the balance while it counts.
3. **The button is not what moves.** The face inside it is. Otherwise a button that comes up slips away from the mouse at its lower edge, and shakes.
4. **What loads comes in once.** What was there already slides in with the page. What arrives later settles from below. `Loaded` knows which one it is.
5. **A page's motion is weaker than any other style** (`:where`), so a part with a motion of its own keeps that one.
6. **A new pass is told by where one came from.** The form hands it to the page of the pass. Back, forward and loading again do not count.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| Sickness from motion | Decision 1 |
| A press that misses | Decision 3 |
| A pass that prints again and again | Decision 6 |
| Things that move twice | Decisions 4 and 5 |
| A wider page while it slides in | The frame cuts off what is beside it |
