import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react';
import { type CanvasEvents, type CanvasView, openEditorCanvas } from './editor-canvas.ts';
import { DrawingBar } from './drawing-bar.tsx';
import styles from './hoa-map.module.css';

interface EditorMapProps
  extends CanvasView, Omit<CanvasEvents, 'onLocationMissing' | 'onStreetsMissing' | 'onFailure'> {
  /** What the map shows, for screen readers. */
  readonly label: string;
  /** What the editor says on the map, above the map's own notes. */
  readonly children?: ReactNode;
}

/** The map one draws on. What is on it is up to the editor around it. */
export function EditorMap({
  label,
  shapes,
  tool,
  selected,
  plan,
  spots,
  onDraw,
  onDrawing,
  onSelect,
  onReshape,
  onCopy,
  onPlacePlan,
  onPlanMissing,
  onView,
  clearTo,
  children,
}: EditorMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<ReturnType<typeof openEditorCanvas>>(undefined);
  const [streetsMissing, setStreetsMissing] = useState(false);
  const [locationMissing, setLocationMissing] = useState(false);
  const [points, setPoints] = useState(0);
  const [failure, setFailure] = useState<Error>();
  const drawn = useEffectEvent(onDraw);
  const drawing = useEffectEvent(onDrawing);
  const picked = useEffectEvent(onSelect);
  const reshaped = useEffectEvent(onReshape);
  const copied = useEffectEvent(onCopy);
  const planPlaced = useEffectEvent(onPlacePlan);
  const planMissing = useEffectEvent(onPlanMissing);
  const viewed = useEffectEvent(onView);
  const clear = useEffectEvent(clearTo);
  const open = useEffectEvent((element: HTMLElement) =>
    openEditorCanvas(
      element,
      label,
      { shapes, tool, selected, plan, spots },
      {
        onDraw: (shape) => {
          drawn(shape);
        },
        onDrawing: (placed) => {
          setPoints(placed);
          drawing(placed);
        },
        onSelect: (key) => {
          picked(key);
        },
        onReshape: (key, shape) => {
          reshaped(key, shape);
        },
        onCopy: (side) => {
          copied(side);
        },
        onPlacePlan: (corners) => {
          planPlaced(corners);
        },
        onPlanMissing: () => {
          planMissing();
        },
        onView: (area) => {
          viewed(area);
        },
        clearTo: () => clear(),
        onLocationMissing: setLocationMissing,
        onStreetsMissing: setStreetsMissing,
        onFailure: setFailure,
      },
    ),
  );

  useEffect(() => {
    if (container.current === null) {
      return undefined;
    }
    const opened = open(container.current);
    canvas.current = opened;
    return () => {
      canvas.current = undefined;
      opened.close();
    };
  }, []);

  useEffect(() => {
    canvas.current?.show({ shapes, tool, selected, plan, spots });
  }, [shapes, tool, selected, plan, spots]);

  // A map that cannot open at all belongs on the page for problems.
  if (failure !== undefined) {
    throw failure;
  }
  return (
    <div className={styles.frame}>
      <div ref={container} className={styles.map} />
      <div className={styles.notes}>
        {children}
        <DrawingBar
          tool={tool}
          points={points}
          onFinish={() => canvas.current?.finish()}
          onUndoPoint={() => canvas.current?.undoPoint()}
          onCancel={() => canvas.current?.cancel()}
        />
        {streetsMissing ? (
          <output className={styles.missing}>Map details unavailable</output>
        ) : null}
        {locationMissing ? (
          <output className={styles.missing}>
            We could not get your location. Allow it for this site in your browser, or move the map
            by hand.
          </output>
        ) : null}
      </div>
    </div>
  );
}
