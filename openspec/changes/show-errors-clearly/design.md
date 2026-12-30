# Design: show-errors-clearly

## Decisions

1. **In one place.** The rules sit in `createQueryClient`, `apiClient` and `Loaded`, so that every page gets them and none can forget.
2. **Look every frame, for about a third of a second.** The library tells that something failed before the page has drawn it. The first field or message that was not there before is the one.
3. **`networkMode: 'always'`.** The library otherwise holds a request back while the browser is offline, and says nothing. Pages still load again when the connection returns.
4. **`no_answer`** is the code for a reply that is not from the backend.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| Sent, but the answer got lost | As before. Possibly reused receipts are flagged |
| Something of another HOA | One message for missing and hidden |
| Late, silent sending | Decision 3: it fails at once |
| An older message on the page | Decision 2: only new ones count |
