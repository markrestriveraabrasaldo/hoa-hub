# Design: improve-loading-and-errors

## Decisions

1. **The gate is in `index.html`**, with its own few styles, because nothing else has loaded yet. A browser test checks that its color is the one of the tokens.
2. **The app opens the gate, not a timer.** It does so when a page is drawn that needs no session, when it knows who is signed in, or when it can say what went wrong.
3. **A page collects how its parts are doing** (`PageProblem`). Only when every part failed does it speak for them. The parts stay on the page, hidden, so that they can load again.
4. **An error stays until there is an answer.** The query forgets its error while it asks again, so `useProblem` keeps it. The message then doesn't jump to grey shapes and back.
5. **Each page names its shape**: rows, stubs or a statement. Rows are the default.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| The gate stays over the app | Every way a page can start opens it: a page without a session, a session, an error, an unknown address |
| The gate's colors drift from the design | The browser test compares them |
| A message covers a page that could be used | It speaks for the page only when nothing on it loaded |
