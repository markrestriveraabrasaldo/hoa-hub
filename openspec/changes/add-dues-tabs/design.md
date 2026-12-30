# Design: add-dues-tabs

## Decisions

1. **Each tab has an address.** So Back works, and an email can open the right one. `/dues` stays the address of the balances because older emails have it.
2. **The preview is worked out in the browser.** It takes the amount as the backend does, as whole centavos and never as a decimal number. It is only a preview: what is sent is still the text that was typed.
3. **Changing the settings is a step of its own.** A page that is mostly read should not be a form.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| The preview and the bill differ | Both show the typed amount with the HOA's currency. An amount the backend refuses has no preview |
| A long description or amount breaks the preview | Words wrap anywhere |
