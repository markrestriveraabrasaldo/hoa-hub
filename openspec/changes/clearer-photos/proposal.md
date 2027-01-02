# Proposal: Smaller receipt photos, and photos that open larger (clearer-photos)

## Why

A phone makes photos of 5 to 15 MB. A receipt over 10 MB was refused, and only after everything else was filled in. A member also could not see the receipt they sent without downloading it, and the photos of announcements and of places on the map could not be enlarged. On January 2, 2027 Mark saw samples of both, compared a receipt before and after, and said to build it.

## Who it is for

- HOA Members who send a receipt or look at one they sent.
- Everyone who reads an announcement or opens a place on the map.

## What Changes

- **A large photo of a receipt is made smaller** on the phone before it is sent. All of the receipt stays, and it can still be read when it is zoomed. The form shows the new size and the one from before.
- **A member sees the photo of their own receipt** on the page of the payment, and can open it larger. The download stays.
- **Photos of announcements and of places on the map open larger**, over the whole screen.
- A press on a large photo zooms in on the place that was pressed, as for an HOA Admin who reviews a receipt.

## Out of scope

- Making PDFs smaller.
- Making the photos of announcements and the map smaller before they are sent. The server does that already.
- Showing the pages of a PDF.

## Capabilities

### New Capabilities

- `files/larger-photos`: how a photo opens over the whole screen.

### Modified Capabilities

- `files/photo-preview`: a large receipt is made smaller before it is sent.

## What can go wrong

### Failures

- **The phone can't open the photo to make it smaller.** It is sent as it was, and the server says what is wrong, as before.
- **The link to a photo ended while it was open.** A new one is asked for, once.

### Misuse and abuse

- **Hiding that a receipt was used before.** The server compares how receipts look, and finds one that was made smaller or saved again (`add-manual-payment`).
- **Sending a large file around the form.** The server still refuses more than 10 MB.

### Permissions

- As before. A member sees only receipts that they could download already, and the link works for a minute.

### Resident privacy

- Making a photo smaller also takes off what the phone writes in it, such as the place where it was taken.
- A receipt is still deleted once the payment is approved, and is not shown from then on.

### Edge cases

- **A very long screenshot** keeps its width, or its words would get too small to read.
- **A small photo**, under 1 MB, stays exactly as it was.
- **The member removes the photo while it is being made smaller.** It does not come back.
