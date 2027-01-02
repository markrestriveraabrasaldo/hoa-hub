# Proposal: See and crop a picture before it is sent (add-photo-preview)

## Why

After choosing a picture, a form showed only the name of the file. A resident could send the wrong screenshot as a receipt, and an HOA Admin could post the wrong photo, without noticing. On January 2, 2027 Mark noticed it on the announcement form and asked whether every upload is like that. He saw samples of a preview and of cropping, and said to build both.

## Who it is for

HOA Admins who post announcements or draw the map, and members who send a receipt.

## What Changes

- **A preview** on the announcement form and on the payment form, when sending and when editing. It shows the picture as a print with its name, its size and "not sent yet". A PDF shows as a paper with its name.
- **See it larger**: pressing the picture shows it over the whole screen, so that an amount or a reference number can be read.
- **Change** and **Remove** under the picture.
- **Crop** for the photo of an announcement, and for the photo of a place on the map. People pick Whole, Wide or Square, then move and zoom the photo in the frame. For a place on the map the crop page opens when the photo is chosen, because that photo is sent right away.

## Out of scope

- Cropping a receipt. Mark chose that it stays whole, so that an admin sees all of the proof.
- The picture of a village plan. It is sent as soon as it is chosen and then shows on the map, as before.
- Turning a photo, and other changes to it.
- The pages of a PDF.

## Capabilities

### New Capabilities

- `files/photo-preview`: what someone sees of a picture before it is sent, and cropping it.

### Modified Capabilities

None. What the server accepts, makes smaller, keeps and deletes stays as `add-announcements`, `add-manual-payment` and `add-map` say.

## What can go wrong

### Failures

- **The browser cannot open the picture.** The preview says so and keeps the file, and the server says what is wrong with it when it is sent. There is no Crop then. On the map the photo goes to the server as it is.
- **The device is out of room for cropping.** The crop page says so, and Whole still sends the photo.
- **A very large photo.** The cropped part is made at most 2400 dots on its longer side. The server makes it smaller again, as for any photo.

### Bad input

- A file with the name of a picture that is none: the preview cannot show it. The server still checks the first bytes of every file, also of a cropped one.

### Misuse and abuse

- None new. Nothing is sent that could not be sent before.

### Permissions (who must NOT be able to do this)

- No new right. The forms are where they were, for the people who had them.

### Resident privacy

- The picture is opened and cut on the device. The part that was cut off never leaves it. A cropped photo is drawn anew, so it also has no place or time in it. Nothing is kept on the device after the form.

### Edge cases

- **Cropping again** starts from the full photo, for as long as the form is open.
- **A poster** loses nothing with Whole, which is picked at first.
- **Editing a post that has a photo**: the new one shows in place of the old one, and Remove brings the old one back.
- **Canceling the crop on the map** sends nothing, and the same photo can be chosen again.
- **A PNG with see-through parts** gets a white background when it is cropped.
- **Without a mouse or a finger**: the arrow keys move the photo, and the slider zooms.

## Decisions

Mark answered on January 2, 2027 (Manila time): crop for announcements and map photos only, and "Pick a shape, then move and zoom".

## Impact

- The PWA only. No change to the server, and no new library: the browser cuts the picture itself.
