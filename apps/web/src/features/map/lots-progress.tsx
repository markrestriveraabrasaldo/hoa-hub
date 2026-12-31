import { Sheet } from '../../components/desk.tsx';
import type { Lot } from './draft.ts';
import styles from './map-editor.module.css';
import { partsOf } from './split-block.ts';

const OTHERS = 'Other lots';

interface BlockProgress {
  readonly name: string;
  readonly onMap: number;
  readonly total: number;
}

/** How many lots of each block are on the map. Empty when no lot is named after a block. */
export function progressOfBlocks(lots: readonly Lot[], notOnMap: readonly Lot[]): BlockProgress[] {
  const left = new Set(notOnMap.map(({ id }) => id));
  const blocks = new Map<string, BlockProgress>();
  let others: BlockProgress = { name: OTHERS, onMap: 0, total: 0 };
  for (const { id, name } of lots) {
    const block = partsOf(name)?.blockName;
    const key = block?.toLowerCase() ?? '';
    const before = block === undefined ? others : blocks.get(key);
    const after = {
      name: before?.name ?? block ?? OTHERS,
      onMap: (before?.onMap ?? 0) + (left.has(id) ? 0 : 1),
      total: (before?.total ?? 0) + 1,
    };
    if (block === undefined) {
      others = after;
    } else {
      blocks.set(key, after);
    }
  }
  return blocks.size === 0 ? [] : [...blocks.values(), ...(others.total === 0 ? [] : [others])];
}

/** How far the map is: all lots together, and block by block. */
export function LotsProgress({
  lots,
  notOnMap,
}: {
  readonly lots: readonly Lot[];
  readonly notOnMap: readonly Lot[];
}) {
  if (lots.length === 0) {
    return null;
  }
  const blocks = progressOfBlocks(lots, notOnMap);
  return (
    <Sheet title="Lots on the map">
      <p className={styles.howFar}>
        {lots.length - notOnMap.length} of {lots.length}
      </p>
      <Meter onMap={lots.length - notOnMap.length} total={lots.length} />
      {blocks.length === 0 ? null : (
        <ul className={styles.blocks} aria-label="Blocks">
          {blocks.map(({ name, onMap, total }) => (
            <li key={name}>
              <span className={styles.blockName}>{name}</span>
              {onMap === total ? (
                <span className={styles.complete}>All on the map</span>
              ) : (
                <span>
                  {onMap} of {total}
                </span>
              )}
              <Meter onMap={onMap} total={total} />
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** The words beside it say the same. */
function Meter({ onMap, total }: { readonly onMap: number; readonly total: number }) {
  return (
    <span aria-hidden="true" className={styles.meter}>
      <span style={{ width: `${String((onMap / total) * 100)}%` }} />
    </span>
  );
}
