import type { IconName } from '../../components/tab-icon.tsx';
import type { Tool } from './editor-canvas.ts';
import styles from './map-editor.module.css';

/** How far the editor is with the tool in hand. */
export interface Progress {
  /** Corners or points of the shape that is being drawn. */
  readonly points: number;
  /** A shape is open, and its fields show beside the map. */
  readonly hasOpenShape: boolean;
  /** A block is outlined, and its form shows beside the map. */
  readonly hasBlock: boolean;
  readonly hasPlan: boolean;
  /** The open lot is being copied, whatever the tool. */
  readonly isCopying: boolean;
}

interface Help {
  readonly title: string;
  readonly steps: readonly string[];
  /** Which step comes next, counted from 0. */
  readonly next: (progress: Progress) => number;
  readonly tip?: string;
}

interface ToolHelp extends Help {
  readonly tool: Tool;
  readonly label: string;
  readonly icon: IconName;
}

const KEYS = 'On a computer, Enter finishes and Esc cancels.';

export const TOOLS: readonly ToolHelp[] = [
  {
    tool: 'select',
    label: 'Select',
    icon: 'pointer',
    title: 'How to change something',
    steps: [
      'Tap a lot, a place or a road.',
      'Drag its corners, or change its details in the form.',
      'Tap an empty part of the map when you are done.',
    ],
    next: ({ hasOpenShape }) => (hasOpenShape ? 1 : 0),
  },
  {
    tool: 'trace',
    label: 'Trace lot',
    icon: 'corners',
    title: 'How to trace a lot',
    steps: [
      'Tap each corner of the lot, going around it.',
      'Press Finish lot.',
      'Pick which lot it is in the form.',
    ],
    next: ({ points, hasOpenShape }) => (points >= 3 ? 1 : points === 0 && hasOpenShape ? 2 : 0),
    tip: `A corner near another lot’s corner joins it. ${KEYS}`,
  },
  {
    tool: 'pin',
    label: 'Drop pin',
    icon: 'pin',
    title: 'How to mark a lot with a pin',
    steps: ['Tap where the lot is.', 'Pick which lot it is in the form.'],
    next: ({ hasOpenShape }) => (hasOpenShape ? 1 : 0),
    tip: 'You can trace its shape later.',
  },
  {
    tool: 'place',
    label: 'Add place',
    icon: 'house',
    title: 'How to add a gate, a pool or another place',
    steps: ['Tap where the place is.', 'Pick its type and type its name in the form.'],
    next: () => 0,
  },
  {
    tool: 'road',
    label: 'Draw road',
    icon: 'road',
    title: 'How to draw a road',
    steps: [
      'Tap where the road starts, then at each bend.',
      'Press Finish road.',
      'Type its name in the form.',
    ],
    next: ({ points, hasOpenShape }) => (points >= 2 ? 1 : points === 0 && hasOpenShape ? 2 : 0),
    tip: `Start on another road’s point to join them. ${KEYS}`,
  },
  {
    tool: 'block',
    label: 'Split block',
    icon: 'split',
    title: 'How to split a block into lots',
    steps: [
      'Tap the corner of the block where the first lot is.',
      'Tap the other three corners, going around the block.',
      'Type the block’s name and how many lots it has in the form.',
      'Zoom in to check the numbers on the map, then press Add.',
    ],
    next: ({ points, hasBlock }) => (hasBlock ? 2 : points > 0 ? 1 : 0),
  },
  {
    tool: 'plan',
    label: 'Plan image',
    icon: 'picture',
    title: 'How to trace over your plan',
    steps: [
      'Move the map to your subdivision, then add the plan in the form.',
      'Line it up with the streets: drag its middle to move it, the handle on top to turn it, and a corner to resize it.',
      'Draw the lots over it with Split block or Trace lot.',
    ],
    next: ({ hasPlan }) => (hasPlan ? 1 : 0),
  },
];

const COPYING: Help = {
  title: 'How to copy a lot',
  steps: ['Press + on the side where the next lot is.', 'Press Done copying in the form.'],
  next: () => 0,
  tip: 'It gets the same shape and the next number. Undo takes it back.',
};

/** What to do next with the tool in hand: a note on the map, where the eyes are. */
export function ToolGuide({
  tool,
  progress,
}: {
  readonly tool: Tool;
  readonly progress: Progress;
}) {
  const help: Help | undefined = progress.isCopying
    ? COPYING
    : TOOLS.find((each) => each.tool === tool);
  if (help === undefined) {
    return null;
  }
  const next = help.next(progress);
  const step = help.steps[next];
  return (
    <section className={styles.guide} aria-label={help.title}>
      <p className={styles.count}>
        Step {next + 1} of {help.steps.length}
      </p>
      {/* A new step comes in, so that one sees that it changed. */}
      <p key={step} aria-live="polite" className={styles.step}>
        {step}
      </p>
      {help.tip === undefined ? null : <p className={styles.tip}>{help.tip}</p>}
    </section>
  );
}
