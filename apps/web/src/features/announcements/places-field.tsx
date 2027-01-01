import { useId, useState } from 'react';
import { Switch } from '../../components/switch.tsx';
import type { AreaChoice, Place, PlaceChoices } from './announcements-api.ts';
import styles from './announcements.module.css';
import looks from './places-field.module.css';
import { guardsText, isSame, pickable, reachOf, residentsText } from './places.ts';

interface PlacesFieldProps {
  readonly choices: PlaceChoices;
  readonly picked: readonly Place[];
  readonly onPick: (places: readonly Place[]) => void;
  readonly guardsSee: boolean;
  readonly onGuards: (guardsSee: boolean) => void;
  readonly error: string | undefined;
}

/** The phases and blocks a post goes to, in the form itself (add-posts-for-phases-and-blocks, Look A). */
export function PlacesField({
  choices,
  picked,
  onPick,
  guardsSee,
  onGuards,
  error,
}: PlacesFieldProps) {
  const errorId = useId();
  const { areas, lotsWithoutBlock, guards } = choices;
  const only = areas.length === 1 ? areas[0] : undefined;
  const residents = reachOf(choices, picked);
  const one = lotsWithoutBlock === 1;
  return (
    <div className={looks.places}>
      <fieldset
        className={looks.field}
        aria-describedby={error === undefined ? undefined : errorId}
        aria-invalid={error !== undefined}
      >
        <legend className={styles.fieldLabel}>
          {only === undefined ? 'Which phases or blocks' : 'Which blocks'}
        </legend>
        {only === undefined ? (
          <div className={looks.phases}>
            {areas.map((area) => (
              <Phase key={area.areaId ?? 0} area={area} picked={picked} onPick={onPick} />
            ))}
          </div>
        ) : (
          <Blocks area={only} picked={picked} onPick={onPick} />
        )}
        {lotsWithoutBlock === 0 ? null : (
          <p className={styles.hint}>
            {one
              ? '1 lot has no block in its name.'
              : `${String(lotsWithoutBlock)} lots have no block in their name.`}{' '}
            {only === undefined
              ? `Only ${one ? 'its' : 'their'} phase reaches ${one ? 'it' : 'them'}.`
              : 'A post for a block does not reach them.'}
          </p>
        )}
        {error === undefined ? null : (
          <p id={errorId} className={looks.error}>
            {error}
          </p>
        )}
      </fieldset>
      <div className={styles.switchRow}>
        <div>
          <p className={styles.label}>Guards see it too</p>
          <p className={styles.hint}>
            {guardsSee ? 'All guards of your HOA see it.' : 'Off: no guard sees it.'}
          </p>
        </div>
        <Switch
          label="Guards see it too"
          isOn={guardsSee}
          onSwitch={() => {
            onGuards(!guardsSee);
          }}
        />
      </div>
      <p className={looks.total} aria-live="polite">
        <span>Reaches</span>
        <b>
          {residentsText(residents)}
          {guardsSee ? ` and ${guardsText(guards)}` : ''}
        </b>
      </p>
      {picked.length > 0 && residents === 0 ? (
        <p className={styles.hint}>
          No resident lives there yet. You can still post it: those who join later see it while it
          shows.
        </p>
      ) : null}
    </div>
  );
}

interface AreaProps {
  readonly area: AreaChoice;
  readonly picked: readonly Place[];
  readonly onPick: (places: readonly Place[]) => void;
}

/** One phase: a box that picks all of it, and a button that shows its blocks. */
function Phase({ area, picked, onPick }: AreaProps) {
  const [isOpen, setIsOpen] = useState(false);
  const blocksId = useId();
  const { areaId, blocks, residents } = area;
  const name = area.name ?? 'Lots in no phase';
  const whole = { areaId, block: null };
  const isWhole = picked.some((place) => isSame(place, whole));
  const some = blocks.filter(({ block }) =>
    picked.some((place) => isSame(place, { areaId, block })),
  );
  const line = isWhole
    ? `Whole phase · ${residentsText(residents)}`
    : some.length > 0
      ? some.map(({ block }) => `Block\u00A0${block}`).join(', ')
      : residentsText(residents);
  const words = (
    <span>
      <b>{name}</b>
      <small>{line}</small>
    </span>
  );
  return (
    <div className={looks.phase}>
      <div className={looks.row}>
        {areaId === null ? (
          <div className={looks.main}>{words}</div>
        ) : (
          <label className={looks.main}>
            <input
              type="checkbox"
              aria-label={name}
              checked={isWhole}
              ref={(box) => {
                if (box !== null) {
                  box.indeterminate = !isWhole && some.length > 0;
                }
              }}
              onChange={() => {
                const others = picked.filter((place) => place.areaId !== areaId);
                onPick(isWhole ? others : [...others, whole]);
              }}
            />
            {words}
          </label>
        )}
        {blocks.length === 0 ? null : (
          <button
            type="button"
            className={looks.more}
            aria-expanded={isOpen}
            aria-controls={blocksId}
            aria-label={`${isOpen ? 'Hide' : 'Show'} the blocks of ${name}`}
            onClick={() => {
              setIsOpen(!isOpen);
            }}
          >
            {isOpen ? 'Hide' : 'Blocks'}
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d={isOpen ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
            </svg>
          </button>
        )}
      </div>
      {isOpen ? (
        <div id={blocksId} className={looks.inside}>
          <Blocks area={area} picked={picked} onPick={onPick} />
        </div>
      ) : null}
    </div>
  );
}

function Blocks({ area: { areaId, name, blocks }, picked, onPick }: AreaProps) {
  const isWhole = picked.some((place) => isSame(place, { areaId, block: null }));
  /** A block of a phase that is picked whole goes off, and the other blocks stay on. */
  const press = (block: string, isOn: boolean) => () => {
    const pressed = { areaId, block };
    if (isWhole) {
      const rest = blocks.filter((one) => one.block !== block);
      onPick([
        ...picked.filter((place) => place.areaId !== areaId),
        ...rest.map((one) => ({ areaId, block: one.block })),
      ]);
      return;
    }
    onPick(isOn ? picked.filter((place) => !isSame(place, pressed)) : [...picked, pressed]);
  };
  return (
    <fieldset className={looks.blocks} aria-label={`Blocks of ${name ?? 'your village'}`}>
      {blocks.map(({ block }) => {
        const isOn = isWhole || picked.some((place) => isSame(place, { areaId, block }));
        return (
          <button
            key={block}
            type="button"
            className={looks.block}
            aria-pressed={isOn}
            onClick={press(block, isOn)}
          >
            <small>Block</small> {block}
          </button>
        );
      })}
    </fieldset>
  );
}

/** Whether there is anything to pick: a phase next to another one, or a block. */
export const hasPlaces = (choices: PlaceChoices): boolean => pickable(choices).length > 0;
