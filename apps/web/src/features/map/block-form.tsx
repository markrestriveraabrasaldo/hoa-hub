import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { Sheet } from '../../components/desk.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { TextField } from '../../components/text-field.tsx';
import { Warning } from '../../components/slip.tsx';
import { fieldError } from '../../lib/form.ts';
import type { Lot } from './draft.ts';
import styles from './map-editor.module.css';
import {
  type Block,
  MAX_BLOCK_NAME,
  orderOf,
  type SplitBlock,
  whyNoOddEven,
} from './split-block.ts';

const ORDERS = [
  { value: 'rows', label: 'Row by row', picture: <Numbers rows={['123', '456']} /> },
  { value: 'around', label: 'Around the block', picture: <Numbers rows={['123', '654']} /> },
  { value: 'oddEven', label: 'Odd and even', picture: <Numbers rows={['135', '246']} /> },
] as const;

interface BlockFormProps {
  readonly block: Block;
  readonly split: SplitBlock;
  readonly notOnMap: readonly Lot[];
  /** The villages and phases a new lot can be in. */
  readonly lotAreas: readonly Lot[];
  readonly isAdding: boolean;
  /** Why the new lots could not be added. */
  readonly error: Error | null;
  readonly onChange: (block: Block) => void;
  readonly onAdd: () => void;
  readonly onCancel: () => void;
}

/** How an outlined block is split and numbered. The map shows it until it is added. */
export function BlockForm({
  block,
  split,
  notOnMap,
  lotAreas,
  isAdding,
  error,
  onChange,
  onAdd,
  onCancel,
}: BlockFormProps) {
  const change = (changed: Partial<Block>) => {
    onChange({ ...block, ...changed });
  };
  const order = orderOf(block);
  const noOddEven = whyNoOddEven(block);
  const isTyped = block.numbering === 'typed';
  const isUnnamed = isTyped && block.blockName.trim() === '';
  const isUsable = split.lots.length > 0 && !isUnnamed;
  const hasNew = split.lots.some(({ lot }) => lot?.id === null);
  const areaProblem = error === null ? undefined : fieldError(error, 'areaId');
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
          label="Number the lots"
          name="numbering"
          choices={[
            { value: 'typed', label: 'By block and lot number' },
            { value: 'list', label: 'In the order of the lot list' },
          ]}
          initial={block.numbering}
          onPick={(value) => {
            change({ numbering: value === 'list' ? 'list' : 'typed' });
          }}
        />
      )}
      {isTyped ? (
        <>
          <TextField
            label="Block"
            name="blockName"
            type="text"
            autoComplete="off"
            maxLength={MAX_BLOCK_NAME}
            placeholder="Block 1"
            defaultValue={block.blockName}
            onType={(blockName) => {
              change({ blockName });
            }}
          />
          <TextField
            label="First lot number"
            name="firstNumber"
            type="count"
            autoComplete="off"
            maxLength={4}
            defaultValue={block.firstNumber}
            onType={(firstNumber) => {
              change({ firstNumber });
            }}
            error={split.firstNumberProblem}
          />
        </>
      ) : (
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
      {hasNew && lotAreas.length > 1 ? (
        <ChoiceField
          label="Village or phase of the new lots"
          name="areaId"
          choices={[
            { value: '', label: 'Pick from the list' },
            ...lotAreas.map(({ id, name }) => ({ value: String(id), label: name })),
          ]}
          initial={String(block.areaId ?? '')}
          onPick={(value) => {
            change({ areaId: value === '' ? null : Number(value) });
          }}
          error={areaProblem}
        />
      ) : null}
      <RadioField
        legend="How the numbers go"
        name="order"
        look="pictures"
        choices={
          noOddEven === undefined ? ORDERS : ORDERS.filter(({ value }) => value !== 'oddEven')
        }
        picked={order}
        onPick={(value) => {
          change({ order: ORDERS.find((one) => one.value === value)?.value ?? 'rows' });
        }}
      />
      {noOddEven === undefined ? null : <p className={styles.text}>{noOddEven}</p>}
      <Check
        label="Start each row from its other end"
        isOn={block.isTurned}
        onSwitch={(isTurned) => {
          change({ isTurned });
        }}
      />
      {order === 'oddEven' ? (
        <Check
          label="Swap the odd and even sides"
          isOn={block.isSwapped}
          onSwitch={(isSwapped) => {
            change({ isSwapped });
          }}
        />
      ) : null}
      {isUsable ? <output className={styles.text}>{summaryOf(split)}</output> : null}
      {isUnnamed ? (
        <p className={styles.text}>Type the name of the block, and its lots get their numbers.</p>
      ) : null}
      {error === null || areaProblem !== undefined ? null : <Warning>{error.message}</Warning>}
      <div className={styles.answers}>
        {isUsable ? (
          <Button busy={isAdding} onPress={onAdd}>
            {split.lots.length === 1 ? 'Add 1 lot' : `Add ${String(split.lots.length)} lots`}
          </Button>
        ) : null}
        {isAdding ? null : (
          <Button kind="secondary" onPress={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/** A block of six lots with their numbers. */
function Numbers({ rows }: { readonly rows: readonly string[] }) {
  return (
    <span aria-hidden="true" className={styles.numbers}>
      {Array.from(rows.join(''), (number) => (
        <span key={number}>{number}</span>
      ))}
    </span>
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
  const added = lots.filter(({ lot }) => lot?.id === null).length;
  const without = lots.length - linked.length;
  const [first, last] = [linked[0], linked.at(-1)];
  const numbered =
    first === undefined || last === undefined
      ? 'Every lot from your lot list is on the map already.'
      : first === last
        ? `The first shape is ${first}.`
        : `From ${first} to ${last}. Lots that are on the map already are skipped.`;
  if (added > 0 && added === lots.length) {
    return added === 1
      ? `${first ?? ''} is new, so it goes on the lot list too.`
      : `From ${first ?? ''} to ${last ?? ''}. They are new, so they go on the lot list too.`;
  }
  if (added > 0) {
    return `${numbered} ${
      added === 1
        ? 'One of them is new, so it goes'
        : `${String(added)} of them are new, so they go`
    } on the lot list too.`;
  }
  if (without === 0) {
    return numbered;
  }
  return `${numbered} There are not enough lots left, so ${
    without === 1 ? 'the last shape has' : `the last ${String(without)} shapes have`
  } no lot yet.`;
}
