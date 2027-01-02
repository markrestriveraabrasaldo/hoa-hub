import { type KeyboardEvent, type PointerEvent, useEffect, useId, useRef, useState } from 'react';
import { Button } from './button.tsx';
import { cropArea, MAX_ZOOM, partOf, type Point, type Shape, type Size } from './crop-area.ts';
import styles from './crop-photo.module.css';
import { LocalPicture } from './local-picture.tsx';
import { PhotoScreen } from './photo-screen.tsx';

const SHAPES = [
  { value: 'whole', label: 'Whole' },
  { value: 'wide', label: 'Wide' },
  { value: 'square', label: 'Square' },
] as const satisfies readonly { value: Shape; label: string }[];
/** Left free around the frame, on each side. */
const MARGIN = 16;
/** More than any place in the app shows, and less than an iPhone can draw at once. */
const MAX_SIDE = 2400;
const STEP = 0.05;
const ARROWS: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
};

const between = (least: number, most: number, value: number): number =>
  Math.min(most, Math.max(least, value));

/**
 * Lets someone choose the part of a photo that is sent. It is cut on their own
 * device, so the rest never leaves it. "Whole" gives back the file as it was.
 */
export function CropPhoto({
  file,
  wideHint,
  onDone,
  onClose,
}: {
  readonly file: File;
  /** Where the wide shape is at home. */
  readonly wideHint: string;
  readonly onDone: (file: File) => void;
  readonly onClose: () => void;
}) {
  const name = useId();
  const stage = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Point>());
  const [picture, setPicture] = useState<HTMLImageElement>();
  const [room, setRoom] = useState<Size>({ width: 1, height: 1 });
  const [shape, setShape] = useState<Shape>('whole');
  const [zoom, setZoom] = useState(1);
  const [at, setAt] = useState<Point>({ x: 0.5, y: 0.5 });
  const [problem, setProblem] = useState(false);
  const [isCutting, setIsCutting] = useState(false);

  useEffect(() => {
    const measure = () => {
      const { width = 0, height = 0 } = stage.current?.getBoundingClientRect() ?? {};
      setRoom({
        width: Math.max(1, width - 2 * MARGIN),
        height: Math.max(1, height - 2 * MARGIN),
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, []);

  const size = picture && { width: picture.naturalWidth, height: picture.naturalHeight };
  const area = size && cropArea(size, room, { shape, zoom, at });
  const isWhole = shape === 'whole';

  const move = (event: PointerEvent): void => {
    const before = fingers.current.get(event.pointerId);
    if (before === undefined || size === undefined || area === undefined || isWhole) {
      return;
    }
    const now = { x: event.clientX, y: event.clientY };
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    fingers.current.set(event.pointerId, now);
    if (other === undefined) {
      setAt({
        x: area.middle.x - (now.x - before.x) / (size.width * area.scale),
        y: area.middle.y - (now.y - before.y) / (size.height * area.scale),
      });
      return;
    }
    const apart = (one: Point): number => Math.max(1, Math.hypot(one.x - other.x, one.y - other.y));
    setZoom((old) => between(1, MAX_ZOOM, (old * apart(now)) / apart(before)));
  };
  const lift = ({ pointerId }: PointerEvent): void => {
    fingers.current.delete(pointerId);
  };
  const moveByKey = (event: KeyboardEvent): void => {
    const step = ARROWS[event.key];
    if (step === undefined || area === undefined || isWhole) {
      return;
    }
    event.preventDefault();
    setAt({ x: area.middle.x + step.x, y: area.middle.y + step.y });
  };
  const use = async (): Promise<void> => {
    if (isWhole || picture === undefined || size === undefined || area === undefined) {
      onDone(file);
      return;
    }
    setIsCutting(true);
    const cut = await cutOut(picture, partOf(size, area), file.name);
    if (cut === null) {
      setIsCutting(false);
      setProblem(true);
      return;
    }
    onDone(cut);
  };

  return (
    <PhotoScreen title="Crop the photo" close="Cancel" onClose={onClose}>
      <div ref={stage} className={styles.stage}>
        <LocalPicture
          file={file}
          alt="The one you chose"
          onLoad={setPicture}
          onError={() => {
            // The server says what is wrong with it, as for a photo that is not cropped.
            onDone(file);
          }}
          style={
            size === undefined || area === undefined
              ? { opacity: 0 }
              : {
                  width: size.width * area.scale,
                  left: `calc(50% - ${String(area.middle.x * size.width * area.scale)}px)`,
                  top: `calc(50% - ${String(area.middle.y * size.height * area.scale)}px)`,
                }
          }
        />
        {area === undefined ? null : (
          <div
            className={`${styles.frame} ${isWhole ? '' : styles.thirds}`}
            style={{ width: area.frame.width, height: area.frame.height }}
          />
        )}
        {isWhole ? null : (
          <button
            type="button"
            aria-label="Move the photo with the arrow keys"
            className={styles.hold}
            onKeyDown={moveByKey}
            onPointerDown={(event) => {
              fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={move}
            onPointerUp={lift}
            onPointerCancel={lift}
          />
        )}
      </div>
      <div className={styles.tools}>
        <fieldset className={styles.shapes}>
          <legend className={styles.unseen}>Shape</legend>
          {SHAPES.map(({ value, label }) => (
            <label key={value} className={styles.shape}>
              <input
                type="radio"
                name={name}
                value={value}
                checked={shape === value}
                onChange={() => {
                  setShape(value);
                  setZoom(1);
                  setProblem(false);
                }}
              />
              <span className={`${styles.look} ${styles[value]}`} />
              {label}
            </label>
          ))}
        </fieldset>
        <output className={problem ? styles.problem : styles.hint}>
          {problem
            ? 'This photo could not be cropped here. Choose Whole to use all of it.'
            : isWhole
              ? 'The whole photo goes out. Good for a poster.'
              : `${shape === 'wide' ? `${wideHint} ` : ''}Drag or pinch the photo.`}
        </output>
        <label className={`${styles.zoom} ${isWhole ? styles.noZoom : ''}`}>
          Zoom
          <input
            type="range"
            min="1"
            max={MAX_ZOOM}
            step="0.01"
            value={zoom}
            onChange={(event) => {
              setZoom(Number(event.target.value));
            }}
          />
        </label>
        <Button
          busy={isCutting}
          onPress={() => {
            void use();
          }}
        >
          Use this photo
        </Button>
      </div>
    </PhotoScreen>
  );
}

/** Draws the part as a JPEG. Nothing comes back from a browser that is out of room for it. */
function cutOut(
  image: HTMLImageElement,
  { left, top, width, height }: ReturnType<typeof partOf>,
  name: string,
): Promise<File | null> {
  const smaller = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * smaller);
  canvas.height = Math.round(height * smaller);
  const pen = canvas.getContext('2d');
  if (pen === null) {
    return Promise.resolve(null);
  }
  // A JPEG has no see-through parts, and would make them black.
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, left, top, width, height, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(
          blob === null
            ? null
            : new File([blob], `${name.replace(/\.\w+$/, '')}.jpg`, { type: 'image/jpeg' }),
        );
      },
      'image/jpeg',
      0.92,
    );
  });
}
