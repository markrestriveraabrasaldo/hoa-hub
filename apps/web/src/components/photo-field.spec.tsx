import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoField } from './photo-field.tsx';

const LABEL = 'Add one photo';
const POOL = new File(['a picture'], 'pool.png', { type: 'image/png' });
const PARK = new File(['x'.repeat(2048)], 'park.jpg', { type: 'image/jpeg' });
const RECEIPT = new File(['a paper'], 'bank.pdf', { type: 'application/pdf' });

/** A form that keeps the file, as the real ones do. */
function open({
  canCrop = true,
  makesSmaller = false,
  error,
}: { canCrop?: boolean; makesSmaller?: boolean; error?: string } = {}) {
  const sent = vi.fn<(file: File | undefined) => void>();
  function Form() {
    const [picked, setPicked] = useState<File>();
    return (
      <PhotoField
        label={LABEL}
        accept="image/jpeg,image/png,application/pdf"
        hint="At most 10 MB"
        picked={picked}
        onPick={(file) => {
          setPicked(file);
          sent(file);
        }}
        error={error}
        makesSmaller={makesSmaller}
        {...(canCrop ? { cropHint: 'Fills the notice board.' } : {})}
      />
    );
  }
  render(<Form />);
  return { user: userEvent.setup(), sent };
}

const button = (name: string) => screen.getByRole('button', { name });
const crop = () => within(screen.getByRole('dialog', { name: 'Crop the photo' }));

/** jsdom opens no pictures, so this says that it did, and how large it is. */
function load(picture: HTMLElement, width = 1600, height = 1200): void {
  Object.defineProperties(picture, {
    naturalWidth: { value: width },
    naturalHeight: { value: height },
  });
  fireEvent.load(picture);
}

/** jsdom draws nothing either. Keeps what was asked to be drawn. */
function fakeCanvas(makes: Blob | null = new Blob(['cropped'], { type: 'image/jpeg' })) {
  const drawImage = vi.fn<(...args: unknown[]) => void>();
  Object.defineProperties(HTMLCanvasElement.prototype, {
    getContext: {
      configurable: true,
      value: () => ({ drawImage, fillRect: () => undefined }),
    },
    toBlob: {
      configurable: true,
      value: (give: (blob: Blob | null) => void) => {
        give(makes);
      },
    },
  });
  return drawImage;
}

async function openCrop() {
  const opened = open();
  await opened.user.upload(screen.getByLabelText(LABEL), POOL);
  await opened.user.click(button('Crop'));
  load(crop().getByRole('img'));
  return opened;
}

describe('a picture before it is sent', () => {
  it('Chosen: shows the picture, its name and size, and that it is not sent', async () => {
    const { user } = open();
    await user.upload(screen.getByLabelText(LABEL), PARK);
    expect(screen.getByRole('img', { name: 'The one you chose' })).toBeVisible();
    expect(screen.getByText('park.jpg')).toBeVisible();
    expect(screen.getByText('2 KB, not sent yet')).toBeVisible();
  });

  it('Larger: shows it over the whole screen until it is closed', async () => {
    const { user } = open();
    await user.upload(screen.getByLabelText(LABEL), POOL);
    await user.click(button('See it larger'));
    const large = screen.getByRole('dialog', { name: 'pool.png' });
    expect(within(large).getByRole('img', { name: 'The one you chose, large' })).toBeVisible();
    await user.click(within(large).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(button('See it larger'));
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Change and remove: takes another one, and brings back the empty box', async () => {
    const { user, sent } = open();
    await user.upload(screen.getByLabelText(LABEL), POOL);
    await user.upload(screen.getByLabelText('Change'), PARK);
    expect(sent).toHaveBeenLastCalledWith(PARK);
    expect(screen.queryByText('pool.png')).toBeNull();

    await user.click(button('Remove'));
    expect(sent).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByLabelText(LABEL)).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('PDF: shows a paper with its name, with nothing to enlarge or crop', async () => {
    const { user } = open();
    await user.upload(screen.getByLabelText(LABEL), RECEIPT);
    expect(screen.getByText('PDF')).toBeVisible();
    expect(screen.getByText('bank.pdf')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'See it larger' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Crop' })).toBeNull();
  });

  it('Cannot be shown: says so, and keeps the file', async () => {
    const { user, sent } = open();
    await user.upload(screen.getByLabelText(LABEL), POOL);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByText(/This picture can’t be shown here\./)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Crop' })).toBeNull();
    expect(sent).toHaveBeenLastCalledWith(POOL);
  });

  it('Refused: says what is wrong under the picture', async () => {
    const { user } = open({ error: 'Use a file of at most 10 MB.' });
    await user.upload(screen.getByLabelText(LABEL), POOL);
    expect(screen.getByRole('alert')).toHaveTextContent('Use a file of at most 10 MB.');
  });

  it('Receipt: cannot be cropped', async () => {
    const { user } = open({ canCrop: false });
    await user.upload(screen.getByLabelText(LABEL), POOL);
    expect(button('See it larger')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Crop' })).toBeNull();
  });
});

describe('cropping', () => {
  it('Whole: sends the file as it was', async () => {
    const { user, sent } = await openCrop();
    expect(crop().getByRole('radio', { name: 'Whole' })).toBeChecked();
    await user.click(crop().getByRole('button', { name: 'Use this photo' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent).toHaveBeenLastCalledWith(POOL);
  });

  it('Wide: sends only the part in the frame, and can start again from the full photo', async () => {
    const drawImage = fakeCanvas();
    const { user, sent } = await openCrop();
    await user.click(crop().getByRole('radio', { name: 'Wide' }));
    expect(crop().getByText(/Fills the notice board\./)).toBeVisible();
    await user.click(crop().getByRole('button', { name: 'Use this photo' }));

    await waitFor(() => {
      expect(screen.getByText('pool.jpg')).toBeVisible();
    });
    const [, ...part] = drawImage.mock.calls[0] ?? [];
    expect(part.map((value) => Math.round(Number(value)))).toEqual([
      0, 150, 1600, 900, 0, 0, 1600, 900,
    ]);
    expect(sent.mock.lastCall?.[0]).toMatchObject({ name: 'pool.jpg', type: 'image/jpeg' });

    await user.click(button('Crop'));
    load(crop().getByRole('img'));
    await user.click(crop().getByRole('button', { name: 'Use this photo' }));
    expect(sent).toHaveBeenLastCalledWith(POOL);
  });

  it('Move and zoom: by finger, by slider and with the keyboard', async () => {
    const drawImage = fakeCanvas();
    const { user } = await openCrop();
    await user.click(crop().getByRole('radio', { name: 'Square' }));
    fireEvent.change(crop().getByRole('slider', { name: 'Zoom' }), { target: { value: '2' } });
    const hold = crop().getByRole('button', { name: 'Move the photo with the arrow keys' });
    hold.focus();
    await user.keyboard('{ArrowRight}{ArrowDown}');
    await user.click(crop().getByRole('button', { name: 'Use this photo' }));
    await waitFor(() => {
      expect(drawImage).toHaveBeenCalledOnce();
    });
    const byKey = drawImage.mock.calls[0]?.slice(1, 5).map((value) => Math.round(Number(value)));
    // Half of a square of 1200, and 5% of each side away from the middle.
    expect(byKey).toEqual([580, 360, 600, 600]);

    await user.click(button('Crop'));
    load(crop().getByRole('img'));
    await user.click(crop().getByRole('radio', { name: 'Square' }));
    const again = crop().getByRole('button', { name: 'Move the photo with the arrow keys' });
    again.setPointerCapture = () => undefined;
    fireEvent.pointerDown(again, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerDown(again, { pointerId: 2, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(again, { pointerId: 2, clientX: 300, clientY: 100 });
    expect(crop().getByRole('slider', { name: 'Zoom' })).toHaveValue('2');
    fireEvent.pointerUp(again, { pointerId: 2 });
    fireEvent.pointerMove(again, { pointerId: 1, clientX: 5000, clientY: 100 });
    await user.click(crop().getByRole('button', { name: 'Use this photo' }));
    await waitFor(() => {
      expect(drawImage).toHaveBeenCalledTimes(2);
    });
    // Pulled far to the right, it stops at its left edge.
    expect(drawImage.mock.calls[1]?.[1]).toBeCloseTo(0);
  });

  it('Cancel: keeps what was there', async () => {
    const { user, sent } = await openCrop();
    await user.click(crop().getByRole('radio', { name: 'Square' }));
    await user.click(crop().getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('pool.png')).toBeVisible();
    expect(sent).toHaveBeenCalledOnce();
  });

  it('Cannot be cropped: says so, and Whole still works', async () => {
    fakeCanvas(null);
    const { user, sent } = await openCrop();
    await user.click(crop().getByRole('radio', { name: 'Wide' }));
    await user.click(crop().getByRole('button', { name: 'Use this photo' }));
    expect(await crop().findByText(/could not be cropped here/)).toBeVisible();
    await user.click(crop().getByRole('radio', { name: 'Whole' }));
    await user.click(crop().getByRole('button', { name: 'Use this photo' }));
    expect(sent).toHaveBeenLastCalledWith(POOL);
  });
});

/** How this browser opens a photo. */
function opens(answer: () => Promise<object>): void {
  vi.stubGlobal('createImageBitmap', answer);
}

describe('a large photo that is made smaller', () => {
  const RECEIPT_PHOTO = new File(['x'.repeat(3 * 1024 * 1024)], 'slip.png', { type: 'image/png' });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is what gets sent, and says how large it was', async () => {
    fakeCanvas(new Blob(['x'.repeat(2048)], { type: 'image/jpeg' }));
    opens(() => Promise.resolve({ width: 3024, height: 4032, close: () => undefined }));
    const { user, sent } = open({ canCrop: false, makesSmaller: true });
    await user.upload(screen.getByLabelText(LABEL), RECEIPT_PHOTO);

    expect(await screen.findByText('Made smaller for you. It was 3.0 MB.')).toBeVisible();
    expect(screen.getByText('2 KB, not sent yet')).toBeVisible();
    expect(sent.mock.lastCall?.[0]).toMatchObject({ name: 'slip.jpg', type: 'image/jpeg' });
  });

  it('stays as it was when this browser can’t open it', async () => {
    opens(() => Promise.reject(new Error('Not a picture')));
    const { user, sent } = open({ canCrop: false, makesSmaller: true });
    await user.upload(screen.getByLabelText(LABEL), RECEIPT_PHOTO);

    expect(await screen.findByText('3.0 MB, not sent yet')).toBeVisible();
    expect(sent).toHaveBeenLastCalledWith(RECEIPT_PHOTO);
  });

  it('does not come back after it was removed', async () => {
    fakeCanvas(new Blob(['small'], { type: 'image/jpeg' }));
    let finish: ((photo: object) => void) | undefined;
    opens(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { user, sent } = open({ canCrop: false, makesSmaller: true });
    await user.upload(screen.getByLabelText(LABEL), RECEIPT_PHOTO);
    await user.click(button('Remove'));
    finish?.({ width: 3024, height: 4032, close: () => undefined });
    await new Promise((done) => {
      setTimeout(done, 0);
    });

    expect(sent).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByLabelText(LABEL)).toBeInTheDocument();
  });

  it('leaves small ones and PDFs alone', async () => {
    const opened = vi.fn<() => Promise<object>>();
    vi.stubGlobal('createImageBitmap', opened);
    const { user, sent } = open({ canCrop: false, makesSmaller: true });
    await user.upload(screen.getByLabelText(LABEL), POOL);
    await user.upload(screen.getByLabelText('Change'), RECEIPT);

    expect(opened).not.toHaveBeenCalled();
    expect(sent).toHaveBeenLastCalledWith(RECEIPT);
  });
});
