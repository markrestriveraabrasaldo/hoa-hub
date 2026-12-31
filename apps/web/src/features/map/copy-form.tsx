import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Warning } from '../../components/slip.tsx';
import { fieldError } from '../../lib/form.ts';
import { Check } from './check.tsx';
import type { Lot } from './draft.ts';
import styles from './map-editor.module.css';
import { type BlockLotName, partsOf } from './split-block.ts';

const NEW = 'new';

interface CopyFormProps {
  /** The name of the lot that is copied. */
  readonly from: string | null;
  /** The lot the next copy gets when no other is picked. */
  readonly following: BlockLotName | undefined;
  /** The lot it gets. Nothing for a copy without a lot. */
  readonly next: BlockLotName | undefined;
  readonly notOnMap: readonly Lot[];
  /** The villages and phases a new lot can be in. */
  readonly lotAreas: readonly Lot[];
  readonly areaId: number | null;
  readonly isSkipping: boolean;
  readonly isFull: boolean;
  /** Why the new lot could not be added. */
  readonly error: Error | null;
  readonly onPick: (lot: BlockLotName | undefined) => void;
  readonly onPickArea: (areaId: number | null) => void;
  readonly onSkip: (isSkipping: boolean) => void;
  readonly onDone: () => void;
}

/** Which lot the next copy is. Where it goes is pressed on the map. */
export function CopyForm({
  from,
  following,
  next,
  notOnMap,
  lotAreas,
  areaId,
  isSkipping,
  isFull,
  error,
  onPick,
  onPickArea,
  onSkip,
  onDone,
}: CopyFormProps) {
  const added = following?.id === null ? following : undefined;
  const areaProblem = error === null ? undefined : fieldError(error, 'areaId');
  return (
    <Sheet title={`Copy ${from ?? 'this shape'}`}>
      <p className={styles.text}>
        {isFull
          ? 'There is no free side here. Press Done copying, then tap another lot to copy it.'
          : 'Press + on the map where the next lot is.'}
      </p>
      <ChoiceField
        // Drawn again for the copy after this one.
        key={`${from ?? ''} ${String(isSkipping)}`}
        label="The next copy is"
        name="nextLot"
        choices={[
          ...(added === undefined ? [] : [{ value: NEW, label: `${added.name} (new)` }]),
          ...notOnMap.map(({ id, name }) => ({ value: String(id), label: name })),
          { value: '', label: 'No lot yet' },
        ]}
        initial={next === undefined ? '' : next.id === null ? NEW : String(next.id)}
        onPick={(value) => {
          onPick(value === NEW ? added : notOnMap.find(({ id }) => String(id) === value));
        }}
      />
      {next?.id === null ? (
        <p className={styles.text}>{next.name} is new, so it goes on the lot list too.</p>
      ) : null}
      {next?.id === null && lotAreas.length > 1 ? (
        <ChoiceField
          label="Village or phase of the new lots"
          name="areaId"
          choices={[
            { value: '', label: 'Pick from the list' },
            ...lotAreas.map(({ id, name }) => ({ value: String(id), label: name })),
          ]}
          initial={String(areaId ?? '')}
          onPick={(value) => {
            onPickArea(value === '' ? null : Number(value));
          }}
          error={areaProblem}
        />
      ) : null}
      {partsOf(from) === undefined ? null : (
        <Check
          label="Skip every other number, for odd or even sides"
          isOn={isSkipping}
          onSwitch={onSkip}
        />
      )}
      {error === null || areaProblem !== undefined ? null : <Warning>{error.message}</Warning>}
      <Button onPress={onDone}>Done copying</Button>
    </Sheet>
  );
}
