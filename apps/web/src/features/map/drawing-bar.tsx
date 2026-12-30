import type { Tool } from './editor-canvas.ts';
import styles from './hoa-map.module.css';

/** What each tool draws. The others need one tap, or draw nothing. */
const DRAWN = {
  trace: { finish: 'Finish lot', needs: 3, point: 'corner', of: '' },
  road: { finish: 'Finish road', needs: 2, point: 'point', of: '' },
  // The fourth corner finishes it.
  block: { finish: '', needs: Infinity, point: 'corner', of: ' of 4' },
} as const;

interface DrawingBarProps {
  readonly tool: Tool | null;
  /** How many corners or points were placed. */
  readonly points: number;
  readonly onFinish: () => void;
  readonly onUndoPoint: () => void;
  readonly onCancel: () => void;
}

/** The way out of a shape that is being drawn. It lies on the map, where the eyes are. */
export function DrawingBar({ tool, points, onFinish, onUndoPoint, onCancel }: DrawingBarProps) {
  if (points === 0 || (tool !== 'trace' && tool !== 'road' && tool !== 'block')) {
    return null;
  }
  const { finish, needs, point, of } = DRAWN[tool];
  return (
    <fieldset className={styles.drawing}>
      <legend>What you are drawing</legend>
      <output>
        {points}
        {of} {points === 1 && of === '' ? point : `${point}s`}
      </output>
      {points >= needs ? (
        <button type="button" className={styles.finish} onClick={onFinish}>
          {finish}
        </button>
      ) : null}
      <button type="button" onClick={onUndoPoint}>
        Undo {point}
      </button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </fieldset>
  );
}
