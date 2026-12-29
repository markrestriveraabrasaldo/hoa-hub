/** Why there is no picture to read a code from. */
export type CameraProblem = 'blocked' | 'missing';

/**
 * Shows the camera at the back of the phone in this video, and reads each
 * frame until it holds a QR code. Gives back how to stop. No picture leaves
 * the phone.
 */
export function watchForQrCode(
  video: HTMLVideoElement,
  onCode: (text: string) => void,
  onProblem: (problem: CameraProblem) => void,
): () => void {
  let isStopped = false;
  // Lets go of the camera, once it is open.
  let release: (() => void) | null = null;
  const stop = () => {
    isStopped = true;
    release?.();
  };

  const start = async () => {
    // Only guards need the reader, so it loads with the camera (WEB-13).
    const { QRCanvas, frameLoop, rearCamera } = await import('qr/dom.js');
    // A camera opened too late would close the one that this video shows by then.
    if (isStopped) {
      return;
    }
    const camera = await rearCamera(video);
    if (isStopped) {
      camera.stop();
      return;
    }
    const canvas = new QRCanvas({}, { async: true });
    const read = async () => {
      const text = await camera.readFrame(canvas, true);
      if (typeof text === 'string' && !isStopped) {
        stop();
        onCode(text);
      }
    };
    const cancel = frameLoop(() => {
      // A frame that can't be read is no problem: the next one comes at once.
      read().catch(() => null);
    }, video);
    release = () => {
      cancel();
      camera.stop();
    };
  };
  start().catch((error: unknown) => {
    if (!isStopped) {
      stop();
      onProblem(
        error instanceof DOMException && error.name === 'NotAllowedError' ? 'blocked' : 'missing',
      );
    }
  });
  return stop;
}
