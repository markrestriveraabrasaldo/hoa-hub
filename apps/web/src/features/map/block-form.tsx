import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { Sheet } from '../../components/desk.tsx';
import { TextField } from '../../components/text-field.tsx';
import type { Lot } from './draft.ts';
import styles from './map-editor.module.css';
import type { Block, SplitBlock } from './split-block.ts';

interface BlockFormProps {
  readonly block: Block;
  readonly split: SplitBlock;
  readonly notOnMap: readonly Lot[];
  readonly onChange: (block: Block) => void;
  readonly onAdd: () => void;
  readonly onCancel: () => void;
}

/** How an outlined block is split and numbered. The map shows it until it is added. */
export function BlockForm({ block, split, notOnMap, onChange, onAdd, onCancel }: BlockFormProps) {
  const change = (changed: Partial<Block>) => {
    onChange({ ...block, ...changed });
  };
  const isUsable = split.lots.length > 0;
  return (
    <Sheet title="Split block">
      <TextField
        label="Rows"
        name="rows"
        type="count"
        autoComplete="off"
        maxLength={3}
        defaultValue={block.rows}
        onType={(rows) => {
          change({ rows });
        }}
        error={split.rowsProblem}
      />
      <TextField
        label="Lots in each row"
        name="lotsInRow"
        type="count"
        autoComplete="off"
        maxLength={3}
        defaultValue={block.lotsInRow}
        onType={(lotsInRow) => {
          change({ lotsInRow });
        }}
        error={split.lotsInRowProblem}
      />
      {notOnMap.length === 0 ? null : (
        <ChoiceField
          label="First lot"
          name="firstLot"
          choices={notOnMap.map(({ id, name }) => ({ value: String(id), label: name }))}
          initial={String(block.firstLotId)}
          onPick={(value) => {
            change({ firstLotId: Number(value) });
          }}
        />
      )}
      <Check
        label="Start each row from its other end"
        isOn={block.isTurned}
        onSwitch={(isTurned) => {
          change({ isTurned });
        }}
      />
      <Check
        label="Number around the block"
        isOn={block.goesAround}
        onSwitch={(goesAround) => {
          change({ goesAround });
        }}
      />
      {isUsable ? <output className={styles.text}>{summaryOf(split)}</output> : null}
      <div className={styles.answers}>
        {isUsable ? (
          <Button onPress={onAdd}>
            {split.lots.length === 1 ? 'Add 1 lot' : `Add ${String(split.lots.length)} lots`}
          </Button>
        ) : null}
        <Button kind="secondary" onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </Sheet>
  );
}

function Check({
  label,
  isOn,
  onSwitch,
}: {
  readonly label: string;
  readonly isOn: boolean;
  readonly onSwitch: (isOn: boolean) => void;
}) {
  return (
    <label className={styles.check}>
      <input
        type="checkbox"
        checked={isOn}
        onChange={(event) => {
          onSwitch(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

function summaryOf({ lots }: SplitBlock): string {
  const linked = lots.flatMap(({ lot }) => (lot === undefined ? [] : [lot.name]));
  const without = lots.length - linked.length;
  const [first, last] = [linked[0], linked.at(-1)];
  const numbered =
    first === undefined || last === undefined
      ? 'Every lot from your lot list is on the map already.'
      : first === last
        ? `The first shape is ${first}.`
        : `From ${first} to ${last}. Lots that are on the map already are skipped.`;
  if (without === 0) {
    return numbered;
  }
  return `${numbered} There are not enough lots left, so ${
    without === 1 ? 'the last shape has' : `the last ${String(without)} shapes have`
  } no lot yet.`;
}
