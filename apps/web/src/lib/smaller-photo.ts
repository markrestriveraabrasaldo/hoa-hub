/**
 * The shorter side. Small print on a receipt can still be read when it is
 * zoomed, and a long screenshot, which is narrow already, keeps its width.
 */
const MAX_SHORT_SIDE = 1800;
/** As much as an iPhone can draw at once. */
const MAX_DOTS = 16_000_000;
const QUALITY = 0.85;
/** One that is small already, such as most screenshots, stays as it is. */
const SMALL_ENOUGH = 1024 * 1024;

/** How much smaller to draw it. 1 is as large as it was. */
export function scaleOf({ width, height }: { width: number; height: number }): number {
  return Math.min(
    1,
    MAX_SHORT_SIDE / Math.min(width, height),
    Math.sqrt(MAX_DOTS / (width * height)),
  );
}

/**
 * A large photo made smaller on the person's own device, all of it. Gives the
 * file back as it was when it is small, is no photo, or can't be opened here.
 * Then the server says what is wrong with it.
 */
export async function smallerPhoto(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= SMALL_ENOUGH) {
    return file;
  }
  try {
    const photo = await createImageBitmap(file);
    const scale = scaleOf(photo);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(photo.width * scale);
    canvas.height = Math.round(photo.height * scale);
    const pen = canvas.getContext('2d');
    if (pen === null) {
      return file;
    }
    // What is see-through would turn black.
    pen.fillStyle = '#ffffff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();
    const smaller = await new Promise<Blob | null>((done) => {
      canvas.toBlob(done, 'image/jpeg', QUALITY);
    });
    return smaller === null || smaller.size >= file.size
      ? file
      : new File([smaller], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
