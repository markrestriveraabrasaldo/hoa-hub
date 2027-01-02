/** `whole` is the picture as it is. */
export type Shape = 'whole' | 'wide' | 'square';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A place in the picture. 0 is its left or top edge, and 1 the other one. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The notice board shows photos in this shape. */
const WIDE = 16 / 9;
export const MAX_ZOOM = 3;

interface CropArea {
  /** The bright part, in dots of the screen. */
  readonly frame: Size;
  /** How much larger than itself the picture is on the screen. */
  readonly scale: number;
  /** The part of the picture that is in the middle of the frame. */
  readonly middle: Point;
}

/** Where the frame and the picture are. The frame is as large as the room allows, and never over an edge of the picture. */
export function cropArea(
  picture: Size,
  room: Size,
  { shape, zoom, at }: { readonly shape: Shape; readonly zoom: number; readonly at: Point },
): CropArea {
  const ratio = shape === 'whole' ? picture.width / picture.height : shape === 'wide' ? WIDE : 1;
  const width = Math.min(room.width, room.height * ratio);
  const frame = { width, height: width / ratio };
  const scale =
    Math.max(frame.width / picture.width, frame.height / picture.height) *
    (shape === 'whole' ? 1 : zoom);
  const within = (part: number, side: number, whole: number): number => {
    const half = side / 2 / (whole * scale);
    return Math.max(half, Math.min(1 - half, part));
  };
  return {
    frame,
    scale,
    middle: {
      x: within(at.x, frame.width, picture.width),
      y: within(at.y, frame.height, picture.height),
    },
  };
}

/** The part inside the frame, in dots of the picture itself. */
export function partOf(
  picture: Size,
  { frame, scale, middle }: CropArea,
): Size & { readonly left: number; readonly top: number } {
  const width = frame.width / scale;
  const height = frame.height / scale;
  return {
    left: middle.x * picture.width - width / 2,
    top: middle.y * picture.height - height / 2,
    width,
    height,
  };
}
